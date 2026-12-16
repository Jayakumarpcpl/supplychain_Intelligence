import { round2, type CalcResult } from './types';

export function additionalProcurementCost(
  qty: number,
  altUnitPrice: number,
  originalUnitPrice: number,
  freightPerUnit: number,
): CalcResult<number> {
  return {
    value: round2(qty * (altUnitPrice - originalUnitPrice) + qty * freightPerUnit),
    formula: 'qty × (altUnitPrice − originalUnitPrice) + qty × freightPerUnit',
    inputs: { qty, altUnitPrice, originalUnitPrice, freightPerUnit },
  };
}

export function expeditedShippingCost(qty: number, expeditedRate: number, standardRate: number): CalcResult<number> {
  return {
    value: round2(qty * (expeditedRate - standardRate)),
    formula: 'qty × (expeditedRate − standardRate)',
    inputs: { qty, expeditedRate, standardRate },
  };
}

export function downtimeExposure(lineDaysLost: number, costPerLineDay: number): CalcResult<number> {
  return {
    value: round2(lineDaysLost * costPerLineDay),
    formula: 'lineDaysLost × costPerLineDay',
    inputs: { lineDaysLost, costPerLineDay },
  };
}

export function transferCost(qty: number, freightPerUnit: number): CalcResult<number> {
  return {
    value: round2(qty * freightPerUnit),
    formula: 'qty × standardFreightPerUnit',
    inputs: { qty, freightPerUnit },
  };
}
