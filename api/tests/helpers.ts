import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app';
import { seedDatabase } from '../src/db/seed-data';
import { Orchestrator } from '../src/orchestrator/orchestrator';
import { LlmService } from '../src/services/llm';
import { createLogger } from '../src/services/logger';
import { signToken, toAuthUser } from '../src/services/auth';
import type { AuthUser } from '../src/types/auth';
import type { AgentContext } from '../src/agents/types';
import { buildAgentContext } from '../src/orchestrator/registry';

export const db = new PrismaClient();
export const silentLogger = createLogger([], true);
export const fallbackLlm = new LlmService(null, { logger: silentLogger });

export type DemoRole = 'admin' | 'procurement' | 'inventory' | 'production' | 'finance' | 'executive';

export async function resetDb(): Promise<void> {
  await seedDatabase(db);
}

export async function userFor(role: DemoRole): Promise<AuthUser> {
  return toAuthUser(await db.user.findUniqueOrThrow({ where: { email: `${role}@meridian.demo` } }));
}

export async function tokenFor(role: DemoRole): Promise<string> {
  return signToken(await userFor(role));
}

export function testApp(orchestrator?: Orchestrator): Express {
  return createApp({ db, llm: fallbackLlm, logger: silentLogger, orchestrator, loginRateLimit: 1000 });
}

export async function agentContext(): Promise<AgentContext> {
  return buildAgentContext(db, fallbackLlm, silentLogger, await userFor('procurement'));
}

export const auth = async (role: DemoRole) => ({ Authorization: `Bearer ${await tokenFor(role)}` });

export { request };
