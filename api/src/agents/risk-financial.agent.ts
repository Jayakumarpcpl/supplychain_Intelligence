import { z } from 'zod';
import { additionalProcurementCost, downtimeExposure, expeditedShippingCost, round2, severityScore } from '../domain/calculators';
import { agentOutputBaseSchema, defineAgent, severitySchema } from './types';

export const riskFinancialInput = z.object({
  delayedOrderValue: z.number(),
  delayedOrderValueFormula: z.string(),
  originalUnitPrice: z.number(),
  shortfallQty: z.number(),
  maxCoverageGapDays: z.number(),
  /** null when the production impact step failed (partial report). */
  lineDaysLost: z.number().nullable(),
  customerValueAtRisk: z.number().nullable(),
  customerExposureFormula: z.string(),
  highPriorityAtRisk: z.boolean(),
  bestAlternative: z.object({ supplierName: z.string(), unitPrice: z.number(), procurableQty: z.number() }).nullable(),
});

const costLineSchema = z.object({
  key: z.enum(['delayedOrderValue', 'additionalProcurementCost', 'expeditedShippingCost', 'downtimeExposure', 'customerExposure', 'totalEstimatedExposure']),
  label: z.string(),
  value: z.number(),
  basis: z.enum(['ACTUAL', 'ESTIMATE']),
  formula: z.string(),
  inputs: z.record(z.string(), z.union([z.number(), z.string(), z.null()])),
});
export type CostLine = z.infer<typeof costLineSchema>;

export const riskFinancialOutput = agentOutputBaseSchema.extend({
  data: z.object({
    severity: severitySchema,
    severityRule: z.string(),
    coverageGapDays: z.number(),
    shortfallQty: z.number(),
    costLines: z.array(costLineSchema),
  }),
});
export type RiskFinancialOutput = z.infer<typeof riskFinancialOutput>;

/** Agent 6: severity and financial impact. ACTUAL = from records, ESTIMATE = uses sample cost assumptions. */
export const riskFinancialAgent = defineAgent({
  name: 'RiskFinancialAgent',
  version: '1.0.0',
  inputSchema: riskFinancialInput,
  outputSchema: riskFinancialOutput,
  async run(input, ctx) {
    const s = ctx.settings;
    const altQty = Math.min(input.shortfallQty, input.bestAlternative?.procurableQty ?? 0);
    const procurement = additionalProcurementCost(altQty, input.bestAlternative?.unitPrice ?? input.originalUnitPrice, input.originalUnitPrice, s.standardFreightPerUnit);
    const expedited = expeditedShippingCost(input.shortfallQty, s.expeditedFreightPerUnit, s.standardFreightPerUnit);
    const downtime = downtimeExposure(input.lineDaysLost ?? 0, s.downtimeCostPerLineDay);
    const customerValue = input.customerValueAtRisk ?? 0;
    const severity = severityScore(input.maxCoverageGapDays, customerValue, input.highPriorityAtRisk);
    const costLines: CostLine[] = [
      { key: 'delayedOrderValue', label: 'Value of delayed purchase orders', value: input.delayedOrderValue, basis: 'ACTUAL', formula: input.delayedOrderValueFormula, inputs: {} },
      { key: 'additionalProcurementCost', label: `Additional procurement cost${input.bestAlternative ? ` (${input.bestAlternative.supplierName})` : ''}`, value: procurement.value, basis: 'ESTIMATE', formula: procurement.formula, inputs: procurement.inputs },
      { key: 'expeditedShippingCost', label: 'Expedited shipping premium for the shortfall', value: expedited.value, basis: 'ESTIMATE', formula: expedited.formula, inputs: expedited.inputs },
      { key: 'downtimeExposure', label: 'Production downtime exposure (no action)', value: downtime.value, basis: 'ESTIMATE', formula: downtime.formula, inputs: downtime.inputs },
      { key: 'customerExposure', label: 'Customer order value at risk', value: customerValue, basis: 'ACTUAL', formula: input.customerExposureFormula, inputs: {} },
      { key: 'totalEstimatedExposure', label: 'Total estimated exposure (no action)', value: round2(downtime.value + customerValue), basis: 'ESTIMATE', formula: 'downtimeExposure + customerExposure', inputs: { downtimeExposure: downtime.value, customerExposure: customerValue } },
    ];
    const notes = ['ESTIMATE lines use SAMPLE ASSUMPTIONS from organisation settings (Simulated demo data).'];
    if (input.lineDaysLost === null) notes.push('Production impact unavailable: downtime exposure set to 0 (partial report).');
    if (input.customerValueAtRisk === null) notes.push('Customer exposure unavailable (partial report).');
    if (!input.bestAlternative) notes.push('No alternative supplier purchase in scope: additional procurement cost is 0.');
    return {
      summary: `Severity ${severity.value}: coverage gap ${input.maxCoverageGapDays} days, estimated exposure ${costLines[5]?.value} if no action is taken.`,
      findings: [
        { message: `Severity ${severity.value} (gap ${input.maxCoverageGapDays} days, HIGH-priority order at risk: ${input.highPriorityAtRisk ? 'yes' : 'no'}).`, severity: severity.value },
        { message: `Downtime exposure ${downtime.value} (ESTIMATE) and customer value at risk ${customerValue} (ACTUAL).`, severity: severity.value },
      ],
      supportingRecords: [],
      confidence: input.lineDaysLost === null || input.customerValueAtRisk === null ? 0.6 : 0.85,
      uncertaintyNotes: notes,
      data: { severity: severity.value, severityRule: severity.formula, coverageGapDays: input.maxCoverageGapDays, shortfallQty: input.shortfallQty, costLines },
    };
  },
});
