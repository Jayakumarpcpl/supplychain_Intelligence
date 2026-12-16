import { describe, expect, it } from 'vitest';
import { agentLabel, formatCurrency, formatDate, formatDateTime, formatDuration, formatNumber, formatPercent, humanize } from './format';

describe('format helpers', () => {
  it('formats currency and numbers, with a dash for missing values', () => {
    expect(formatCurrency(1816950)).toBe('$1,816,950');
    expect(formatCurrency(null)).toBe('—');
    expect(formatNumber(6.667, 1)).toBe('6.7');
    expect(formatNumber(undefined)).toBe('—');
  });

  it('formats rates, durations and dates', () => {
    expect(formatPercent(0.94)).toBe('94%');
    expect(formatPercent(null)).toBe('—');
    expect(formatDuration(700)).toBe('700 ms');
    expect(formatDuration(1500)).toBe('1.5 s');
    expect(formatDuration(null)).toBe('—');
    expect(formatDate('2026-12-22')).toBe('22 Dec 2026');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not a date')).toBe('not a date');
    expect(formatDateTime('2026-12-16T15:00:00.000Z')).toMatch(/16 Dec/);
    expect(formatDateTime(null)).toBe('—');
  });

  it('humanizes enums and agent names', () => {
    expect(humanize('PENDING_APPROVAL')).toBe('Pending approval');
    expect(agentLabel('SupplierMonitoringAgent')).toBe('Supplier Monitoring Agent');
  });
});
