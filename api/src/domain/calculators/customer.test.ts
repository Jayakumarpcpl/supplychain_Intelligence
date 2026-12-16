import { describe, expect, it } from 'vitest';
import { customerExposure, type CustomerOrderInput } from './customer';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const orders: CustomerOrderInput[] = [
  { orderNo: 'CO-5001', customerName: 'Apex', priority: 'HIGH', orderValue: 1250000, commitmentDate: d('2026-12-24'), plannedCompletionDate: d('2026-12-20') },
  { orderNo: 'CO-5002', customerName: 'Zenith', priority: 'MEDIUM', orderValue: 860000, commitmentDate: d('2027-01-15'), plannedCompletionDate: d('2026-12-28') },
];

describe('customerExposure', () => {
  it('flags orders whose commitment would be missed', () => {
    const { value } = customerExposure(orders, 6.67);
    expect(value.ordersAtRisk.map((o) => o.orderNo)).toEqual(['CO-5001']);
    expect(value.totalValueAtRisk).toBe(1250000);
    expect(value.highPriorityAtRisk).toBe(true);
    expect(value.ordersAtRisk[0]?.projectedCompletionDate).toBe('2026-12-26');
  });

  it('returns no exposure without a delay', () => {
    const { value } = customerExposure(orders, 0);
    expect(value.ordersAtRisk).toHaveLength(0);
    expect(value.totalValueAtRisk).toBe(0);
    expect(value.highPriorityAtRisk).toBe(false);
  });

  it('flags every order for a very long delay', () => {
    expect(customerExposure(orders, 30).value.totalValueAtRisk).toBe(2110000);
  });
});
