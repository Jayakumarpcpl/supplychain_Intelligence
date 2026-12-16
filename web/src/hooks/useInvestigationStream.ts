import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiUrl, authHeaders, handleUnauthorized } from '../lib/api';
import { mergeDoneEvent, mergeStepEvent, toStreamEvent, type InvestigationStreamEvent } from '../lib/investigation-stream';
import { queryKeys } from '../lib/queries';
import { readSseStream } from '../lib/sse';
import type { InvestigationView } from '../lib/types';

export type StreamState = 'connecting' | 'live' | 'closed' | 'error';

/**
 * Follows GET /api/disruptions/:id/investigation/stream with fetch() (EventSource cannot send the
 * Authorization header) and merges each event into the react-query cache, then refetches the full view.
 * Change `restartKey` to reconnect (e.g. after a re-run).
 */
export function useInvestigationStream(disruptionId: string, restartKey = 0): StreamState {
  const client = useQueryClient();
  const [state, setState] = useState<StreamState>('connecting');

  useEffect(() => {
    const controller = new AbortController();
    const key = queryKeys.investigation(disruptionId);
    const update = (fn: (view: InvestigationView) => InvestigationView) =>
      client.setQueryData<InvestigationView>(key, (view) => (view ? fn(view) : view));

    const apply = (event: InvestigationStreamEvent) => {
      if (event.type === 'snapshot') client.setQueryData(key, event.view);
      if (event.type === 'step') update((view) => mergeStepEvent(view, event));
      if (event.type === 'done') {
        update((view) => mergeDoneEvent(view, event.investigationStatus));
        void client.invalidateQueries();
        return;
      }
      void client.invalidateQueries({ queryKey: key });
    };

    async function run() {
      const res = await fetch(apiUrl(`/api/disruptions/${encodeURIComponent(disruptionId)}/investigation/stream`), {
        headers: { Accept: 'text/event-stream', ...authHeaders() },
        signal: controller.signal,
      });
      if (res.status === 401) handleUnauthorized();
      if (!res.ok || !res.body) throw new Error(`Stream failed (${res.status})`);
      setState('live');
      await readSseStream(res.body, (message) => {
        const event = toStreamEvent(message);
        if (event) apply(event);
      });
      setState('closed');
    }

    run().catch(() => {
      if (!controller.signal.aborted) setState('error');
    });
    return () => controller.abort();
  }, [client, disruptionId, restartKey]);

  return state;
}
