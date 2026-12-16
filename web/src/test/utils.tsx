import { QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { AppProviders } from '../AppProviders';
import { tokenStore } from '../auth/token-store';
import { PERMISSIONS, roleHasPermission, type Permission, type Role } from '../lib/permissions';

export type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function requestUrl(input: RequestInfo | URL): URL {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return new URL(href, 'http://localhost');
}

/**
 * Stubs global fetch. Keys are "METHOD /path" or "/path" (any method); values are JSON bodies or handlers.
 * Unmocked requests return 404 so missing mocks surface as error states.
 */
export function mockFetch(routes: Record<string, unknown>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const handler = routes[`${init?.method ?? 'GET'} ${url.pathname}`] ?? routes[url.pathname];
    if (handler === undefined) return jsonResponse({ error: `Not mocked: ${url.pathname}` }, 404);
    return typeof handler === 'function' ? (handler as Handler)(url, init) : jsonResponse(handler);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function permissionsFor(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => roleHasPermission(role, p));
}

export function meResponse(role: Role) {
  return { user: { id: `u-${role}`, email: `${role.toLowerCase()}@meridian.demo`, name: `${role} User`, role }, permissions: permissionsFor(role) };
}

interface Options {
  route?: string;
  path?: string;
  /** Logs in as this role: stores a token; /api/auth/me must be mocked (see meResponse). */
  role?: Role;
}

export function renderWithProviders(ui: ReactNode, { route = '/', path = '/', role }: Options = {}): RenderResult & { client: QueryClient } {
  if (role) tokenStore.set('test-token');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const result = render(
    <MemoryRouter initialEntries={[route]}>
      <AppProviders client={client}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={<p>Navigated away</p>} />
        </Routes>
      </AppProviders>
    </MemoryRouter>,
  );
  return { ...result, client };
}

/** A fetch Response whose body streams the given SSE text. */
export function sseResponse(text: string): Response {
  return new Response(text, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}
