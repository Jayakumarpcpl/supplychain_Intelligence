import { describe, expect, it } from 'vitest';
import { investigationView, warehouse } from '../test/fixtures';
import { completedSteps, facilityOptionsFromInvestigations, matchesQuery, recordLink, stepOutput, summarizeInput, uniqueOptions } from './investigation';
import type { InvestigationView } from './types';

function withInventoryOutput(): InvestigationView {
  const view = investigationView(7);
  const steps = view.steps.map((s) =>
    s.agentName === 'InventoryIntelligenceAgent'
      ? { ...s, output: { summary: 's', findings: [], supportingRecords: [], confidence: 0.9, uncertaintyNotes: [], data: { warehouses: [warehouse, { ...warehouse, warehouseId: 'w2', facilityId: null, facilityCode: null }] } } }
      : s,
  );
  return { ...view, steps };
}

describe('investigation helpers', () => {
  it('returns typed output only for completed steps', () => {
    const view = withInventoryOutput();
    expect(stepOutput(view, 'InventoryIntelligenceAgent')?.data.warehouses).toHaveLength(2);
    expect(stepOutput(view, 'RiskFinancialAgent')).toBeNull();
    expect(stepOutput(undefined, 'RiskFinancialAgent')).toBeNull();
  });

  it('collects facility filter options from inventory outputs', () => {
    expect(facilityOptionsFromInvestigations([withInventoryOutput(), undefined])).toEqual([{ value: 'f1', label: 'PLANT-PUNE' }]);
  });

  it('summarizes agent input without ids and separates the raw message', () => {
    const summary = summarizeInput({ rawMessage: 'Hello', source: 'SIMULATED_SUPPLIER_EMAIL', materialId: 'cmxqa4a6j000ngofs5avixy4y', exposureDays: 7, affectedPurchaseOrderIds: ['x'], facilityGaps: [1, 2] });
    expect(summary.rawMessage).toBe('Hello');
    expect(summary.entries).toEqual([
      { label: 'source', value: 'SIMULATED_SUPPLIER_EMAIL' },
      { label: 'exposure days', value: '7' },
      { label: 'facility gaps', value: '2 item(s)' },
    ]);
    expect(summarizeInput(null)).toEqual({ entries: [], rawMessage: null });
  });

  it('links supporting records to their pages', () => {
    expect(recordLink({ type: 'Supplier', id: 's1', label: 'Voltix' })).toBe('/suppliers/s1');
    expect(recordLink({ type: 'PurchaseOrder', id: 'p', label: 'PO-1007' })).toBe('/purchase-orders?q=PO-1007');
    expect(recordLink({ type: 'Warehouse', id: 'w', label: 'WH-PUNE' })).toBe('/inventory?q=WH-PUNE');
    expect(recordLink({ type: 'ProductionOrder', id: 'x', label: 'PRD-2001' })).toBe('/production?q=PRD-2001');
    expect(recordLink({ type: 'Shipment', id: 'x', label: 'SHP-1' })).toBeNull();
  });

  it('builds unique sorted options and searches rows', () => {
    expect(uniqueOptions(['b', 'a', 'b'], (v) => ({ value: v, label: v.toUpperCase() }))).toEqual([
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ]);
    expect(matchesQuery({ n: 'PO-1007' }, 'po-10', (r) => [r.n])).toBe(true);
    expect(matchesQuery({ n: 'PO-1007' }, 'x', (r) => [r.n, null])).toBe(false);
    expect(matchesQuery({ n: 'PO-1007' }, '  ', (r) => [r.n])).toBe(true);
  });

  it('counts completed steps', () => {
    expect(completedSteps(investigationView(3))).toBe(3);
    expect(completedSteps(undefined)).toBe(0);
  });
});
