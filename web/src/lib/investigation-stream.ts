import type { SseMessage } from './sse';
import type { InvestigationStatus, InvestigationView, StepStatus } from './types';

export interface StepEvent {
  type: 'step';
  agentName: string;
  status: StepStatus;
  durationMs?: number | null;
  error?: string | null;
  reused?: boolean;
}

export type InvestigationStreamEvent =
  | { type: 'snapshot'; view: InvestigationView }
  | StepEvent
  | { type: 'done'; investigationStatus: InvestigationStatus };

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Maps an SSE message from /investigation/stream to a typed event (unknown or malformed events return null). */
export function toStreamEvent(message: SseMessage): InvestigationStreamEvent | null {
  const data = parseJson(message.data);
  if (!isObject(data)) return null;
  if (message.event === 'snapshot' && Array.isArray(data.steps)) return { type: 'snapshot', view: data as unknown as InvestigationView };
  if (message.event === 'step' && typeof data.agentName === 'string' && typeof data.status === 'string') {
    return {
      type: 'step',
      agentName: data.agentName,
      status: data.status as StepStatus,
      durationMs: typeof data.durationMs === 'number' ? data.durationMs : null,
      error: typeof data.error === 'string' ? data.error : null,
      reused: data.reused === true,
    };
  }
  if (message.event === 'done' && typeof data.investigationStatus === 'string') {
    return { type: 'done', investigationStatus: data.investigationStatus as InvestigationStatus };
  }
  return null;
}

/** Applies a live step event to the cached investigation view (before the full refetch arrives). */
export function mergeStepEvent(view: InvestigationView, event: StepEvent): InvestigationView {
  return {
    ...view,
    isRunning: true,
    investigationStatus: 'RUNNING',
    steps: view.steps.map((s) =>
      s.agentName === event.agentName
        ? { ...s, status: event.status, durationMs: event.durationMs ?? s.durationMs, error: event.error ?? s.error }
        : s,
    ),
  };
}

/** Applies the final "done" event. */
export function mergeDoneEvent(view: InvestigationView, status: InvestigationStatus): InvestigationView {
  return { ...view, isRunning: false, investigationStatus: status, isPartial: status === 'PARTIAL' };
}
