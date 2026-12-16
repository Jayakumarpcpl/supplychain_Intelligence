import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

describe('loadEnv', () => {
  it('applies defaults for a minimal environment', () => {
    const result = loadEnv({});
    expect(result.PORT).toBe(4000);
    expect(result.LLM_PROVIDER).toBe('none');
  });

  it('coerces PORT from a string', () => {
    expect(loadEnv({ PORT: '5050' }).PORT).toBe(5050);
  });

  it('rejects an invalid provider without echoing values', () => {
    expect(() => loadEnv({ LLM_PROVIDER: 'secret-provider' })).toThrow(
      'Invalid environment configuration: LLM_PROVIDER',
    );
  });

  it('refuses default, published or short JWT secrets in production', () => {
    const fail = 'Invalid environment configuration: JWT_SECRET';
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(fail);
    expect(() => loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'change-me-to-a-long-random-secret-value' })).toThrow(fail);
    expect(() => loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'too-short-but-16-chars' })).toThrow(fail);
    expect(loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40) }).NODE_ENV).toBe('production');
  });

  it('enables demo mode by default only outside production', () => {
    expect(loadEnv({}).DEMO_MODE).toBe(true);
    expect(loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40) }).DEMO_MODE).toBe(false);
    expect(loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), DEMO_MODE: 'true' }).DEMO_MODE).toBe(true);
  });
});
