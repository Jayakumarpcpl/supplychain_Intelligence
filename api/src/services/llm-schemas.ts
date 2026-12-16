import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

/** Structured event extracted from a free-text supplier or carrier message. */
export const parsedSupplierMessageSchema = z.object({
  kind: z.enum(['SUPPLIER_DELAY', 'TRANSPORT_DELAY']),
  supplierName: z.string().min(1).nullable(),
  materialCode: z.string().min(1).nullable(),
  poNumber: z.string().min(1).nullable(),
  shipmentNo: z.string().min(1).nullable(),
  delayDays: z.number().int().positive().max(365).nullable(),
  newExpectedDate: isoDate.nullable(),
  reason: z.string().min(1).max(500),
});
export type ParsedSupplierMessage = z.infer<typeof parsedSupplierMessageSchema>;

export const narrativeOptionInputSchema = z.object({
  key: z.string(),
  title: z.string(),
  estimatedCost: z.number(),
  timeToRecoverDays: z.number(),
  coveredQty: z.number(),
  feasible: z.boolean(),
  recommended: z.boolean(),
  advantages: z.array(z.string()),
  limitations: z.array(z.string()),
});

/** Structured facts the narrative may use. Every number in the narrative must come from here. */
export const narrativeInputSchema = z.object({
  disruptionReference: z.string(),
  supplierName: z.string(),
  materialCode: z.string(),
  delayDays: z.number(),
  severity: z.string(),
  shortfallQty: z.number(),
  recommendedOptionKey: z.string(),
  options: z.array(narrativeOptionInputSchema),
});
export type NarrativeInput = z.infer<typeof narrativeInputSchema>;

export const narrativeSchema = z.object({
  summary: z.string().min(1).max(1200),
  optionNotes: z
    .array(
      z.object({
        key: z.string(),
        advantages: z.array(z.string().max(300)).max(6),
        limitations: z.array(z.string().max(300)).max(6),
        rationale: z.string().max(600),
      }),
    )
    .min(1),
});
export type Narrative = z.infer<typeof narrativeSchema>;

export type LlmSource = 'AI' | 'FALLBACK';

export interface LlmResult<T> {
  data: T;
  source: LlmSource;
  /** Why the fallback was used (provider none, timeout, validation failure...). */
  fallbackReason?: string;
}
