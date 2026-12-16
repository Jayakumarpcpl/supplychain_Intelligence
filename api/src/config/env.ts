import 'dotenv/config';
import { z } from 'zod';

const DEV_JWT_SECRET = 'dev-only-insecure-jwt-secret-change-me';
/** Secrets that are published in this repository and must never be used in production. */
export const KNOWN_PUBLIC_SECRETS = [DEV_JWT_SECRET, 'change-me-to-a-long-random-secret-value'];

const booleanFlag = z.enum(['true', 'false']).transform((v) => v === 'true');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1).default('file:./dev.db'),
    JWT_SECRET: z.string().min(16).default(DEV_JWT_SECRET),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    LLM_PROVIDER: z.enum(['openai', 'azure-openai', 'anthropic', 'none']).default('none'),
    LLM_API_KEY: z.string().default(''),
    LLM_MODEL: z.string().default(''),
    // Azure OpenAI resource endpoint, e.g. https://my-resource.openai.azure.com (azure-openai only).
    LLM_ENDPOINT: z.string().default(''),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
    // Demo pacing so the live investigation timeline is visible; 0 in tests.
    AGENT_STEP_DELAY_MS: z.coerce.number().int().min(0).default(0),
    LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(20),
    // Express "trust proxy" setting: "loopback" locally; "uniquelocal" behind the nginx container (Docker network).
    TRUST_PROXY: z.string().min(1).default('loopback'),
    // Enables POST /api/simulate/reset. Always on outside production; must be opted in for production.
    DEMO_MODE: booleanFlag.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== 'production') return;
    if (value.JWT_SECRET.length < 32 || KNOWN_PUBLIC_SECRETS.includes(value.JWT_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'Production needs a unique JWT_SECRET of at least 32 characters' });
    }
  })
  .transform((value) => ({ ...value, DEMO_MODE: value.DEMO_MODE ?? value.NODE_ENV !== 'production' }));

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    // Report only the variable names that failed, never their values.
    const names = parsed.error.issues.map((issue) => issue.path.map(String).join('.')).join(', ');
    throw new Error(`Invalid environment configuration: ${names}`);
  }
  return parsed.data;
}

export const env = loadEnv();
