import 'dotenv/config';
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  JWT_SECRET: z.string().min(16).default('dev-only-insecure-jwt-secret-change-me'),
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
});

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
