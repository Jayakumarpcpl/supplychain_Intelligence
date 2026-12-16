import { z } from 'zod';
import { addDays, additionalProcurementCost, downtimeExposure, expeditedShippingCost, toIsoDate, transferCost, type CalcResult } from '../domain/calculators';
import { formatNumber } from '../services/llm-fallback';
import { agentOutputBaseSchema, defineAgent, isoDateSchema, type AgentContext } from './types';

const departmentSchema = z.enum(['PROCUREMENT', 'INVENTORY', 'PRODUCTION', 'FINANCE']);

export const responseCoordinationInput = z.object({
  kind: z.enum(['SUPPLIER_DELAY', 'TRANSPORT_DELAY']),
  disruptionReference: z.string(),
  supplierName: z.string(),
  materialCode: z.string(),
  delayDays: z.number(),
  severity: z.string(),
  poNumber: z.string().nullable(),
  shipmentNo: z.string().nullable(),
  shipmentQty: z.number(),
  shortfallQty: z.number(),
  shortfallWarehouseCodes: z.array(z.string()),
  needByDate: isoDateSchema,
  originalUnitPrice: z.number(),
  transferCandidates: z.array(z.object({ fromWarehouseCode: z.string(), toWarehouseCode: z.string(), qty: z.number() })),
  bestAlternative: z.object({ supplierName: z.string(), unitPrice: z.number(), leadTimeDays: z.number(), procurableQty: z.number(), feasible: z.boolean() }).nullable(),
  rescheduleCandidate: z.object({ orderNo: z.string(), facilityCode: z.string(), productionLine: z.string(), requiredQty: z.number() }).nullable(),
  lineDaysLost: z.number(),
});
type Input = z.infer<typeof responseCoordinationInput>;

const optionSchema = z.object({
  key: z.enum(['A', 'B', 'C', 'D', 'E']),
  title: z.string(),
  description: z.string(),
  estimatedCost: z.number(),
  costFormula: z.string(),
  costInputs: z.record(z.string(), z.union([z.number(), z.string(), z.null()])),
  timeToRecoverDays: z.number(),
  coveredQty: z.number(),
  feasible: z.boolean(),
  recommended: z.boolean(),
  responsibleDepartment: departmentSchema,
  advantages: z.array(z.string()),
  limitations: z.array(z.string()),
  rationale: z.string(),
  proposedActions: z.array(z.object({ title: z.string(), ownerDepartment: departmentSchema })),
});
export type RecoveryOptionDraft = z.infer<typeof optionSchema>;

export const responseCoordinationOutput = agentOutputBaseSchema.extend({
  data: z.object({
    options: z.array(optionSchema),
    recommendedOptionKey: z.string(),
    narrativeSummary: z.string(),
    narrativeSource: z.enum(['AI', 'FALLBACK']),
    narrativeFallbackReason: z.string().nullable(),
  }),
});
export type ResponseCoordinationOutput = z.infer<typeof responseCoordinationOutput>;

type Draft = Omit<RecoveryOptionDraft, 'recommended' | 'rationale'>;

const fits = (ctx: AgentContext, leadDays: number, needBy: string) => toIsoDate(addDays(ctx.today, leadDays)) <= needBy;
const costFields = (c: CalcResult<number>) => ({ estimatedCost: c.value, costFormula: c.formula, costInputs: c.inputs });
const finance = (i: Input) => ({ title: `Update exposure forecast for ${i.disruptionReference}`, ownerDepartment: 'FINANCE' as const });
const target = (i: Input) => i.shortfallWarehouseCodes.join(', ') || 'the affected warehouse';

function optionA(i: Input, ctx: AgentContext): Draft | null {
  const alt = i.bestAlternative;
  if (i.kind === 'TRANSPORT_DELAY' && i.transferCandidates.reduce((s, t) => s + t.qty, 0) >= i.shortfallQty) return null;
  const qty = Math.min(i.shortfallQty, alt?.procurableQty ?? 0);
  const cost = additionalProcurementCost(qty, alt?.unitPrice ?? i.originalUnitPrice, i.originalUnitPrice, ctx.settings.standardFreightPerUnit);
  return {
    key: 'A',
    title: alt ? `Emergency purchase from ${alt.supplierName}` : 'Emergency purchase from an alternative supplier',
    description: alt ? `Buy ${formatNumber(qty)} units of ${i.materialCode} from approved supplier ${alt.supplierName} at ${alt.unitPrice}/unit.` : 'No eligible alternative supplier is available.',
    ...costFields(cost),
    timeToRecoverDays: alt?.leadTimeDays ?? 0,
    coveredQty: qty,
    feasible: Boolean(alt?.feasible) && qty >= i.shortfallQty,
    responsibleDepartment: 'PROCUREMENT',
    advantages: alt ? [`Approved supplier delivers in ${alt.leadTimeDays} days`, 'Does not consume other warehouse buffers'] : [],
    limitations: alt ? [`Premium of ${formatNumber(alt.unitPrice - i.originalUnitPrice)}/unit over the original price`, 'Requires a new purchase order raised manually in ERP after approval'] : ['No eligible supplier found'],
    proposedActions: alt
      ? [
          { title: `Place emergency order with ${alt.supplierName} for ${formatNumber(qty)} units of ${i.materialCode} (manual ERP entry)`, ownerDepartment: 'PROCUREMENT' },
          { title: `Prepare receiving of ${formatNumber(qty)} units at ${target(i)}`, ownerDepartment: 'INVENTORY' },
          finance(i),
        ]
      : [finance(i)],
  };
}

