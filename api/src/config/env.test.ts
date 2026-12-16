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
});
