import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { investigationView, warehouse } from '../../test/fixtures';
import { renderWithProviders } from '../../test/utils';
import type { AlternativeSupplier, InvestigationStep } from '../../lib/types';
import { AgentStepContent, stepTone } from './AgentStepContent';
import { isWarehouseAtRisk } from './DetailTables';
import { StepDetails } from './StepDetails';
import { groupRecords, SupportingRecordsDrawer } from './SupportingRecordsDrawer';

const base = investigationView(7).steps;

function completed(index: number, data: unknown, extra: Partial<InvestigationStep> = {}): InvestigationStep {
  const s = base[index];
  if (!s) throw new Error('missing step');
  return {
    ...s,
    input: { exposureDays: 12, materialId: 'cmxqa4a6j000ngofs5avixy4y' },
    output: {
      summary: 'Shortfall of 2000 units over 12 days at WH-PUNE.',
      findings: [{ message: 'WH-PUNE: shortfall 2000', severity: 'HIGH' }],
      supportingRecords: [{ type: 'Warehouse', id: 'w1', label: 'WH-PUNE' }],
      confidence: 0.9,
      uncertaintyNotes: ['Average daily consumption is a planning average.'],
      data,
    },
    ...extra,
  };
}

const alternative = (overrides: Partial<AlternativeSupplier>): AlternativeSupplier => ({
  supplierId: 's2',
  supplierName: 'Nordic Components',
  country: 'Sweden',
  approvalStatus: 'APPROVED',
  certification: 'IATF 16949',
  compatible: true,
  unitPrice: 47,
  leadTimeDays: 3,
  availableQty: 2500,
  onTimeRate: 0.96,
  eligible: true,
  ineligibleReason: null,
  feasible: true,
  feasibilityNotes: [],
  arrivalDate: '2026-12-19',
  procurableQty: 2000,
  totalCost: 94000,
  rank: 1,
  ...overrides,
});

describe('investigation helpers', () => {
  it('maps step status to timeline tone', () => {
    expect(stepTone('RUNNING')).toBe('running');
    expect(stepTone('COMPLETED')).toBe('success');
    expect(stepTone('FAILED')).toBe('error');
    expect(stepTone('SKIPPED')).toBe('warning');
    expect(stepTone('PENDING')).toBe('pending');
  });

  it('flags warehouses with cover below the delay or a shortfall', () => {
    expect(isWarehouseAtRisk(warehouse)).toBe(true);
    expect(isWarehouseAtRisk({ ...warehouse, belowDelay: false, shortfallQty: 0 })).toBe(false);
  });

  it('groups supporting records by type', () => {
    const groups = groupRecords([
      { type: 'PurchaseOrder', id: '1', label: 'PO-1' },
      { type: 'Warehouse', id: '2', label: 'WH' },
      { type: 'PurchaseOrder', id: '3', label: 'PO-2' },
    ]);
    expect(groups.map(([t, l]) => [t, l.length])).toEqual([
      ['PurchaseOrder', 2],
      ['Warehouse', 1],
    ]);
  });
});

