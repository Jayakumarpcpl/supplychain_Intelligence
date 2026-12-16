import type { AuthUser } from '../types/auth';
import type { Db } from '../db/client';
import type { LlmService } from '../services/llm';
import type { Logger } from '../services/logger';
import type { AgentContext } from '../agents/types';
import type { InventoryIntelligenceOutput } from '../agents/inventory-intelligence.agent';
import type { ProductionImpactOutput } from '../agents/production-impact.agent';
import type { SupplierMonitoringOutput } from '../agents/supplier-monitoring.agent';
import { daysBetween, toIsoDate } from '../domain/calculators';
import { InvestigationEvents } from './events';
import { saveAffectedPurchaseOrders, saveAlternatives, saveRecoveryPlan, saveRiskAssessment } from './persist';
import { buildAgentContext, defaultAgents, type AgentRegistry } from './registry';
import { runStep, skipStep, type StepDeps, type StepOutcome } from './step';

export interface OrchestratorOptions {
  db: Db;
  llm: LlmService;
  logger: Logger;
  events?: InvestigationEvents;
  agents?: AgentRegistry;
  stepDelayMs?: number;
}

export type InvestigationResult = { status: 'COMPLETED' | 'PARTIAL' | 'FAILED' | 'ALREADY_RUNNING'; disruptionId: string };

const PRIORITY_RANK = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const;

/** On API startup: runs interrupted by a restart can never finish, so mark them FAILED (re-run is then possible). */
export async function recoverInterruptedRuns(db: Db): Promise<number> {
  await db.disruption.updateMany({ where: { investigationStatus: 'RUNNING', status: 'INVESTIGATING' }, data: { status: 'OPEN' } });
  const result = await db.disruption.updateMany({ where: { investigationStatus: 'RUNNING' }, data: { investigationStatus: 'FAILED' } });
  return result.count;
}

/** Transport delays: stock must last until the revised arrival. Supplier delays: the reported delay. */
export function exposureDays(m: SupplierMonitoringOutput['data'], today: Date): number {
  if (m.kind === 'SUPPLIER_DELAY') return m.delayDays;
  return Math.max(1, Math.ceil(daysBetween(today, new Date(`${m.newExpectedDate}T00:00:00.000Z`))));
}

/** Lowest-priority impacted order (latest due date first) at a facility that has a shortfall. */
export function rescheduleCandidate(production: ProductionImpactOutput | null) {
  const orders = (production?.data.productionOrders ?? []).filter((o) => o.impacted && o.priority !== 'HIGH');
  const pick = orders.sort(
    (a, b) => PRIORITY_RANK[a.priority as keyof typeof PRIORITY_RANK] - PRIORITY_RANK[b.priority as keyof typeof PRIORITY_RANK] || b.dueDate.localeCompare(a.dueDate),
  )[0];
  return pick ? { orderNo: pick.orderNo, facilityCode: pick.facilityCode, productionLine: pick.productionLine, requiredQty: pick.requiredQty } : null;
}

function facilityGaps(inv: InventoryIntelligenceOutput) {
  return inv.data.warehouses
    .filter((w) => w.facilityId && w.facilityCode)
    .map((w) => ({ facilityId: w.facilityId as string, facilityCode: w.facilityCode as string, coverageGapDays: w.coverageGapDays, shortfallQty: w.shortfallQty }));
}

export class Orchestrator {
  readonly events: InvestigationEvents;
  private readonly agents: AgentRegistry;
  private readonly running = new Set<string>();
  private readonly deps: StepDeps;

  constructor(private readonly options: OrchestratorOptions) {
    this.events = options.events ?? new InvestigationEvents();
    this.agents = options.agents ?? defaultAgents;
    this.deps = { db: options.db, events: this.events, logger: options.logger, stepDelayMs: options.stepDelayMs ?? 0, retries: 1 };
  }

  isRunning(disruptionId: string): boolean {
    return this.running.has(disruptionId);
  }

