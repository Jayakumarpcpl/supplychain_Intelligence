import { describe, expect, it } from 'vitest';
import { additionalProcurementCost, downtimeExposure, expeditedShippingCost, transferCost } from './cost';

describe('additionalProcurementCost', () => {
  it('computes the Nordic premium for 2,000 units', () => {
    const result = additionalProcurementCost(2000, 47, 42, 1.2);
    expect(result.value).toBe(12400);
    expect(result.formula).toBe('qty × (altUnitPrice − originalUnitPrice) + qty × freightPerUnit');
  });

  it('can be negative when the alternative is cheaper', () => {
    expect(additionalProcurementCost(100, 40, 42, 0).value).toBe(-200);
  });
});

describe('expeditedShippingCost', () => {
  it('charges only the premium over standard freight', () => {
    expect(expeditedShippingCost(2000, 4, 1.2).value).toBe(5600);
  });
});

describe('downtimeExposure', () => {
  it('multiplies line-days lost by the daily line cost', () => {
    expect(downtimeExposure(6.67, 85000).value).toBe(566950);
    expect(downtimeExposure(0, 85000).value).toBe(0);
  });
});

describe('transferCost', () => {
  it('uses standard freight per unit', () => {
    expect(transferCost(2000, 1.2).value).toBe(2400);
  });
});