describe('AgentStepContent', () => {
  it('shows summary, findings, uncertainty and opens records / details', () => {
    const onToggle = vi.fn();
    const onShowRecords = vi.fn();
    const step = completed(2, { exposureDays: 12, warehouses: [warehouse], totalShortfallQty: 2000, maxCoverageGapDays: 6.67, needByDate: '2026-12-21', surplusWarehouseCodes: [], transferCandidates: [], transferableQty: 0, formulas: {} });
    const { rerender } = renderWithProviders(<AgentStepContent step={step} expanded={false} onToggle={onToggle} onShowRecords={onShowRecords} planId={null} />);
    expect(screen.getByText('Shortfall of 2000 units over 12 days at WH-PUNE.')).toBeInTheDocument();
    expect(screen.getByText(/planning average/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Supporting records (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(onShowRecords).toHaveBeenCalledOnce();
    expect(onToggle).toHaveBeenCalledOnce();

    rerender(<AgentStepContent step={step} expanded onToggle={onToggle} onShowRecords={onShowRecords} planId={null} />);
    const table = screen.getByRole('table', { name: 'Inventory per warehouse' });
    expect(within(table).getByText('WH-PUNE').closest('tr')).toHaveClass('bg-red-50');
    expect(screen.getByText('exposure days:')).toBeInTheDocument();
  });

  it('shows running, pending and failed states', () => {
    const steps = investigationView(1).steps;
    const running = steps[1];
    const pending = steps[2];
    if (!running || !pending) throw new Error('missing');
    const noop = () => undefined;
    const { rerender } = renderWithProviders(<AgentStepContent step={running} expanded={false} onToggle={noop} onShowRecords={noop} planId={null} />);
    expect(screen.getByText('Analysing…')).toBeInTheDocument();
    rerender(<AgentStepContent step={pending} expanded={false} onToggle={noop} onShowRecords={noop} planId={null} />);
    expect(screen.getByText('Waiting for previous steps.')).toBeInTheDocument();
    rerender(<AgentStepContent step={{ ...pending, status: 'FAILED', error: 'Inventory read timed out' }} expanded={false} onToggle={noop} onShowRecords={noop} planId={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Inventory read timed out');
  });
});

describe('StepDetails', () => {
  it('greys out ineligible alternative suppliers with the reason', () => {
    const step = completed(4, {
      requiredQty: 2000,
      needByDate: '2026-12-21',
      recommendedSupplierId: 's2',
      rankingFormula: 'rank by cost',
      alternatives: [alternative({}), alternative({ supplierId: 's3', supplierName: 'QuickChip Trading', approvalStatus: 'PENDING', eligible: false, ineligibleReason: 'Supplier approval status is PENDING.', rank: null })],
    });
    renderWithProviders(<StepDetails step={step} planId={null} />);
    const row = screen.getByText('QuickChip Trading').closest('tr');
    expect(row).toHaveClass('text-slate-400');
    expect(row).toHaveAttribute('title', 'Supplier approval status is PENDING.');
    expect(screen.getByText('Not eligible: Supplier approval status is PENDING.')).toBeInTheDocument();
  });

  it('tags financial lines ACTUAL or ESTIMATE with the formula on hover', () => {
    const step = completed(5, {
      severity: 'CRITICAL',
      severityRule: 'gap > 5 days',
      coverageGapDays: 6.67,
      shortfallQty: 2000,
      costLines: [
        { key: 'delayedOrderValue', label: 'Value of delayed purchase orders', value: 210000, basis: 'ACTUAL', formula: 'Σ remainingQty × unitPrice', inputs: {} },
        { key: 'downtimeExposure', label: 'Production downtime exposure', value: 566950, basis: 'ESTIMATE', formula: 'lineDaysLost × costPerLineDay', inputs: { lineDaysLost: 6.67 } },
      ],
    });
    renderWithProviders(<StepDetails step={step} planId={null} />);
    expect(screen.getByText('$566,950')).toHaveAttribute('title', 'lineDaysLost × costPerLineDay');
    const badge = (title: string) => screen.getAllByTitle(title).find((el) => el.tagName === 'SPAN' && el.getAttribute('data-tone'));
    expect(badge('ESTIMATE: lineDaysLost × costPerLineDay')).toHaveTextContent('ESTIMATE');
    expect(badge('ACTUAL: Σ remainingQty × unitPrice')).toHaveTextContent('ACTUAL');
  });

  it('renders nothing for steps that are not completed', () => {
    const pending = investigationView(0).steps[3];
    if (!pending) throw new Error('missing');
    const { container } = renderWithProviders(<StepDetails step={pending} planId={null} />);
    expect(container.querySelector('table')).toBeNull();
  });
});

describe('SupportingRecordsDrawer', () => {
  it('lists records as links to their pages', () => {
    renderWithProviders(
      <SupportingRecordsDrawer
        open
        title="Supporting records"
        onClose={() => undefined}
        records={[
          { type: 'PurchaseOrder', id: 'po1', label: 'PO-1007' },
          { type: 'Shipment', id: 'sh1', label: 'SHP-2041' },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: 'PO-1007' })).toHaveAttribute('href', '/purchase-orders?q=PO-1007');
    expect(screen.getByText('SHP-2041').tagName).toBe('SPAN');
  });

  it('shows an empty state', () => {
    renderWithProviders(<SupportingRecordsDrawer open title="Records" onClose={() => undefined} records={[]} />);
    expect(screen.getByText('No supporting records')).toBeInTheDocument();
  });
});
