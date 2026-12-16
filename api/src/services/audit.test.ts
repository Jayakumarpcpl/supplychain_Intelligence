import { describe, expect, it, vi } from 'vitest';
import { redactDetails, writeAudit } from './audit';

describe('redactDetails', () => {
  it('redacts secret keys at any depth', () => {
    expect(redactDetails({ email: 'a@b.c', password: 'x', nested: { apiKey: 'k', ok: 1 }, list: [{ token: 't' }] })).toEqual({
      email: 'a@b.c',
      password: '[REDACTED]',
      nested: { apiKey: '[REDACTED]', ok: 1 },
      list: [{ token: '[REDACTED]' }],
    });
  });
});

describe('writeAudit', () => {
  it('persists a redacted audit entry', async () => {
    const create = vi.fn().mockResolvedValue({});
    await writeAudit({ auditLog: { create } } as never, {
      action: 'LOGIN',
      entityType: 'User',
      entityId: 'u1',
      details: { password: 'p' },
    });
    expect(create).toHaveBeenCalledWith({
      data: { action: 'LOGIN', entityType: 'User', entityId: 'u1', userId: null, details: { password: '[REDACTED]' }, ipAddress: null },
    });
  });
});
