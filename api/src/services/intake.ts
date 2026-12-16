import { AgentValidationError } from '../agents/types';
import type { Db } from '../db/client';
import { HttpError } from '../domain/errors';
import type { AuthUser } from '../types/auth';
import type { LlmService } from './llm';
import type { Logger } from './logger';
import { buildAgentContext, defaultAgents, idempotencyKey } from '../orchestrator/registry';
import { toJson } from '../orchestrator/step';

export type IntakeSource = 'SIMULATED_SUPPLIER_EMAIL' | 'SIMULATED_CARRIER_FEED';

export interface IntakeResult {
  disruptionId: string;
  reference: string;
  duplicate: boolean;
  kind: 'SUPPLIER_DELAY' | 'TRANSPORT_DELAY';
  supplierName: string;
  materialCode: string;
  delayDays: number;
  newExpectedDate: string;
  shipmentNo: string | null;
  affectedPoNumbers: string[];
  parserSource: 'AI' | 'FALLBACK';
}

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

async function nextReference(db: Db, today: Date): Promise<string> {
  const year = today.getUTCFullYear();
  const count = await db.disruption.count({ where: { reference: { startsWith: `DSR-${year}-` } } });
  return `DSR-${year}-${String(count + 1).padStart(4, '0')}`;
}

/**
 * Simulated connector intake: runs SupplierMonitoringAgent (agent 1), then persists the validated event as a
 * Disruption + DisruptionEvent and records agent 1's execution so the orchestrator reuses it.
 * A repeated trigger for the same open event returns the existing disruption (idempotent).
 */
export async function intakeMessage(
  deps: { db: Db; llm: LlmService; logger: Logger },
  input: { rawMessage: string; source: IntakeSource; user: AuthUser },
): Promise<IntakeResult> {
  const { db } = deps;
  const ctx = await buildAgentContext(db, deps.llm, deps.logger, input.user);
  const agent = defaultAgents.monitoring;
  const started = Date.now();
  let output;
  try {
    output = await agent.run({ rawMessage: input.rawMessage, source: input.source }, ctx);
  } catch (error) {
    if (error instanceof AgentValidationError) throw new HttpError(422, error.message);
    throw error;
  }
  const m = output.data;
  const openLines = await ctx.data.openPurchaseOrderItems(m.supplierId, m.materialId);
  const affectedPoNumbers = m.kind === 'TRANSPORT_DELAY' && m.poNumber ? [m.poNumber] : openLines.map((l) => l.purchaseOrder.poNumber);
  const base = { kind: m.kind, supplierName: m.supplierName, materialCode: m.materialCode, delayDays: m.delayDays, newExpectedDate: m.newExpectedDate, shipmentNo: m.shipmentNo, affectedPoNumbers, parserSource: m.parserSource };

  const duplicate = await db.disruption.findFirst({
    where: { supplierId: m.supplierId, materialId: m.materialId, shipmentId: m.shipmentId, newExpectedDate: d(m.newExpectedDate), status: { notIn: ['CLOSED', 'REJECTED'] } },
  });
  if (duplicate) return { ...base, disruptionId: duplicate.id, reference: duplicate.reference, duplicate: true };

  const reference = await nextReference(db, ctx.today);
  const disruption = await db.disruption.create({
    data: {
      reference,
      type: m.kind,
      supplierId: m.supplierId,
      materialId: m.materialId,
      shipmentId: m.shipmentId,
      delayDays: m.delayDays,
      originalExpectedDate: m.originalExpectedDate ? d(m.originalExpectedDate) : null,
      newExpectedDate: d(m.newExpectedDate),
      reason: m.reason,
      createdById: input.user.id,
      events: { create: { rawMessage: input.rawMessage, parsed: toJson(m.parsed), source: input.source, parserSource: m.parserSource } },
    },
  });
  const execution = await db.agentExecution.create({
    data: {
      disruptionId: disruption.id,
      agentName: agent.name,
      agentVersion: agent.version,
      status: 'COMPLETED',
      input: toJson({ rawMessage: input.rawMessage, source: input.source }),
      output: toJson(output),
      durationMs: Date.now() - started,
      confidence: output.confidence,
      idempotencyKey: idempotencyKey(disruption.id, agent.name, agent.version),
      startedAt: new Date(started),
      completedAt: new Date(),
    },
  });
  await db.agentFinding.createMany({ data: output.findings.map((f) => ({ ...f, disruptionId: disruption.id, executionId: execution.id })) });
  return { ...base, disruptionId: disruption.id, reference, duplicate: false };
}
