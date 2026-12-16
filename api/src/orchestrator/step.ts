import type { Prisma } from '@prisma/client';
import type { z, ZodType } from 'zod';
import type { Agent, AgentContext, AgentOutputBase } from '../agents/types';
import type { Db } from '../db/client';
import type { Logger } from '../services/logger';
import type { InvestigationEvents } from './events';
import { idempotencyKey } from './registry';

export interface StepOutcome<T> {
  status: 'COMPLETED' | 'FAILED' | 'SKIPPED';
  output: T | null;
  reused: boolean;
}

export interface StepDeps {
  db: Db;
  events: InvestigationEvents;
  logger: Logger;
  stepDelayMs: number;
  retries: number;
}

export const toJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

/** Key-order independent JSON (PostgreSQL jsonb does not preserve key order). */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

const sameInput = (stored: unknown, input: unknown): boolean => stableStringify(stored) === stableStringify(toJson(input));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Marks a step SKIPPED because a required dependency did not complete. */
export async function skipStep(deps: StepDeps, disruptionId: string, agent: { name: string; version: string }, reason: string): Promise<StepOutcome<never>> {
  const key = idempotencyKey(disruptionId, agent.name, agent.version);
  await deps.db.agentExecution.upsert({
    where: { idempotencyKey: key },
    create: { disruptionId, agentName: agent.name, agentVersion: agent.version, status: 'SKIPPED', error: reason, idempotencyKey: key },
    update: { status: 'SKIPPED', error: reason, output: undefined },
  });
  deps.events.emit({ type: 'step', disruptionId, agentName: agent.name, status: 'SKIPPED', error: reason });
  return { status: 'SKIPPED', output: null, reused: false };
}

async function attempt<I extends ZodType, O extends ZodType<AgentOutputBase>>(agent: Agent<I, O>, input: z.infer<I>, ctx: AgentContext, retries: number, logger: Logger): Promise<z.infer<O>> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i += 1) {
    try {
      return await agent.run(input, ctx);
    } catch (error) {
      lastError = error;
      logger.warn(`${agent.name} attempt ${i + 1} failed`, { reason: error instanceof Error ? error.message : 'unknown' });
    }
  }
  throw lastError;
}

/**
 * Runs one agent idempotently: a COMPLETED execution with the same key AND the same input is reused instead of
 * re-run. If upstream results changed (different input), the step re-runs on the same row. Failed steps are
 * retried once, then recorded as FAILED. Rows are updated, never duplicated.
 */
export async function runStep<I extends ZodType, O extends ZodType<AgentOutputBase>>(
  deps: StepDeps,
  disruptionId: string,
  agent: Agent<I, O>,
  input: z.infer<I>,
  ctx: AgentContext,
): Promise<StepOutcome<z.infer<O>>> {
  const key = idempotencyKey(disruptionId, agent.name, agent.version);
  const existing = await deps.db.agentExecution.findUnique({ where: { idempotencyKey: key } });
  if (existing?.status === 'COMPLETED' && existing.output && sameInput(existing.input, input)) {
    deps.events.emit({ type: 'step', disruptionId, agentName: agent.name, status: 'COMPLETED', durationMs: existing.durationMs, reused: true });
    return { status: 'COMPLETED', output: agent.outputSchema.parse(existing.output), reused: true };
  }

  const startedAt = new Date();
  const execution = await deps.db.agentExecution.upsert({
    where: { idempotencyKey: key },
    create: { disruptionId, agentName: agent.name, agentVersion: agent.version, status: 'RUNNING', input: toJson(input), idempotencyKey: key, startedAt },
    update: { status: 'RUNNING', input: toJson(input), attempt: { increment: 1 }, error: null, startedAt },
  });
  deps.events.emit({ type: 'step', disruptionId, agentName: agent.name, status: 'RUNNING' });
  if (deps.stepDelayMs > 0) await sleep(deps.stepDelayMs);

  try {
    const output = await attempt(agent, input, ctx, deps.retries, deps.logger);
    const durationMs = Date.now() - startedAt.getTime();
    await deps.db.$transaction([
      deps.db.agentExecution.update({
        where: { id: execution.id },
        data: { status: 'COMPLETED', output: toJson(output), durationMs, confidence: output.confidence, completedAt: new Date() },
      }),
      deps.db.agentFinding.deleteMany({ where: { executionId: execution.id } }),
      deps.db.agentFinding.createMany({
        data: output.findings.map((f) => ({ ...f, disruptionId, executionId: execution.id })),
      }),
    ]);
    deps.events.emit({ type: 'step', disruptionId, agentName: agent.name, status: 'COMPLETED', durationMs });
    return { status: 'COMPLETED', output, reused: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Agent failed';
    const durationMs = Date.now() - startedAt.getTime();
    await deps.db.agentExecution.update({ where: { id: execution.id }, data: { status: 'FAILED', error: message.slice(0, 1000), durationMs, completedAt: new Date() } });
    deps.events.emit({ type: 'step', disruptionId, agentName: agent.name, status: 'FAILED', durationMs, error: message });
    return { status: 'FAILED', output: null, reused: false };
  }
}
