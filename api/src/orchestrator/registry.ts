import { alternativeSupplierAgent } from '../agents/alternative-supplier.agent';
import { inventoryIntelligenceAgent } from '../agents/inventory-intelligence.agent';
import { productionImpactAgent } from '../agents/production-impact.agent';
import { purchaseOrderAnalysisAgent } from '../agents/purchase-order-analysis.agent';
import { responseCoordinationAgent } from '../agents/response-coordination.agent';
import { riskFinancialAgent } from '../agents/risk-financial.agent';
import { supplierMonitoringAgent } from '../agents/supplier-monitoring.agent';
import { createDataReader } from '../agents/data-reader';
import { costSettingsSchema, type AgentContext } from '../agents/types';
import type { Db } from '../db/client';
import type { LlmService } from '../services/llm';
import type { Logger } from '../services/logger';
import type { AuthUser } from '../types/auth';

export const defaultAgents = {
  monitoring: supplierMonitoringAgent,
  purchaseOrders: purchaseOrderAnalysisAgent,
  inventory: inventoryIntelligenceAgent,
  production: productionImpactAgent,
  alternatives: alternativeSupplierAgent,
  risk: riskFinancialAgent,
  response: responseCoordinationAgent,
};
export type AgentRegistry = typeof defaultAgents;

/** Investigation order shown in the UI timeline. */
export const AGENT_ORDER = (Object.keys(defaultAgents) as (keyof AgentRegistry)[]).map((k) => defaultAgents[k].name);

export async function buildAgentContext(db: Db, llm: LlmService, logger: Logger, user: AuthUser | null): Promise<AgentContext> {
  const org = await db.organisation.findFirst({ include: { settings: true } });
  if (!org) throw new Error('Organisation not seeded');
  const settings = costSettingsSchema.parse(Object.fromEntries(org.settings.map((s) => [s.key, s.value])));
  return { data: createDataReader(db), user, logger, llm, today: org.simulationDate, settings };
}

export const idempotencyKey = (disruptionId: string, agentName: string, version: string): string => `${disruptionId}:${agentName}:${version}`;
