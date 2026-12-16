import type { Db } from '../db/client';
import type { LlmService } from '../services/llm';
import type { Logger } from '../services/logger';
import type { Orchestrator } from '../orchestrator/orchestrator';
import type { Request } from 'express';
import type { AuthUser } from '../types/auth';

export interface RouteDeps {
  db: Db;
  llm: LlmService;
  logger: Logger;
  orchestrator: Orchestrator;
  /** Enables the demo reset route (env DEMO_MODE; off in production unless opted in). */
  demoMode: boolean;
}

/** The authenticated user; `authenticate` guarantees it is set on protected routers. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw new Error('authenticate middleware missing');
  return req.user;
}