function optionB(i: Input, ctx: AgentContext): Draft {
  const qty = i.transferCandidates.reduce((s, t) => s + t.qty, 0);
  const lead = ctx.settings.transferLeadDays;
  const routes = i.transferCandidates.map((t) => `${formatNumber(t.qty)} units ${t.fromWarehouseCode} → ${t.toWarehouseCode}`).join('; ');
  return {
    key: 'B',
    title: 'Inter-warehouse stock transfer',
    description: qty > 0 ? `Transfer surplus stock: ${routes}.` : 'No surplus stock is available for transfer.',
    ...costFields(transferCost(qty, ctx.settings.standardFreightPerUnit)),
    timeToRecoverDays: lead,
    coveredQty: qty,
    feasible: qty > 0 && qty >= i.shortfallQty && fits(ctx, lead, i.needByDate),
    responsibleDepartment: 'INVENTORY',
    advantages: qty > 0 ? ['Uses existing company stock at standard freight cost', `Stock arrives in ${lead} days`] : [],
    limitations: qty > 0 ? ['Reduces the safety buffer at the source warehouse', 'Original delayed PO still needs follow-up'] : ['No surplus warehouse'],
    proposedActions: [
      ...i.transferCandidates.map((t) => ({ title: `Transfer ${formatNumber(t.qty)} units of ${i.materialCode} from ${t.fromWarehouseCode} to ${t.toWarehouseCode}`, ownerDepartment: 'INVENTORY' as const })),
      { title: `Confirm production schedule at ${target(i)} with transferred stock`, ownerDepartment: 'PRODUCTION' },
      { title: `Confirm revised delivery date for ${i.poNumber ?? 'the delayed PO'} with ${i.supplierName}`, ownerDepartment: 'PROCUREMENT' },
      finance(i),
    ],
  };
}

function optionC(i: Input, ctx: AgentContext): Draft {
  const lead = ctx.settings.partialDeliveryLeadDays;
  return {
    key: 'C',
    title: `Partial expedited delivery from ${i.supplierName}`,
    description: `Ask ${i.supplierName} to air-ship ${formatNumber(i.shortfallQty)} units of the delayed order early.`,
    ...costFields(expeditedShippingCost(i.shortfallQty, ctx.settings.expeditedFreightPerUnit, ctx.settings.standardFreightPerUnit)),
    timeToRecoverDays: lead,
    coveredQty: i.shortfallQty,
    feasible: i.shortfallQty > 0 && fits(ctx, lead, i.needByDate),
    responsibleDepartment: 'PROCUREMENT',
    advantages: ['Keeps the original supplier and price', 'No new supplier qualification needed'],
    limitations: ['Depends on supplier confirmation; the supplier has just reported a problem', `Arrival in ${lead} days is close to the need-by date ${i.needByDate}`],
    proposedActions: [
      { title: `Request partial expedited delivery of ${formatNumber(i.shortfallQty)} units from ${i.supplierName} against ${i.poNumber ?? 'the delayed PO'}`, ownerDepartment: 'PROCUREMENT' },
      { title: `Prepare receiving at ${target(i)}`, ownerDepartment: 'INVENTORY' },
      finance(i),
    ],
  };
}

function optionD(i: Input, ctx: AgentContext): Draft {
  const c = i.rescheduleCandidate;
  return {
    key: 'D',
    title: 'Reprioritise production',
    description: c ? `Defer ${c.orderNo} (${c.facilityCode} ${c.productionLine}) and use its material for higher-priority orders.` : 'No lower-priority production order can be deferred.',
    ...costFields(downtimeExposure(i.lineDaysLost, ctx.settings.downtimeCostPerLineDay)),
    timeToRecoverDays: 0,
    coveredQty: c ? Math.min(i.shortfallQty, c.requiredQty) : 0,
    feasible: Boolean(c) && (c?.requiredQty ?? 0) >= i.shortfallQty,
    responsibleDepartment: 'PRODUCTION',
    advantages: ['Immediate, no external dependency', 'Protects HIGH priority customer commitments'],
    limitations: ['Deferred order incurs downtime cost (ESTIMATE)', 'Lower-priority customer dates move'],
    proposedActions: c
      ? [
          { title: `Reschedule ${c.orderNo} on ${c.productionLine} at ${c.facilityCode}`, ownerDepartment: 'PRODUCTION' },
          { title: 'Inform customers of revised dates for deferred orders', ownerDepartment: 'PROCUREMENT' },
          finance(i),
        ]
      : [finance(i)],
  };
}

