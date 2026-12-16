import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { prisma, type Db } from './db/client';
import { authenticate } from './middleware/auth';
import { errorHandler } from './middleware/error';
import { buildOpenApiDocument } from './openapi';
import { Orchestrator } from './orchestrator/orchestrator';
import { authRouter } from './routes/auth';
import { disruptionsRouter } from './routes/disruptions';
import { healthRouter } from './routes/health';
import { miscRouter } from './routes/misc';
import { readRouter } from './routes/read';
import { recoveryRouter } from './routes/recovery';
import { simulateRouter } from './routes/simulate';
import type { RouteDeps } from './routes/deps';
import { createLlmService, type LlmService } from './services/llm';
import { createLogger, type Logger } from './services/logger';

export interface AppOptions {
  db?: Db;
  llm?: LlmService;
  logger?: Logger;
  orchestrator?: Orchestrator;
  loginRateLimit?: number;
  demoMode?: boolean;
}

export function createApp(options: AppOptions = {}): Express {
  const db = options.db ?? prisma;
  const logger = options.logger ?? createLogger([env.LLM_API_KEY, env.JWT_SECRET], env.NODE_ENV === 'test');
  const llm = options.llm ?? createLlmService(env, logger);
  const orchestrator = options.orchestrator ?? new Orchestrator({ db, llm, logger, stepDelayMs: env.AGENT_STEP_DELAY_MS });
  const deps: RouteDeps = { db, llm, logger, orchestrator, demoMode: options.demoMode ?? env.DEMO_MODE };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()) }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter(db, { loginRateLimit: options.loginRateLimit ?? env.LOGIN_RATE_LIMIT }));

  const openApi = buildOpenApiDocument();
  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApi);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApi));

  const api = express.Router();
  api.use(authenticate(db));
  api.use('/', readRouter(deps));
  api.use('/disruptions', disruptionsRouter(deps));
  api.use('/simulate', simulateRouter(deps));
  api.use('/', recoveryRouter(deps));
  api.use('/', miscRouter(deps));
  app.use('/api', api);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(errorHandler);

  return app;
}
