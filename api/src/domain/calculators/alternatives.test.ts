import { describe, expect, it } from 'vitest';
import { rankAlternatives, type AlternativeInput } from './alternatives';

const today = new Date('2026-12-16T00:00:00.000Z');
const needBy = new Date('2026-12-21T00:00:00.000Z');

const base = { compatible: true, certification: 'IATF 16949' };
const alternatives: AlternativeInput[] = [
  { ...base, supplierId: 'c', supplierName: 'QuickChip Trading', approvalStatus: 'PENDING', unitPrice: 39, leadTimeDays: 2, availableQty: 8000 },
  { ...base, supplierId: 'b', supplierName: 'Sakura Micro', approvalStatus: 'APPROVED', unitPrice: 44, leadTimeDays: 9, availableQty: 6000 },
  { ...base, supplierId: 'a', supplierName: 'Nordic Components', approvalStatus: 'APPROVED', unitPrice: 47, leadTimeDays: 3, availableQty: 4000 },
];

describe('rankAlternatives', () => {
  it('ranks the feasible approved supplier first and excludes the unapproved one', () => {
    const { value } = rankAlternatives(alternatives, needBy, 2000, today);
    expect(value.map((a) => [a.supplierName, a.rank])).toEqual([
      ['Nordic Components', 1],
      ['Sakura Micro', 2],
      ['QuickChip Trading', null],
    ]);
    const quickChip = value.find((a) => a.supplierName === 'QuickChip Trading');
    expect(quickChip?.eligible).toBe(false);
    expect(quickChip?.ineligibleReason).toBe('Supplier approval status is PENDING');
  });

  it('explains infeasibility and computes total cost', () => {
    const { value } = rankAlternatives(alternatives, needBy, 2000, today);
    const sakura = value.find((a) => a.supplierName === 'Sakura Micro');
    expect(sakura?.feasible).toBe(false);
    expect(sakura?.feasibilityNotes[0]).toContain('after need-by date 2026-12-21');
    expect(value[0]?.totalCost).toBe(94000);
    expect(value[0]?.arrivalDate).toBe('2026-12-19');
  });

  it('flags insufficient capacity and incompatible materials', () => {
    const { value } = rankAlternatives(
      [
        { ...base, supplierId: 'x', supplierName: 'Small', approvalStatus: 'APPROVED', unitPrice: 40, leadTimeDays: 1, availableQty: 100 },
        { ...base, compatible: false, supplierId: 'y', supplierName: 'Other', approvalStatus: 'APPROVED', unitPrice: 40, leadTimeDays: 1, availableQty: 5000 },
      ],
      needBy,
      2000,
      today,
    );
    expect(value[0]?.feasibilityNotes).toEqual(['Only 100 of 2000 units available']);
    expect(value[0]?.procurableQty).toBe(100);
    expect(value[1]?.ineligibleReason).toBe('Material not certified as compatible');
  });

  it('breaks cost ties by lead time', () => {
    const { value } = rankAlternatives(
      [
        { ...base, supplierId: 's', supplierName: 'Slow', approvalStatus: 'APPROVED', unitPrice: 40, leadTimeDays: 4, availableQty: 5000 },
        { ...base, supplierId: 'f', supplierName: 'Fast', approvalStatus: 'APPROVED', unitPrice: 40, leadTimeDays: 1, availableQty: 5000 },
      ],
      needBy,
      2000,
      today,
    );
    expect(value[0]?.supplierName).toBe('Fast');
  });
});