  /** Runs the fixed agent graph 1 -> 2 -> 3 -> (4 || 5) -> 6 -> 7. Never creates purchase orders. */
  async runInvestigation(disruptionId: string, user: AuthUser | null): Promise<InvestigationResult> {
    if (this.running.has(disruptionId)) return { status: 'ALREADY_RUNNING', disruptionId };
    this.running.add(disruptionId);
    try {
      const { db } = this.options;
      const disruption = await db.disruption.findUniqueOrThrow({ where: { id: disruptionId }, include: { events: { orderBy: { createdAt: 'asc' }, take: 1 } } });
      await db.disruption.update({
        where: { id: disruptionId },
        data: { investigationStatus: 'RUNNING', status: disruption.status === 'OPEN' ? 'INVESTIGATING' : disruption.status },
      });
      const ctx = await buildAgentContext(db, this.options.llm, this.options.logger, user);
      const event = disruption.events[0];
      const outcomes = await this.runGraph(disruptionId, disruption.reference, event, ctx);
      return await this.finish(disruptionId, outcomes);
    } catch (error) {
      return await this.abort(disruptionId, error);
    } finally {
      this.running.delete(disruptionId);
    }
  }

  /** Unexpected error outside a step: never leave the disruption stuck in RUNNING. */
  private async abort(disruptionId: string, error: unknown): Promise<InvestigationResult> {
    this.options.logger.error('Investigation aborted', { disruptionId, reason: error instanceof Error ? error.message : 'unknown' });
    const { db } = this.options;
    const current = await db.disruption.findUnique({ where: { id: disruptionId } }).catch(() => null);
    if (current) {
      await db.disruption
        .update({ where: { id: disruptionId }, data: { investigationStatus: 'FAILED', status: current.status === 'INVESTIGATING' ? 'OPEN' : current.status } })
        .catch(() => undefined);
    }
    this.events.emit({ type: 'done', disruptionId, investigationStatus: 'FAILED' });
    return { status: 'FAILED', disruptionId };
  }

