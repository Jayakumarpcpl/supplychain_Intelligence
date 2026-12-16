import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, round2, toIsoDate } from './types';
import { availableStock, coverageGapDays, daysOfCover, shortfall, stockoutDate } from './stock';

const today = new Date('2026-12-16T00:00:00.000Z');

describe('date helpers', () => {
  it('adds days, formats and measures intervals', () => {
    expect(toIsoDate(addDays(today, 5))).toBe('2026-12-21');
    expect(daysBetween(today, new Date('2026-12-22T00:00:00.000Z'))).toBe(6);
    expect(round2(16 / 3)).toBe(5.33);
  });
});

describe('availableStock', () => {
  it('computes seeded warehouse availability', () => {
    expect(availableStock(2400, 800).value).toBe(1600); // WH-PUNE
    expect(availableStock(3100, 2500).value).toBe(600); // WH-CHENNAI
    expect(availableStock(4000, 500).value).toBe(3500); // WH-MUMBAI
  });

  it('never returns negative stock and exposes its formula', () => {
    const result = availableStock(100, 300);
    expect(result.value).toBe(0);
    expect(result.formula).toContain('currentQty');
    expect(result.inputs).toEqual({ currentQty: 100, reservedQty: 300 });
  });
});

describe('daysOfCover', () => {
  it('matches the Pune and Chennai seed numbers', () => {
    expect(daysOfCover(1600, 300).value).toBe(5.33);
    expect(daysOfCover(600, 150).value).toBe(4);
  });

  it('returns null when there is no consumption', () => {
    expect(daysOfCover(3500, 0).value).toBeNull();
  });
});

describe('stockoutDate', () => {
  it('adds whole days of cover to today', () => {
    expect(stockoutDate(today, 5.33).value).toBe('2026-12-21');
    expect(stockoutDate(today, 4).value).toBe('2026-12-20');
  });

  it('returns null when stock never runs out', () => {
    expect(stockoutDate(today, null).value).toBeNull();
  });
});

describe('shortfall', () => {
  it('computes the Pune shortfall over a 12 day delay', () => {
    expect(shortfall(300 * 12, 1600, 0).value).toBe(2000);
  });

  it('counts on-time incoming supply and floors at zero', () => {
    expect(shortfall(150 * 12, 600, 1200).value).toBe(0);
    expect(shortfall(100, 500, 0).value).toBe(0);
  });
});

describe('coverageGapDays', () => {
  it('computes the gap between delay and cover', () => {
    expect(coverageGapDays(5.33, 12).value).toBe(6.67);
    expect(coverageGapDays(4, 12).value).toBe(8);
  });

  it('is zero when cover exceeds delay or is unlimited', () => {
    expect(coverageGapDays(14, 12).value).toBe(0);
    expect(coverageGapDays(null, 12).value).toBe(0);
  });

  it('handles the transport scenario: Chennai 4 days cover vs 4 day delay', () => {
    expect(coverageGapDays(daysOfCover(600, 150).value, 4).value).toBe(0);
  });
});
