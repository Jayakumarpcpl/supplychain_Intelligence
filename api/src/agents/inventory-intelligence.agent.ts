import { z } from 'zod';
import { availableStock, coverageGapDays, daysOfCover, round2, shortfall, stockoutDate } from '../domain/calculators';
import { agentOutputBaseSchema, defineAgent, isoDateSchema, type AgentContext } from './types';

export const inventoryIntelligenceInput = z.object({
  materialId: z.string(),
  /** Days the stock must last: the reported delay (supplier) or days until the revised arrival (transport). */
  exposureDays: z.number().positive(),
  newExpectedDate: isoDateSchema,
  affectedPurchaseOrderIds: z.array(z.string()),
  /** Transport delays evaluate the shipment's destination warehouse first. */
  priorityWarehouseCode: z.string().nullable(),
});

const warehousePositionSchema = z.object({
  warehouseId: z.string(),
  code: z.string(),
  name: z.string(),
  facilityId: z.string().nullable(),
  facilityCode: z.string().nullable(),
  currentQty: z.number(),
  reservedQty: z.number(),
  availableQty: z.number(),
  avgDailyConsumption: z.number(),
  daysOfCover: z.number().nullable(),
  stockoutDate: isoDateSchema.nullable(),
  incomingOnTimeQty: z.number(),
  requiredQty: z.number(),
  shortfallQty: z.number(),
  coverageGapDays: z.number(),
  belowDelay: z.boolean(),
  surplusQty: z.number(),
});

const transferSchema = z.object({ fromWarehouseCode: z.string(), toWarehouseCode: z.string(), qty: z.number() });

export const inventoryIntelligenceOutput = agentOutputBaseSchema.extend({
  data: z.object({
    exposureDays: z.number(),
    warehouses: z.array(warehousePositionSchema),
    totalShortfallQty: z.number(),
    maxCoverageGapDays: z.number(),
    needByDate: isoDateSchema,
    surplusWarehouseCodes: z.array(z.string()),
    transferCandidates: z.array(transferSchema),
    transferableQty: z.number(),
    formulas: z.record(z.string(), z.string()),
  }),
});
export type InventoryIntelligenceOutput = z.infer<typeof inventoryIntelligenceOutput>;
type Position = z.infer<typeof warehousePositionSchema>;
type Transfer = z.infer<typeof transferSchema>;

async function positions(input: z.infer<typeof inventoryIntelligenceInput>, ctx: AgentContext): Promise<Position[]> {
  const stock = await ctx.data.inventoryForMaterial(input.materialId);
  const incoming = await ctx.data.incomingSupply(input.materialId, input.affectedPurchaseOrderIds, new Date(`${input.newExpectedDate}T00:00:00.000Z`));
  return stock.map((row) => {
    const available = availableStock(row.currentQty, row.reservedQty).value;
    const cover = daysOfCover(available, row.avgDailyConsumption).value;
    const incomingQty = incoming.filter((l) => l.purchaseOrder.warehouseId === row.warehouseId).reduce((s, l) => s + l.qty - l.receivedQty, 0);
    const required = Math.round(row.avgDailyConsumption * input.exposureDays);
    const effectiveCover = daysOfCover(available + incomingQty, row.avgDailyConsumption).value;
    return {
      warehouseId: row.warehouseId,
      code: row.warehouse.code,
      name: row.warehouse.name,
      facilityId: row.warehouse.facilityId,
      facilityCode: row.warehouse.facility?.code ?? null,
      currentQty: row.currentQty,
      reservedQty: row.reservedQty,
      availableQty: available,
      avgDailyConsumption: row.avgDailyConsumption,
      daysOfCover: cover,
      stockoutDate: stockoutDate(ctx.today, cover).value,
      incomingOnTimeQty: incomingQty,
      requiredQty: required,
      shortfallQty: shortfall(required, available, incomingQty).value,
      coverageGapDays: coverageGapDays(effectiveCover, input.exposureDays).value,
      belowDelay: cover !== null && cover < input.exposureDays,
      surplusQty: Math.max(0, available + incomingQty - required),
    };
  });
}