  private async runGraph(disruptionId: string, reference: string, event: { rawMessage: string; source: string } | undefined, ctx: AgentContext): Promise<StepOutcome<unknown>[]> {
    const a = this.agents;
    const d = this.deps;
    const source = event?.source === 'SIMULATED_CARRIER_FEED' ? 'SIMULATED_CARRIER_FEED' : 'SIMULATED_SUPPLIER_EMAIL';
    const s1 = await runStep(d, disruptionId, a.monitoring, { rawMessage: event?.rawMessage ?? '', source }, ctx);
    const m = s1.output?.data;
    if (!m) return [s1, ...(await this.skipAll(disruptionId, ['purchaseOrders', 'inventory', 'production', 'alternatives', 'risk', 'response'], a.monitoring.name))];

    const s2 = await runStep(d, disruptionId, a.purchaseOrders, { kind: m.kind, supplierId: m.supplierId, materialId: m.materialId, poNumber: m.poNumber, delayDays: m.delayDays, newExpectedDate: m.newExpectedDate }, ctx);
    if (s2.output) await saveAffectedPurchaseOrders(d.db, disruptionId, s2.output);
    if (!s2.output) return [s1, s2, ...(await this.skipAll(disruptionId, ['inventory', 'production', 'alternatives', 'risk', 'response'], a.purchaseOrders.name))];

    const s3 = await runStep(d, disruptionId, a.inventory, {
      materialId: m.materialId,
      exposureDays: exposureDays(m, ctx.today),
      newExpectedDate: m.newExpectedDate,
      affectedPurchaseOrderIds: s2.output.data.affectedPurchaseOrders.map((p) => p.purchaseOrderId),
      priorityWarehouseCode: m.destinationWarehouseCode,
    }, ctx);
    const inv = s3.output;
    if (!inv) return [s1, s2, s3, ...(await this.skipAll(disruptionId, ['production', 'alternatives', 'risk', 'response'], a.inventory.name))];

    const remaining = m.kind === 'TRANSPORT_DELAY' ? Math.max(0, inv.data.totalShortfallQty - inv.data.transferableQty) : inv.data.totalShortfallQty;
    const [s4, s5] = await Promise.all([
      runStep(d, disruptionId, a.production, { materialId: m.materialId, facilityGaps: facilityGaps(inv) }, ctx),
      runStep(d, disruptionId, a.alternatives, { materialId: m.materialId, originalSupplierId: m.supplierId, requiredQty: remaining, needByDate: inv.data.needByDate }, ctx),
    ]);
    if (s5.output) await saveAlternatives(d.db, disruptionId, s5.output);
    const best = s5.output?.data.alternatives.find((x) => x.supplierId === s5.output?.data.recommendedSupplierId) ?? null;

    const s6 = await runStep(d, disruptionId, a.risk, {
      delayedOrderValue: s2.output.data.delayedOrderValue,
      delayedOrderValueFormula: s2.output.data.delayedOrderValueFormula,
      originalUnitPrice: s2.output.data.originalUnitPrice,
      shortfallQty: inv.data.totalShortfallQty,
      maxCoverageGapDays: inv.data.maxCoverageGapDays,
      lineDaysLost: s4.output?.data.lineDaysLost ?? null,
      customerValueAtRisk: s4.output?.data.totalValueAtRisk ?? null,
      customerExposureFormula: s4.output?.data.customerExposureFormula ?? 'unavailable',
      highPriorityAtRisk: s4.output?.data.highPriorityAtRisk ?? false,
      bestAlternative: best ? { supplierName: best.supplierName, unitPrice: best.unitPrice, procurableQty: best.procurableQty } : null,
    }, ctx);
    if (s6.output) await saveRiskAssessment(d.db, disruptionId, s6.output);
    if (!s6.output) return [s1, s2, s3, s4, s5, s6, await skipStep(d, disruptionId, a.response, `Skipped: ${a.risk.name} did not complete`)];

    const s7 = await runStep(d, disruptionId, a.response, {
      kind: m.kind,
      disruptionReference: reference,
      supplierName: m.supplierName,
      materialCode: m.materialCode,
      delayDays: m.delayDays,
      severity: s6.output.data.severity,
      poNumber: m.poNumber,
      shipmentNo: m.shipmentNo,
      shipmentQty: m.kind === 'TRANSPORT_DELAY' ? s2.output.data.totalDelayedQty : 0,
      shortfallQty: inv.data.totalShortfallQty,
      shortfallWarehouseCodes: inv.data.warehouses.filter((w) => w.shortfallQty > 0).map((w) => w.code),
      needByDate: inv.data.needByDate,
      originalUnitPrice: s2.output.data.originalUnitPrice,
      transferCandidates: inv.data.transferCandidates,
      bestAlternative: best ? { supplierName: best.supplierName, unitPrice: best.unitPrice, leadTimeDays: best.leadTimeDays, procurableQty: best.procurableQty, feasible: best.feasible } : null,
      rescheduleCandidate: rescheduleCandidate(s4.output),
      lineDaysLost: s4.output?.data.lineDaysLost ?? 0,
    }, ctx);
    const all = [s1, s2, s3, s4, s5, s6, s7];
    if (s7.output) await saveRecoveryPlan(d.db, disruptionId, s7.output, all.some((s) => s.status !== 'COMPLETED'), !s7.reused);
    return all;
  }

  private async skipAll(disruptionId: string, keys: (keyof AgentRegistry)[], failed: string): Promise<StepOutcome<never>[]> {
    const out: StepOutcome<never>[] = [];
    for (const k of keys) out.push(await skipStep(this.deps, disruptionId, this.agents[k], `Skipped: ${failed} did not complete`));
    return out;
  }

  private async finish(disruptionId: string, outcomes: StepOutcome<unknown>[]): Promise<InvestigationResult> {
    const { db } = this.options;
    const allDone = outcomes.every((o) => o.status === 'COMPLETED');
    const plan = await db.recoveryPlan.findUnique({ where: { disruptionId } });
    const status = allDone ? 'COMPLETED' : plan ? 'PARTIAL' : 'FAILED';
    const current = await db.disruption.findUniqueOrThrow({ where: { id: disruptionId } });
    const nextStatus = plan && current.status === 'INVESTIGATING' ? (plan.status === 'PENDING_APPROVAL' ? 'PENDING_APPROVAL' : current.status) : current.status === 'INVESTIGATING' ? 'OPEN' : current.status;
    await db.disruption.update({ where: { id: disruptionId }, data: { investigationStatus: status, status: nextStatus } });
    this.events.emit({ type: 'done', disruptionId, investigationStatus: status });
    this.options.logger.info('Investigation finished', { disruptionId, status, at: toIsoDate(new Date()) });
    return { status, disruptionId };
  }
}