function optionE(i: Input, ctx: AgentContext): Draft {
  const lead = ctx.settings.expeditedShipmentLeadDays;
  return {
    key: 'E',
    title: `Re-route or expedite shipment ${i.shipmentNo ?? ''}`.trim(),
    description: `Move ${formatNumber(i.shipmentQty)} units to air freight or an alternate carrier.`,
    ...costFields(expeditedShippingCost(i.shipmentQty, ctx.settings.expeditedFreightPerUnit, ctx.settings.standardFreightPerUnit)),
    timeToRecoverDays: lead,
    coveredQty: i.shipmentQty,
    feasible: fits(ctx, lead, i.needByDate),
    responsibleDepartment: 'PROCUREMENT',
    advantages: ['Recovers the full shipment quantity', 'No change of supplier'],
    limitations: ['Freight premium (ESTIMATE)', 'Depends on carrier capacity'],
    proposedActions: [
      { title: `Book air freight or alternate carrier for ${i.shipmentNo ?? 'the shipment'}`, ownerDepartment: 'PROCUREMENT' },
      { title: `Prepare receiving at ${target(i)}`, ownerDepartment: 'INVENTORY' },
      finance(i),
    ],
  };
}

/** Lowest-cost feasible option that covers the full shortfall; ties go to the faster option. */
export function pickRecommended(options: Draft[], shortfallQty: number): string {
  const covering = options.filter((o) => o.feasible && o.coveredQty >= shortfallQty);
  const pool = covering.length > 0 ? covering : options.filter((o) => o.feasible);
  const best = [...(pool.length > 0 ? pool : options)].sort((a, b) => a.estimatedCost - b.estimatedCost || a.timeToRecoverDays - b.timeToRecoverDays)[0];
  return best?.key ?? 'B';
}

/** Agent 7: builds recovery options from calculators; the LLM only writes the explanation. */
export const responseCoordinationAgent = defineAgent({
  name: 'ResponseCoordinationAgent',
  version: '1.0.0',
  inputSchema: responseCoordinationInput,
  outputSchema: responseCoordinationOutput,
  async run(input, ctx) {
    const drafts = [optionA(input, ctx), optionB(input, ctx), optionC(input, ctx), optionD(input, ctx), input.kind === 'TRANSPORT_DELAY' ? optionE(input, ctx) : null].filter(
      (o): o is Draft => o !== null,
    );
    const recommendedKey = pickRecommended(drafts, input.shortfallQty);
    const narrative = await ctx.llm.writeRecommendationNarrative({
      disruptionReference: input.disruptionReference,
      supplierName: input.supplierName,
      materialCode: input.materialCode,
      delayDays: input.delayDays,
      severity: input.severity,
      shortfallQty: input.shortfallQty,
      recommendedOptionKey: recommendedKey,
      options: drafts.map((o) => ({ key: o.key, title: o.title, estimatedCost: o.estimatedCost, timeToRecoverDays: o.timeToRecoverDays, coveredQty: o.coveredQty, feasible: o.feasible, recommended: o.key === recommendedKey, advantages: o.advantages, limitations: o.limitations })),
    });
    const options = drafts.map((o) => {
      const note = narrative.data.optionNotes.find((n) => n.key === o.key);
      return {
        ...o,
        recommended: o.key === recommendedKey,
        advantages: note?.advantages.length ? note.advantages : o.advantages,
        limitations: note?.limitations.length ? note.limitations : o.limitations,
        rationale: note?.rationale ?? '',
      };
    });
    const rec = options.find((o) => o.recommended);
    return {
      summary: `${options.length} recovery options prepared; Option ${recommendedKey} (${rec?.title}) recommended. Awaiting approval - nothing is executed automatically.`,
      findings: options.map((o) => ({
        message: `Option ${o.key}: ${o.title}, cost ${formatNumber(o.estimatedCost)}, ${o.timeToRecoverDays} days, ${o.feasible ? 'feasible' : 'not feasible'}.`,
        severity: o.recommended ? ('LOW' as const) : ('MEDIUM' as const),
      })),
      supportingRecords: [],
      confidence: narrative.source === 'AI' ? 0.85 : 0.8,
      uncertaintyNotes: narrative.source === 'FALLBACK' ? [`Narrative generated without AI (fallback): ${narrative.fallbackReason ?? 'n/a'}.`] : [],
      data: {
        options,
        recommendedOptionKey: recommendedKey,
        narrativeSummary: narrative.data.summary,
        narrativeSource: narrative.source,
        narrativeFallbackReason: narrative.fallbackReason ?? null,
      },
    };
  },
});
