/** Transparent calculation result: the UI shows `formula` and `inputs` next to `value`. */
export interface CalcResult<T> {
  value: T;
  formula: string;
  inputs: Record<string, number | string | null>;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;

const DAY_MS = 86_400_000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whole and fractional days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / DAY_MS;
}
