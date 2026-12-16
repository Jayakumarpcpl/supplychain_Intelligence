import { z, type ZodType } from 'zod';
import type { AuthUser } from '../types/auth';
import type { LlmService } from '../services/llm';
import type { Logger } from '../services/logger';
import type { DataReader } from './data-reader';

export const severitySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

export const findingSchema = z.object({ message: z.string(), severity: severitySchema });

export const supportingRecordSchema = z.object({
  type: z.enum(['Supplier', 'Material', 'PurchaseOrder', 'Shipment', 'Warehouse', 'ProductionOrder', 'CustomerOrder', 'Facility']),
  id: z.string(),
  label: z.string(),
});
export type SupportingRecord = z.infer<typeof supportingRecordSchema>;

/** Fields every agent output carries, so the UI timeline can render any agent the same way. */
export const agentOutputBaseSchema = z.object({
  summary: z.string(),
  findings: z.array(findingSchema),
  supportingRecords: z.array(supportingRecordSchema),
  confidence: z.number().min(0).max(1),
  uncertaintyNotes: z.array(z.string()),
});

/** Sample cost assumptions from organisation settings (Simulated demo data). */
export const costSettingsSchema = z.object({
  standardFreightPerUnit: z.number(),
  expeditedFreightPerUnit: z.number(),
  downtimeCostPerLineDay: z.number(),
  transferLeadDays: z.number(),
  partialDeliveryLeadDays: z.number(),
  expeditedShipmentLeadDays: z.number(),
});
export type CostSettings = z.infer<typeof costSettingsSchema>;

export interface AgentContext {
  data: DataReader;
  user: AuthUser | null;
  logger: Logger;
  llm: LlmService;
  /** Simulated "today" from the organisation, so demo numbers are reproducible. */
  today: Date;
  settings: CostSettings;
}

export type AgentOutputBase = z.infer<typeof agentOutputBaseSchema>;

export interface Agent<I extends ZodType, O extends ZodType<AgentOutputBase>> {
  name: string;
  version: string;
  inputSchema: I;
  outputSchema: O;
  run(input: z.infer<I>, ctx: AgentContext): Promise<z.infer<O>>;
}

/** Raised when the input cannot be matched to real records (e.g. unknown supplier). */
export class AgentValidationError extends Error {}

export function defineAgent<I extends ZodType, O extends ZodType<AgentOutputBase>>(agent: Agent<I, O>): Agent<I, O> {
  return {
    ...agent,
    async run(input, ctx) {
      const parsedInput = agent.inputSchema.parse(input);
      return agent.outputSchema.parse(await agent.run(parsedInput, ctx));
    },
  };
}

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
