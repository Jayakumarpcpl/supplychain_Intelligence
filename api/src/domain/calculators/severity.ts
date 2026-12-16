import type { CalcResult } from './types';

export type SeverityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export const SEVERITY_THRESHOLDS = { gapDays: 3, criticalGapDays: 10, highValueAtRisk: 1_000_000 } as const;

/**
 * Severity rule (deterministic):
 * - CRITICAL: coverage gap ≥ 10 days, or gap ≥ 3 days AND a HIGH priority customer order is at risk.
 * - HIGH:     coverage gap ≥ 3 days, or a HIGH priority order is at risk, or value at risk ≥ 1,000,000.
 * - MEDIUM:   any coverage gap (> 0 days) or any customer value at risk.
 * - LOW:      otherwise.
 */
export function severityScore(
  gapDays: number,
  customerValueAtRisk: number,
  highPriorityAtRisk: boolean,
): CalcResult<SeverityLevel> {
  const { gapDays: gapLimit, criticalGapDays, highValueAtRisk } = SEVERITY_THRESHOLDS;
  let value: SeverityLevel = 'LOW';
  if (gapDays >= criticalGapDays || (gapDays >= gapLimit && highPriorityAtRisk)) value = 'CRITICAL';
  else if (gapDays >= gapLimit || highPriorityAtRisk || customerValueAtRisk >= highValueAtRisk) value = 'HIGH';
  else if (gapDays > 0 || customerValueAtRisk > 0) value = 'MEDIUM';
  return {
    value,
    formula:
      'CRITICAL if gap ≥ 10d or (gap ≥ 3d and HIGH-priority order at risk); HIGH if gap ≥ 3d, HIGH-priority at risk or value ≥ 1M; MEDIUM if gap > 0 or value > 0; else LOW',
    inputs: { coverageGapDays: gapDays, customerValueAtRisk, highPriorityAtRisk: String(highPriorityAtRisk) },
  };
}
