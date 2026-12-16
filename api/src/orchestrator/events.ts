import { EventEmitter } from 'node:events';

export type StepStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';

export type InvestigationEvent =
  | { type: 'step'; disruptionId: string; agentName: string; status: StepStatus; durationMs?: number | null; error?: string | null; reused?: boolean }
  | { type: 'done'; disruptionId: string; investigationStatus: string };

/** In-process pub/sub used by the SSE endpoint to stream live agent progress. */
export class InvestigationEvents {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  emit(event: InvestigationEvent): void {
    this.emitter.emit(event.disruptionId, event);
  }

  subscribe(disruptionId: string, listener: (event: InvestigationEvent) => void): () => void {
    this.emitter.on(disruptionId, listener);
    return () => this.emitter.off(disruptionId, listener);
  }
}
