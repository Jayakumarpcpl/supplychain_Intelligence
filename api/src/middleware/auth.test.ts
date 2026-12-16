import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { requireRole } from './auth';
import { errorHandler } from './error';
import { HttpError } from '../domain/errors';

function appWith(role: 'ADMIN' | 'FINANCE' | null) {
  const create = vi.fn().mockResolvedValue({});
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (role) req.user = { id: 'u1', email: 'u@x.y', name: 'U', role };
    next();
  });
  app.get('/admin', requireRole({ auditLog: { create } } as never, 'ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/echo', (req, res) => {
    res.json(req.body);
  });
  app.get('/boom', () => {
    throw new Error('database password=secret leaked');
  });
  app.get('/http', () => {
    throw new HttpError(418, 'teapot', [{ path: 'x' }]);
  });
  app.use(errorHandler);
  return { app, create };
}

describe('requireRole', () => {
  it('allows listed roles', async () => {
    expect((await request(appWith('ADMIN').app).get('/admin')).status).toBe(200);
  });

  it('rejects other roles with 403 and audits the denial', async () => {
    const { app, create } = appWith('FINANCE');
    expect((await request(app).get('/admin')).status).toBe(403);
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'PERMISSION_DENIED', userId: 'u1' }) });
  });

  it('requires authentication', async () => {
    expect((await request(appWith(null).app).get('/admin')).status).toBe(401);
  });
});

describe('errorHandler', () => {
  it('maps HttpError, malformed JSON and unexpected errors without leaking details', async () => {
    const { app } = appWith('ADMIN');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await request(app).get('/http')).body).toEqual({ error: 'teapot', details: [{ path: 'x' }] });
    const malformed = await request(app).post('/echo').set('Content-Type', 'application/json').send('{bad');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error).toBe('Malformed JSON body');
    const boom = await request(app).get('/boom');
    expect(boom.status).toBe(500);
    expect(boom.body).toEqual({ error: 'Internal server error' });
    spy.mockRestore();
  });
});
