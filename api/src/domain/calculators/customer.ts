import { addDays, round2, toIsoDate, type CalcResult } from './types';

export interface CustomerOrderInput {
  orderNo: string;
  customerName: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  orderValue: number;
  commitmentDate: Date;
  /** Planned completion of the production order that fulfils this customer order. */
  plannedCompletionDate: Date;
}

export interface CustomerOrderAtRisk {
  orderNo: string;
  customerName: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  orderValue: number;
  commitmentDate: string;
  projectedCompletionDate: string;
}

export interface CustomerExposureValue {
  ordersAtRisk: CustomerOrderAtRisk[];
  totalValueAtRisk: number;
  highPriorityAtRisk: boolean;
}

/** An order is at risk when plannedCompletionDate + delayDays falls after its commitmentDate. */
export function customerExposure(orders: CustomerOrderInput[], delayDays: number): CalcResult<CustomerExposureValue> {
  const ordersAtRisk = orders
    .map((o) => ({ o, projected: addDays(o.plannedCompletionDate, delayDays) }))
    .filter(({ o, projected }) => delayDays > 0 && projected > o.commitmentDate)
    .map(({ o, projected }) => ({
      orderNo: o.orderNo,
      customerName: o.customerName,
      priority: o.priority,
      orderValue: o.orderValue,
      commitmentDate: toIsoDate(o.commitmentDate),
      projectedCompletionDate: toIsoDate(projected),
    }));
  return {
    value: {
      ordersAtRisk,
      totalValueAtRisk: round2(ordersAtRisk.reduce((sum, o) => sum + o.orderValue, 0)),
      highPriorityAtRisk: ordersAtRisk.some((o) => o.priority === 'HIGH'),
    },
    formula: 'Σ orderValue where plannedCompletionDate + delayDays > commitmentDate',
    inputs: { delayDays, ordersEvaluated: orders.length },
  };
}