/** Greedy allocation from surplus warehouses to short warehouses (earliest stockout / priority first). */
export function planTransfers(list: Position[], priorityCode: string | null): Transfer[] {
  const short = list
    .filter((p) => p.shortfallQty > 0)
    .sort((a, b) => Number(b.code === priorityCode) - Number(a.code === priorityCode) || (a.stockoutDate ?? '').localeCompare(b.stockoutDate ?? ''));
  const pool = list.filter((p) => p.shortfallQty === 0 && p.surplusQty > 0).map((p) => ({ code: p.code, left: p.surplusQty })).sort((a, b) => b.left - a.left);
  const transfers: Transfer[] = [];
  for (const target of short) {
    let need = target.shortfallQty;
    for (const source of pool) {
      if (need === 0) break;
      const qty = Math.min(need, source.left);
      if (qty <= 0) continue;
      transfers.push({ fromWarehouseCode: source.code, toWarehouseCode: target.code, qty });
      source.left -= qty;
      need -= qty;
    }
  }
  return transfers;
}

/** Agent 3: per-warehouse availability, days of cover, stockout dates, shortfall and transfer candidates. */
export const inventoryIntelligenceAgent = defineAgent({
  name: 'InventoryIntelligenceAgent',
  version: '1.0.0',
  inputSchema: inventoryIntelligenceInput,
  outputSchema: inventoryIntelligenceOutput,
  async run(input, ctx) {
    const list = await positions(input, ctx);
    const ordered = [...list].sort((a, b) => Number(b.code === input.priorityWarehouseCode) - Number(a.code === input.priorityWarehouseCode));
    const transfers = planTransfers(list, input.priorityWarehouseCode);
    const shortSites = list.filter((p) => p.shortfallQty > 0);
    const needBy = shortSites.map((p) => p.stockoutDate).filter((d): d is string => d !== null).sort()[0] ?? input.newExpectedDate;
    const totalShortfall = shortSites.reduce((s, p) => s + p.shortfallQty, 0);
    const maxGap = round2(Math.max(0, ...list.map((p) => p.coverageGapDays)));
    return {
      summary:
        totalShortfall > 0
          ? `Shortfall of ${totalShortfall} units over ${input.exposureDays} days at ${shortSites.map((p) => p.code).join(', ')}; earliest stockout ${needBy}.`
          : `Stock and on-time supply cover the ${input.exposureDays}-day exposure window at every warehouse.`,
      findings: ordered.map((p) => ({
        message:
          p.avgDailyConsumption > 0
            ? `${p.code}: ${p.availableQty} available, ${p.daysOfCover} days of cover (stockout ${p.stockoutDate}), shortfall ${p.shortfallQty}.`
            : `${p.code}: ${p.availableQty} available with no local consumption (surplus ${p.surplusQty}).`,
        severity: p.shortfallQty > 0 ? ('HIGH' as const) : ('LOW' as const),
      })),
      supportingRecords: ordered.map((p) => ({ type: 'Warehouse' as const, id: p.warehouseId, label: p.code })),
      confidence: 0.9,
      uncertaintyNotes: ['Average daily consumption is a planning average; actual usage may vary.'],
      data: {
        exposureDays: input.exposureDays,
        warehouses: ordered,
        totalShortfallQty: totalShortfall,
        maxCoverageGapDays: maxGap,
        needByDate: needBy,
        surplusWarehouseCodes: list.filter((p) => p.shortfallQty === 0 && p.surplusQty > 0).map((p) => p.code),
        transferCandidates: transfers,
        transferableQty: transfers.reduce((s, t) => s + t.qty, 0),
        formulas: {
          availableQty: availableStock(0, 0).formula,
          daysOfCover: daysOfCover(0, 1).formula,
          stockoutDate: stockoutDate(ctx.today, 0).formula,
          shortfallQty: `${shortfall(0, 0, 0).formula}; requiredQty = avgDailyConsumption × exposureDays`,
          coverageGapDays: `${coverageGapDays(0, 0).formula}, using cover incl. on-time incoming supply`,
        },
      },
    };
  },
});
