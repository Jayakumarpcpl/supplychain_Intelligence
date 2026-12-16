import { describe, expect, it } from 'vitest';
import { investigationView } from '../test/fixtures';
import { mergeDoneEvent, mergeStepEvent, toStreamEvent } from './investigation-stream';

describe('toStreamEvent', () => {
  it('maps snapshot, step and done events', () => {
    const view = investigationView(2);
    expect(toStreamEvent({ event: 'snapshot', data: JSON.stringify(view) })).toEqual({ type: 'snapshot', view });
    expect(toStreamEvent({ event: 'step', data: '{"agentName":"InventoryIntelligenceAgent","status":"COMPLETED","durationMs":700,"reused":true}' })).toEqual({
      type: 'step',
      agentName: 'InventoryIntelligenceAgent',
      status: 'COMPLETED',
      durationMs: 700,
      error: null,
      reused: true,
    });
    expect(toStreamEvent({ event: 'done', data: '{"investigationStatus":"PARTIAL"}' })).toEqual({ type: 'done', investigationStatus: 'PARTIAL' });
  });

  it('ignores malformed or unknown events', () => {
    expect(toStreamEvent({ event: 'step', data: 'not json' })).toBeNull();
    expect(toStreamEvent({ event: 'other', data: '{}' })).toBeNull();
    expect(toStreamEvent({ event: 'snapshot', data: '{"steps":"no"}' })).toBeNull();
  });
});

describe('mergeStepEvent / mergeDoneEvent', () => {
  it('updates only the matching step and marks the view running', () => {
    const merged = mergeStepEvent(investigationView(2), { type: 'step', agentName: 'InventoryIntelligenceAgent', status: 'COMPLETED', durationMs: 650 });
    expect(merged.steps[2]).toMatchObject({ status: 'COMPLETED', durationMs: 650 });
    expect(merged.steps[3]?.status).toBe('PENDING');
    expect(merged.isRunning).toBe(true);
  });

  it('applies the final status', () => {
    const done = mergeDoneEvent(investigationView(7), 'PARTIAL');
    expect(done).toMatchObject({ isRunning: false, investigationStatus: 'PARTIAL', isPartial: true });
  });
});
