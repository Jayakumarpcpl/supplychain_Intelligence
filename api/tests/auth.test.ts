import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { auth, db, fallbackLlm, request, resetDb, silentLogger, testApp } from './helpers';
import { signToken } from '../src/services/auth';

describe('auth and RBAC', () => {
  const app = testApp();

  beforeAll(resetDb);

  it('logs in the seeded procurement user and audits it', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'procurement@meridian.demo', password: 'Demo@1234' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: 'procurement@meridian.demo', role: 'PROCUREMENT' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.permissions).toContain('approvals:decide');
    expect(await db.auditLog.count({ where: { action: 'LOGIN', entityId: res.body.user.id } })).toBe(1);
  });

  it('rejects a wrong password with 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'procurement@meridian.demo', password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('validates the login body with 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'email' })]));
  });

  it('returns 401 without a token or with a forged one', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/suppliers')).status).toBe(401);
    const forged = signToken({ id: 'x', email: 'admin@meridian.demo', name: 'x', role: 'ADMIN' }, 'some-other-secret-value');
    expect((await request(app).get('/api/suppliers').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
  });

  it('returns the current user from /me', async () => {
    const res = await request(app).get('/api/auth/me').set(await auth('finance'));
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('FINANCE');
  });

  it('returns 403 for the wrong role and audits the denial', async () => {
    const res = await request(app).get('/api/audit-logs').set(await auth('procurement'));
    expect(res.status).toBe(403);
    expect(await db.auditLog.count({ where: { action: 'PERMISSION_DENIED' } })).toBeGreaterThan(0);
  });

  it('returns 200 for the right role', async () => {
    const res = await request(app).get('/api/audit-logs').set(await auth('admin'));
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
  });

  it('rate-limits repeated login attempts', async () => {
    const limited = createApp({ db, llm: fallbackLlm, logger: silentLogger, loginRateLimit: 2 });
    const attempt = () => request(limited).post('/api/auth/login').send({ email: 'x@meridian.demo', password: 'x' });
    await attempt();
    await attempt();
    expect((await attempt()).status).toBe(429);
  });
});
