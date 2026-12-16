import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger, redactSecrets } from './logger';

describe('redactSecrets', () => {
  it('masks keys, bearer tokens and secret assignments', () => {
    expect(redactSecrets('key sk-abcdefghijklmnop used')).toBe('key [REDACTED] used');
    expect(redactSecrets('Authorization: Bearer abc.def.ghi')).toBe('Authorization: Bearer [REDACTED]');
    expect(redactSecrets('{"apiKey":"xyz123"}')).toBe('{"apiKey":"[REDACTED]"}');
    expect(redactSecrets('password=hunter2')).toBe('password=[REDACTED]');
  });

  it('masks explicitly known secrets', () => {
    expect(redactSecrets('failed with my-azure-key-value', ['my-azure-key-value'])).toBe('failed with [REDACTED]');
  });
});

describe('createLogger', () => {
  afterEach(() => vi.restoreAllMocks());

  it('writes redacted lines and can be silenced', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    createLogger(['top-secret']).warn('call failed', { detail: 'top-secret' });
    expect(spy).toHaveBeenCalledWith('[warn] call failed {"detail":"[REDACTED]"}');
    createLogger([], true).warn('hidden');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
