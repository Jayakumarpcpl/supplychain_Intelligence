import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { meResponse, mockFetch, renderWithProviders } from '../test/utils';
import type { DashboardSummary, PurchaseOrderListItem } from '../lib/types';
import { detailsText } from './AuditLogPage';
import { DashboardPage } from './DashboardPage';
import { purchaseOrderValue, PurchaseOrdersPage } from './PurchaseOrdersPage';
import { costVariance } from './ReportPage';

const summary: DashboardSummary = {
  label: 'Simulated demo data',
  kpis: {
    activeSuppliers: 8,
    totalPurchaseOrders: 20,
    activeDisruptions: 1,
    criticalRisks: 1,
    affectedProductionOrders: 2,
    shortageAlerts: 2,
    estimatedFinancialExposure: { value: 1816950, basis: 'ESTIMATE', formula: 'Σ totalEstimatedExposure of active disruptions' },
    pendingApprovals: 1,
  },
  riskDistribution: [{ severity: 'CRITICAL', count: 1 }],
  supplierPerformance: [{ supplierName: 'Voltix Electronics', onTimeRate: 0.91, qualityRating: 4.3, approvalStatus: 'APPROVED' }],
  disruptionTimeline: [{ date: '2026-12-16', count: 1 }],
  criticalAlerts: [{ id: 'd1', reference: 'DSR-2026-0002', severity: 'CRITICAL', supplierName: 'Voltix Electronics', materialCode: 'ECU-100', delayDays: 12, status: 'PENDING_APPROVAL' }],
  recentRecoveryActivities: [],
};

const po: PurchaseOrderListItem = {
  id: 'po1',
  poNumber: 'PO-1007',
  supplierName: 'Voltix Electronics',
  supplierId: 's1',
  status: 'OPEN',
  priority: 'HIGH',
  orderedDate: '2026-11-20',
  expectedDate: '2026-12-22',
  items: [{ materialCode: 'ECU-100', qty: 5000, receivedQty: 0, unitPrice: 42 }],
  delay: { disruptionId: 'd1', reference: 'DSR-2026-0002', delayDays: 12, newExpectedDate: '2027-01-03' },
};

describe('page helpers', () => {
  it('computes cost variance only when both values exist', () => {
    expect(costVariance(2400, 2650)).toBe(250);
    expect(costVariance(null, 2650)).toBeNull();
    expect(costVariance(2400, null)).toBeNull();
  });

  it('formats audit details', () => {
    expect(detailsText({ decision: 'APPROVE', purchaseOrderCreated: false, nested: { a: 1 } })).toBe('decision: APPROVE · purchaseOrderCreated: false · nested: {"a":1}');
    expect(detailsText(null)).toBe('');
    expect(detailsText('text')).toBe('text');
  });

  it('sums purchase order value', () => {
    expect(purchaseOrderValue(po)).toBe(210000);
  });
});

describe('DashboardPage', () => {
  it('shows KPIs with the financial exposure labelled ESTIMATE and critical alerts', async () => {
    mockFetch({ '/api/auth/me': meResponse('EXECUTIVE'), '/api/dashboard/summary': summary });
    renderWithProviders(<DashboardPage />, { role: 'EXECUTIVE' });
    expect(await screen.findByText('$1,816,950')).toBeInTheDocument();
    expect(screen.getAllByTitle('ESTIMATE: Σ totalEstimatedExposure of active disruptions').some((el) => el.textContent === 'ESTIMATE')).toBe(true);
    expect(screen.getByRole('link', { name: 'DSR-2026-0002' })).toHaveAttribute('href', '/disruptions/d1/investigation');
    expect(screen.getByText('No recovery activity yet')).toBeInTheDocument();
  });
});

describe('PurchaseOrdersPage', () => {
  it('filters by the ?q= search and links the delay to its disruption', async () => {
    mockFetch({ '/api/purchase-orders': { label: 'Simulated demo data', items: [po, { ...po, id: 'po2', poNumber: 'PO-1001', delay: null, supplierName: 'Rhine Bearings GmbH' }] } });
    renderWithProviders(<PurchaseOrdersPage />, { route: '/purchase-orders?q=PO-1007', path: '/purchase-orders' });
    expect(await screen.findByText('PO-1007')).toBeInTheDocument();
    expect(screen.queryByText('PO-1001')).toBeNull();
    expect(screen.getByRole('link', { name: 'DSR-2026-0002' })).toHaveAttribute('href', '/disruptions/d1/investigation');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: '' } });
    expect(await screen.findByText('PO-1001')).toBeInTheDocument();
  });
});
