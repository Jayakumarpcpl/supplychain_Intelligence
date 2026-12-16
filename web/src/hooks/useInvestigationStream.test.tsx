import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/token-store';
import { queryKeys } from '../lib/queries';
import type { InvestigationView } from '../lib/types';
import { investigationView } from '../test/fixtures';
import { jsonResponse, mockFetch, sseResponse } from '../test/utils';
import { useInvestigationStream } from './useInvestigationStream';

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useInvestigationStream', () => {
  it('sends the bearer token and merges snapshot, step and done events into the cache', async () => {
    tokenStore.set('jwt');
    const snapshot = investigationView(2);
    const stream = [
      `event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`,
      'event: step\ndata: {"type":"step","agentName":"InventoryIntelligenceAgent","status":"COMPLETED","durationMs":650}\n\n',
      'event: done\ndata: {"type":"done","investigationStatus":"COMPLETED"}\n\n',
    ].join('');
    const fetchMock = mockFetch({ '/api/disruptions/d1/investigation/stream': () => sseResponse(stream), '/api/disruptions/d1/investigation': investigationView(7) });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useInvestigationStream('d1'), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current).toBe('closed'));
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer jwt', Accept: 'text/event-stream' });
    const cached = client.getQueryData<InvestigationView>(queryKeys.investigation('d1'));
    expect(cached?.steps[2]).toMatchObject({ status: 'COMPLETED', durationMs: 650 });
    expect(cached).toMatchObject({ investigationStatus: 'COMPLETED', isRunning: false });
  });

  it('reports an error state when the stream cannot be opened', async () => {
    mockFetch({ '/api/disruptions/d1/investigation/stream': () => jsonResponse({ error: 'Disruption not found' }, 404) });
    const client = new QueryClient();
    const { result } = renderHook(() => useInvestigationStream('d1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current).toBe('error'));
  });
});
