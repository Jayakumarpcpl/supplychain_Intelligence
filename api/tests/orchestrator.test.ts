import { beforeEach, describe, expect, it } from 'vitest';
import { Orchestrator, exposureDays, recoverInterruptedRuns, rescheduleCandidate } from '../src/orchestrator/orchestrator';
import { defaultAgents, type AgentRegistry } from '../src/orchestrator/registry';
import { InvestigationEvents, type InvestigationEvent } from '../src/orchestrator/events';
import { intakeMessage } from '../src/services/intake';
import { SAMPLE_CARRIER_MESSAGE, SAMPLE_SUPPLIER_EMAIL } from '../src/domain/sample-messages';
import { db, fallbackLlm, resetDb, silentLogger, userFor } from './helpers';

async function newDisruption(message = SAMPLE_SUPPLIER_EMAIL, source: 'SIMULATED_SUPPLIER_EMAIL' | 'SIMULATED_CARRIER_FEED' = 'SIMULATED_SUPPLIER_EMAIL') {
  return intakeMessage({ db, llm: fallbackLlm, logger: silentLogger }, { rawMessage: message, source, user: await userFor('procurement') });
}

function failing<K extends keyof AgentRegistry>(key: K, counter: { calls: number }): AgentRegistry {
  return {
    ...defaultAgents,
    [key]: { ...defaultAgents[key], run: async () => { counter.calls += 1; throw new Error(`${key} exploded`); } },
  } as AgentRegistry;
}

