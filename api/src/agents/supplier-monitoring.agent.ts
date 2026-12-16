import { z } from 'zod';
import { addDays, daysBetween, toIsoDate } from '../domain/calculators';
import { agentOutputBaseSchema, AgentValidationError, defineAgent, isoDateSchema, type AgentContext, type SupportingRecord } from './types';
import type { ParsedSupplierMessage } from '../services/llm-schemas';

export const supplierMonitoringInput = z.object({
  rawMessage: z.string().min(10).max(5000),
  /** Simulated connector the message came from. */
  source: z.enum(['SIMULATED_SUPPLIER_EMAIL', 'SIMULATED_CARRIER_FEED']),
});

export const supplierMonitoringOutput = agentOutputBaseSchema.extend({
  data: z.object({
    kind: z.enum(['SUPPLIER_DELAY', 'TRANSPORT_DELAY']),
    supplierId: z.string(),
    supplierName: z.string(),
    materialId: z.string(),
    materialCode: z.string(),
    materialName: z.string(),
    poNumber: z.string().nullable(),
    shipmentId: z.string().nullable(),
    shipmentNo: z.string().nullable(),
    destinationWarehouseCode: z.string().nullable(),
    delayDays: z.number().int().positive(),
    originalExpectedDate: isoDateSchema.nullable(),
    newExpectedDate: isoDateSchema,
    reason: z.string(),
    parserSource: z.enum(['AI', 'FALLBACK']),
    parsed: z.record(z.string(), z.unknown()),
  }),
});
export type SupplierMonitoringOutput = z.infer<typeof supplierMonitoringOutput>;
type Data = SupplierMonitoringOutput['data'];

const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** Fills delayDays or newExpectedDate from the other one and the original expected date. */
function resolveTiming(parsed: ParsedSupplierMessage, original: Date | null): { delayDays: number; newExpectedDate: string } {
  let { delayDays, newExpectedDate } = parsed;
  if (!delayDays && newExpectedDate && original) delayDays = Math.round(daysBetween(original, toDate(newExpectedDate)));
  if (!newExpectedDate && delayDays && original) newExpectedDate = toIsoDate(addDays(original, delayDays));
  if (!delayDays || delayDays <= 0) throw new AgentValidationError('The message does not state a delay (days or a new expected date).');
  if (!newExpectedDate) throw new AgentValidationError('The message does not state a new expected date and no open PO was found.');
  return { delayDays, newExpectedDate };
}

async function validateTransport(parsed: ParsedSupplierMessage, ctx: AgentContext): Promise<Omit<Data, 'parserSource' | 'parsed' | 'reason'>> {
  const shipment = await ctx.data.findShipment(parsed.shipmentNo ?? '');
  if (!shipment) throw new AgentValidationError(`Unknown shipment "${parsed.shipmentNo}". It does not exist in the system.`);
  const item = shipment.purchaseOrder.items[0];
  if (!item) throw new AgentValidationError(`Shipment ${shipment.shipmentNo} has no purchase order lines.`);
  const timing = resolveTiming(parsed, shipment.plannedArrival);
  return {
    kind: 'TRANSPORT_DELAY',
    supplierId: shipment.purchaseOrder.supplierId,
    supplierName: shipment.purchaseOrder.supplier.name,
    materialId: item.materialId,
    materialCode: item.material.code,
    materialName: item.material.name,
    poNumber: shipment.purchaseOrder.poNumber,
    shipmentId: shipment.id,
    shipmentNo: shipment.shipmentNo,
    destinationWarehouseCode: shipment.destinationWarehouse.code,
    originalExpectedDate: toIsoDate(shipment.plannedArrival),
    ...timing,
  };
}

async function validateSupplier(parsed: ParsedSupplierMessage, ctx: AgentContext): Promise<Omit<Data, 'parserSource' | 'parsed' | 'reason'>> {
  const supplier = parsed.supplierName ? await ctx.data.findSupplierByName(parsed.supplierName) : null;
  if (!supplier) throw new AgentValidationError(`Unknown supplier "${parsed.supplierName ?? 'not stated'}". It does not exist in the supplier master.`);
  const material = parsed.materialCode ? await ctx.data.findMaterialByCode(parsed.materialCode) : null;
  if (!material) throw new AgentValidationError(`Unknown material "${parsed.materialCode ?? 'not stated'}".`);
  if (!(await ctx.data.supplierSuppliesMaterial(supplier.id, material.id))) {
    throw new AgentValidationError(`${supplier.name} is not a registered source for ${material.code}.`);
  }
  const openLines = await ctx.data.openPurchaseOrderItems(supplier.id, material.id);
  const referenced = openLines.find((l) => l.purchaseOrder.poNumber === parsed.poNumber) ?? openLines[0];
  const original = referenced?.purchaseOrder.expectedDate ?? null;
  return {
    kind: 'SUPPLIER_DELAY',
    supplierId: supplier.id,
    supplierName: supplier.name,
    materialId: material.id,
    materialCode: material.code,
    materialName: material.name,
    poNumber: referenced?.purchaseOrder.poNumber ?? parsed.poNumber,
    shipmentId: null,
    shipmentNo: null,
    destinationWarehouseCode: null,
    originalExpectedDate: original ? toIsoDate(original) : null,
    ...resolveTiming(parsed, original),
  };
}

function records(d: Omit<Data, 'parserSource' | 'parsed' | 'reason'>): SupportingRecord[] {
  const list: SupportingRecord[] = [
    { type: 'Supplier', id: d.supplierId, label: d.supplierName },
    { type: 'Material', id: d.materialId, label: d.materialCode },
  ];
  if (d.shipmentId && d.shipmentNo) list.push({ type: 'Shipment', id: d.shipmentId, label: d.shipmentNo });
  return list;
}

/** Agent 1: parses the raw message (LLM or regex fallback) and validates it against master data. */
export const supplierMonitoringAgent = defineAgent({
  name: 'SupplierMonitoringAgent',
  version: '1.0.0',
  inputSchema: supplierMonitoringInput,
  outputSchema: supplierMonitoringOutput,
  async run(input, ctx) {
    const known = await ctx.data.listSupplierNames();
    const parsed = await ctx.llm.parseSupplierMessage(input.rawMessage, known);
    const p = parsed.data;
    const validated = p.kind === 'TRANSPORT_DELAY' && p.shipmentNo ? await validateTransport(p, ctx) : await validateSupplier(p, ctx);
    const notes = parsed.source === 'FALLBACK' ? [`Parsed with deterministic fallback parser (${parsed.fallbackReason ?? 'no LLM'}).`] : [];
    if (!p.newExpectedDate) notes.push('New expected date derived from the original PO date plus the stated delay.');
    const what = validated.kind === 'TRANSPORT_DELAY' ? `Shipment ${validated.shipmentNo} (${validated.poNumber})` : `${validated.supplierName}`;
    return {
      summary: `${what} reports a ${validated.delayDays}-day delay for ${validated.materialCode}; new expected date ${validated.newExpectedDate}.`,
      findings: [
        { message: `Validated ${validated.supplierName} and ${validated.materialCode} against master data.`, severity: 'LOW' as const },
        { message: `Delay of ${validated.delayDays} days reported: ${p.reason}.`, severity: validated.delayDays >= 7 ? ('HIGH' as const) : ('MEDIUM' as const) },
      ],
      supportingRecords: records(validated),
      confidence: parsed.source === 'AI' ? 0.9 : 0.8,
      uncertaintyNotes: notes,
      data: { ...validated, reason: p.reason, parserSource: parsed.source, parsed: { ...p } },
    };
  },
});
