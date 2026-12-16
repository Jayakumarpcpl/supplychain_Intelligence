import { describe, expect, it } from 'vitest';
import { severityScore } from './severity';

describe('severityScore', () => {
  it('is CRITICAL for the seeded scenario (6.67 day gap, HIGH priority order at risk)', () => {
    expect(severityScore(6.67, 1250000, true).value).toBe('CRITICAL');
  });

  it('is CRITICAL for a very long gap alone', () => {
    expect(severityScore(10, 0, false).value).toBe('CRITICAL');
  });

  it('is HIGH for a gap of at least 3 days, a high-priority order, or large value at risk', () => {
    expect(severityScore(3, 0, false).value).toBe('HIGH');
    expect(severityScore(1, 0, true).value).toBe('HIGH');
    expect(severityScore(0, 1_000_000, false).value).toBe('HIGH');
  });

  it('is MEDIUM for small gaps or small exposure and LOW otherwise', () => {
    expect(severityScore(0.5, 0, false).value).toBe('MEDIUM');
    expect(severityScore(0, 10, false).value).toBe('MEDIUM');
    expect(severityScore(0, 0, false).value).toBe('LOW');
  });
});