describe('Orchestrator', () => {
  beforeEach(resetDb);

  it('runs all 7 agents, persists results and creates a PENDING_APPROVAL plan without any PO', async () => {
    const intake = await newDisruption();
    const events: InvestigationEvent[] = [];
    const bus = new InvestigationEvents();
    bus.subscribe(intake.disruptionId, (e) => events.push(e));
    const result = await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger, events: bus }).runInvestigation(intake.disruptionId, null);

    expect(result.status).toBe('COMPLETED');
    const executions = await db.agentExecution.findMany({ where: { disruptionId: intake.disruptionId } });
    expect(executions).toHaveLength(7);
    expect(executions.every((e) => e.status === 'COMPLETED' && e.durationMs !== null)).toBe(true);
    const disruption = await db.disruption.findUniqueOrThrow({ where: { id: intake.disruptionId }, include: { riskAssessment: true, recoveryPlan: { include: { options: true } }, affectedPurchaseOrders: true, recommendations: true } });
    expect(disruption).toMatchObject({ status: 'PENDING_APPROVAL', investigationStatus: 'COMPLETED', severity: 'CRITICAL' });
    expect(disruption.riskAssessment).toMatchObject({ shortfallQty: 2000, coverageGapDays: 6.67, downtimeExposure: 566950, downtimeExposureIsEstimate: true, customerExposureIsEstimate: false });
    expect(disruption.recoveryPlan).toMatchObject({ status: 'PENDING_APPROVAL', recommendedOptionKey: 'B', narrativeSource: 'FALLBACK', isPartial: false });
    expect(disruption.recoveryPlan?.options).toHaveLength(4);
    expect(disruption.affectedPurchaseOrders).toHaveLength(1);
    expect(disruption.recommendations.find((r) => r.recommended)?.supplierId).toBe((await db.supplier.findUniqueOrThrow({ where: { code: 'SUP-002' } })).id);
    expect(await db.purchaseOrder.count()).toBe(20);
    expect(events.filter((e) => e.type === 'step' && e.status === 'COMPLETED')).toHaveLength(7);
    expect(events.at(-1)).toEqual({ type: 'done', disruptionId: intake.disruptionId, investigationStatus: 'COMPLETED' });
  });

  it('is idempotent: a repeated run reuses executions instead of duplicating them', async () => {
    const intake = await newDisruption();
    const orchestrator = new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger });
    await orchestrator.runInvestigation(intake.disruptionId, null);
    const events: InvestigationEvent[] = [];
    orchestrator.events.subscribe(intake.disruptionId, (e) => events.push(e));
    await orchestrator.runInvestigation(intake.disruptionId, null);
    expect(await db.agentExecution.count({ where: { disruptionId: intake.disruptionId } })).toBe(7);
    expect(await db.recoveryPlan.count({ where: { disruptionId: intake.disruptionId } })).toBe(1);
    expect(await db.recoveryOption.count()).toBe(4);
    expect(events.filter((e) => e.type === 'step').every((e) => e.type === 'step' && e.reused)).toBe(true);
  });

  it('retries a failing agent once, marks it FAILED and produces a partial report', async () => {
    const intake = await newDisruption();
    const counter = { calls: 0 };
    const result = await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger, agents: failing('alternatives', counter) }).runInvestigation(intake.disruptionId, null);
    expect(result.status).toBe('PARTIAL');
    expect(counter.calls).toBe(2);
    const alt = await db.agentExecution.findFirstOrThrow({ where: { disruptionId: intake.disruptionId, agentName: 'AlternativeSupplierAgent' } });
    expect(alt).toMatchObject({ status: 'FAILED', error: 'alternatives exploded' });
    const plan = await db.recoveryPlan.findUniqueOrThrow({ where: { disruptionId: intake.disruptionId }, include: { options: true } });
    expect(plan.isPartial).toBe(true);
    expect(plan.options.find((o) => o.key === 'A')?.feasible).toBe(false);
  });

  it('skips dependent steps when a required step fails and recovers on re-run without duplicates', async () => {
    const intake = await newDisruption();
    const result = await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger, agents: failing('inventory', { calls: 0 }) }).runInvestigation(intake.disruptionId, null);
    expect(result.status).toBe('FAILED');
    const statuses = await db.agentExecution.findMany({ where: { disruptionId: intake.disruptionId }, select: { agentName: true, status: true } });
    expect(statuses.filter((s) => s.status === 'SKIPPED')).toHaveLength(4);
    expect((await db.disruption.findUniqueOrThrow({ where: { id: intake.disruptionId } })).status).toBe('OPEN');

    const retry = await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger }).runInvestigation(intake.disruptionId, null);
    expect(retry.status).toBe('COMPLETED');
    expect(await db.agentExecution.count({ where: { disruptionId: intake.disruptionId } })).toBe(7);
    const inventory = await db.agentExecution.findFirstOrThrow({ where: { disruptionId: intake.disruptionId, agentName: 'InventoryIntelligenceAgent' } });
    expect(inventory.attempt).toBe(2);
  });

  it('re-runs downstream steps after a partial run and regenerates the undecided plan', async () => {
    const intake = await newDisruption();
    await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger, agents: failing('alternatives', { calls: 0 }) }).runInvestigation(intake.disruptionId, null);
    const retry = await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger }).runInvestigation(intake.disruptionId, null);
    expect(retry.status).toBe('COMPLETED');
    expect(await db.agentExecution.count({ where: { disruptionId: intake.disruptionId } })).toBe(7);
    const plan = await db.recoveryPlan.findUniqueOrThrow({ where: { disruptionId: intake.disruptionId }, include: { options: true } });
    expect(plan.isPartial).toBe(false);
    expect(plan.options.find((o) => o.key === 'A')).toMatchObject({ feasible: true, estimatedCost: 12400 });
    expect(await db.recoveryPlan.count()).toBe(1);
  });

  it('never leaves a disruption RUNNING when an unexpected error occurs', async () => {
    const intake = await newDisruption();
    const events: InvestigationEvent[] = [];
    const bus = new InvestigationEvents();
    bus.subscribe(intake.disruptionId, (e) => events.push(e));
    const brokenDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'affectedPurchaseOrder') return { upsert: async () => { throw new Error('db down'); } };
        return Reflect.get(target, prop, receiver);
      },
    });
    const orchestrator = new Orchestrator({ db: brokenDb, llm: fallbackLlm, logger: silentLogger, events: bus });
    const result = await orchestrator.runInvestigation(intake.disruptionId, null);
    expect(result.status).toBe('FAILED');
    expect(orchestrator.isRunning(intake.disruptionId)).toBe(false);
    expect(await db.disruption.findUniqueOrThrow({ where: { id: intake.disruptionId } })).toMatchObject({ investigationStatus: 'FAILED', status: 'OPEN' });
    expect(events.at(-1)).toEqual({ type: 'done', disruptionId: intake.disruptionId, investigationStatus: 'FAILED' });
  });

  it('marks runs interrupted by a restart as FAILED on startup', async () => {
    const intake = await newDisruption();
    await db.disruption.update({ where: { id: intake.disruptionId }, data: { investigationStatus: 'RUNNING', status: 'INVESTIGATING' } });
    expect(await recoverInterruptedRuns(db)).toBe(1);
    expect(await db.disruption.findUniqueOrThrow({ where: { id: intake.disruptionId } })).toMatchObject({ investigationStatus: 'FAILED', status: 'OPEN' });
  });

  it('returns ALREADY_RUNNING for a concurrent trigger', async () => {
    const intake = await newDisruption();
    const orchestrator = new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger, stepDelayMs: 20 });
    const [first, second] = await Promise.all([orchestrator.runInvestigation(intake.disruptionId, null), orchestrator.runInvestigation(intake.disruptionId, null)]);
    expect(first.status).toBe('COMPLETED');
    expect(second.status).toBe('ALREADY_RUNNING');
    expect(orchestrator.isRunning(intake.disruptionId)).toBe(false);
  });

  it('runs the transport scenario with option E and no option A', async () => {
    const intake = await newDisruption(SAMPLE_CARRIER_MESSAGE, 'SIMULATED_CARRIER_FEED');
    expect(intake.kind).toBe('TRANSPORT_DELAY');
    await new Orchestrator({ db, llm: fallbackLlm, logger: silentLogger }).runInvestigation(intake.disruptionId, null);
    const plan = await db.recoveryPlan.findUniqueOrThrow({ where: { disruptionId: intake.disruptionId }, include: { options: true } });
    expect(plan.options.map((o) => o.key).sort()).toEqual(['B', 'C', 'D', 'E']);
    expect(plan.options.find((o) => o.key === 'E')?.estimatedCost).toBe(3360);
    const disruption = await db.disruption.findUniqueOrThrow({ where: { id: intake.disruptionId }, include: { riskAssessment: true } });
    expect(disruption).toMatchObject({ type: 'TRANSPORT_DELAY', severity: 'HIGH' });
    expect(disruption.riskAssessment).toMatchObject({ shortfallQty: 450, coverageGapDays: 3 });
  });
});

describe('orchestrator helpers', () => {
  it('uses the delay for supplier delays and days to arrival for transport delays', () => {
    const today = new Date('2026-12-16T00:00:00.000Z');
    const base = { delayDays: 4, newExpectedDate: '2026-12-23' } as const;
    expect(exposureDays({ ...base, kind: 'SUPPLIER_DELAY' } as never, today)).toBe(4);
    expect(exposureDays({ ...base, kind: 'TRANSPORT_DELAY' } as never, today)).toBe(7);
  });

  it('picks the lowest-priority impacted order to reschedule', () => {
    const order = (orderNo: string, priority: string, dueDate: string, impacted = true) => ({ orderNo, priority, dueDate, impacted, facilityCode: 'F', productionLine: 'L', requiredQty: 10 });
    const output = { data: { productionOrders: [order('P1', 'HIGH', '2026-12-20'), order('P2', 'MEDIUM', '2026-12-28'), order('P3', 'MEDIUM', '2026-12-30'), order('P4', 'LOW', '2026-12-25', false)] } } as never;
    expect(rescheduleCandidate(output)?.orderNo).toBe('P3');
    expect(rescheduleCandidate(null)).toBeNull();
  });
});
