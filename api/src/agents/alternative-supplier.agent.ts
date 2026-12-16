import { z } from 'zod';
import { rankAlternatives } from '../domain/calculators';
import { agentOutputBaseSchema, defineAgent, isoDateSchema } from './types';

export const alternativeSupplierInput = z.object({
  materialId: z.string(),
  originalSupplierId: z.string(),
  requiredQty: z.number().min(0),
  needByDate: isoDateSchema,
});

const alternativeSchema = z.object({
  supplierId: z.string(),
  supplierName: z.string(),
  country: z.string(),
  approvalStatus: z.enum(['APPROVED', 'PENDING', 'REJECTED']),
  certification: z.string(),
  compatible: z.boolean(),
  unitPrice: z.number(),
  leadTimeDays: z.number(),
  availableQty: z.number(),
  onTimeRate: z.number(),
  eligible: z.boolean(),
  ineligibleReason: z.string().nullable(),
  feasible: z.boolean(),
  feasibilityNotes: z.array(z.string()),
  arrivalDate: isoDateSchema,
  procurableQty: z.number(),
  totalCost: z.number(),
  rank: z.number().nullable(),
});

export const alternativeSupplierOutput = agentOutputBaseSchema.extend({
  data: z.object({
    requiredQty: z.number(),
    needByDate: isoDateSchema,
    alternatives: z.array(alternativeSchema),
    recommendedSupplierId: z.string().nullable(),
    rankingFormula: z.string(),
  }),
});
export type AlternativeSupplierOutput = z.infer<typeof alternativeSupplierOutput>;

/** Agent 5: compares alternative sources. Unapproved suppliers are listed but never recommended. */
export const alternativeSupplierAgent = defineAgent({
  name: 'AlternativeSupplierAgent',
  version: '1.0.0',
  inputSchema: alternativeSupplierInput,
  outputSchema: alternativeSupplierOutput,
  async run(input, ctx) {
    const sources = (await ctx.data.supplierMaterials(input.materialId)).filter((s) => s.supplierId !== input.originalSupplierId);
    const extra = new Map(sources.map((s) => [s.supplierId, s.supplier]));
    const ranked = rankAlternatives(
      sources.map((s) => ({
        supplierId: s.supplierId,
        supplierName: s.supplier.name,
        approvalStatus: s.supplier.approvalStatus,
        compatible: s.compatible,
        certification: s.supplier.certification,
        unitPrice: s.unitPrice,
        leadTimeDays: s.leadTimeDays,
        availableQty: s.availableQty,
      })),
      new Date(`${input.needByDate}T00:00:00.000Z`),
      Math.max(1, input.requiredQty),
      ctx.today,
    );
    const alternatives = ranked.value.map((a) => ({
      ...a,
      country: extra.get(a.supplierId)?.country ?? '',
      onTimeRate: extra.get(a.supplierId)?.onTimeRate ?? 0,
    }));
    const best = input.requiredQty > 0 ? (alternatives.find((a) => a.rank === 1 && a.feasible) ?? null) : null;
    const notes: string[] = [];
    if (input.requiredQty === 0) notes.push('No remaining shortfall; alternatives listed for reference only.');
    else if (!best) notes.push('No eligible alternative can deliver the required quantity before the need-by date.');
    const summary =
      input.requiredQty === 0
        ? 'No alternative supplier needed: the remaining shortfall is covered. Alternatives listed for reference.'
        : best
          ? `${best.supplierName} is the best eligible alternative: ${best.procurableQty} units at ${best.unitPrice}/unit, arriving ${best.arrivalDate}.`
          : 'No eligible alternative supplier can cover the shortfall in time.';
    return {
      summary,
      findings: alternatives.map((a) => ({
        message: a.eligible
          ? `${a.supplierName}: rank ${a.rank}, ${a.unitPrice}/unit, lead ${a.leadTimeDays} days${a.feasible ? '' : ` (${a.feasibilityNotes.join('; ')})`}.`
          : `${a.supplierName} is NOT eligible: ${a.ineligibleReason}.`,
        severity: a.eligible ? ('LOW' as const) : ('MEDIUM' as const),
      })),
      supportingRecords: alternatives.map((a) => ({ type: 'Supplier' as const, id: a.supplierId, label: a.supplierName })),
      confidence: best ? 0.85 : 0.6,
      uncertaintyNotes: [...notes, 'Supplier capacity and lead time are taken from the supplier master and need confirmation.'],
      data: {
        requiredQty: input.requiredQty,
        needByDate: input.needByDate,
        alternatives,
        recommendedSupplierId: best?.supplierId ?? null,
        rankingFormula: ranked.formula,
      },
    };
  },
});
