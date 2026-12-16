import { describe, expect, it, vi } from 'vitest';
import { tokenStore } from '../auth/token-store';
import { jsonResponse, mockFetch } from '../test/utils';
import { api, ApiError, apiRequest, buildQueryString, errorMessage, setUnauthorizedHandler, toApiError } from './api';

describe('buildQueryString', () => {
  it('drops empty values so strict list endpoints never receive blank params', () => {
    expect(buildQueryString({ severity: 'HIGH', supplierId: '', from: undefined, limit: 5, x: null })).toBe('?severity=HIGH&limit=5');
    expect(buildQueryString({})).toBe('');
    expect(buildQueryString()).toBe('');
  });
});

describe('apiRequest', () => {
  it('sends the bearer token and JSON body', async () => {
    tokenStore.set('abc');
    const fetchMock = mockFetch({ 'POST /api/simulate/supplier-update': { ok: true } });
    await api.simulateSupplier('a long enough message');
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer abc', 'Content-Type': 'application/json' });
    expect(init?.body).toBe(JSON.stringify({ rawMessage: 'a long enough message' }));
  });

  it('passes disruption filters as query params', async () => {
    const fetchMock = mockFetch({ '/api/disruptions': { label: 'x', items: [] } });
    await api.disruptions({ severity: 'LOW', status: 'all' });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/disruptions?severity=LOW&status=all');
  });

  it('throws an ApiError with the server message and issues', async () => {
    mockFetch({ '/api/x': () => jsonResponse({ error: 'Invalid request', details: [{ path: 'comment', message: 'Too short' }] }, 400) });
    const error = await apiRequest('/api/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(errorMessage(error)).toBe('Invalid request (comment: Too short)');
  });

  it('clears the token and calls the unauthorized handler on 401', async () => {
    tokenStore.set('expired');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({ '/api/dashboard/summary': () => jsonResponse({ error: 'Invalid or expired token' }, 401) });
    await expect(api.dashboard()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(tokenStore.get()).toBeNull();
    setUnauthorizedHandler(null);
  });

  it('does not log out on a failed login (401 is a wrong password there)', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({ 'POST /api/auth/login': () => jsonResponse({ error: 'Invalid email or password' }, 401) });
    await expect(api.login('a@b.c', 'x')).rejects.toThrow('Invalid email or password');
    expect(onUnauthorized).not.toHaveBeenCalled();
    setUnauthorizedHandler(null);
  });
});

describe('toApiError / errorMessage', () => {
  it('falls back to a generic message for non-JSON bodies', async () => {
    const error = await toApiError(new Response('boom', { status: 502 }));
    expect(error.message).toBe('Request failed (502)');
  });

  it('formats unknown errors', () => {
    expect(errorMessage(new Error('x'))).toBe('x');
    expect(errorMessage('weird')).toBe('Unexpected error');
  });
});
