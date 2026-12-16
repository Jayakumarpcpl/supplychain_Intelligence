import { addDays, round2, toIsoDate, type CalcResult } from './types';

export function availableStock(current: number, reserved: number): CalcResult<number> {
  return {
    value: Math.max(0, current - reserved),
    formula: 'max(0, currentQty − reservedQty)',
    inputs: { currentQty: current, reservedQty: reserved },
  };
}

/** Returns null when there is no consumption (stock never runs out). */
export function daysOfCover(available: number, avgDailyConsumption: number): CalcResult<number | null> {
  return {
    value: avgDailyConsumption > 0 ? round2(available / avgDailyConsumption) : null,
    formula: 'availableQty ÷ avgDailyConsumption (no consumption = no stockout)',
    inputs: { availableQty: available, avgDailyConsumption },
  };
}

/** Stock is exhausted during the day after the last whole day of cover. */
export function stockoutDate(today: Date, cover: number | null): CalcResult<string | null> {
  return {
    value: cover === null ? null : toIsoDate(addDays(today, Math.floor(cover))),
    formula: 'today + floor(daysOfCover) days',
    inputs: { today: toIsoDate(today), daysOfCover: cover },
  };
}

export function shortfall(requiredQty: number, availableQty: number, incomingOnTimeQty: number): CalcResult<number> {
  return {
    value: Math.max(0, Math.round(requiredQty - availableQty - incomingOnTimeQty)),
    formula: 'max(0, requiredQty − availableQty − incomingOnTimeQty)',
    inputs: { requiredQty, availableQty, incomingOnTimeQty },
  };
}

export function coverageGapDays(cover: number | null, delayDays: number): CalcResult<number> {
  return {
    value: cover === null ? 0 : round2(Math.max(0, delayDays - cover)),
    formula: 'max(0, delayDays − daysOfCover)',
    inputs: { delayDays, daysOfCover: cover },
  };
}
