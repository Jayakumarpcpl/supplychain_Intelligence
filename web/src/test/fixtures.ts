// Small, typed fixtures shaped like the API responses (Simulated demo data).
import type {
  AgentName,
  DisruptionDetail,
  DisruptionListItem,
  InvestigationStep,
  InvestigationView,
  RecoveryOption,
  RecoveryPlanDetail,
  WarehousePosition,
} from '../lib/types';
import { AGENT_ORDER } from '../lib/types';

export const disruptionItem: DisruptionListItem = {
  id: 'd1',
  reference: 'DSR-2026-0002',
  type: 'SUPPLIER_DELAY',
  severity: 'CRITICAL',
  status: 'PENDING_APPROVAL',
  investigationStatus: 'COMPLETED',
  supplier: { id: 's1', name: 'Voltix Electronics' },
  material: { id: 'm1', code: 'ECU-100', name: 'ECU-100 Engine Control Unit' },
  shipmentNo: null,
  delayDays: 12,
  newExpectedDate: '2027-01-03',
  createdAt: '2026-12-16T15:00:00.000Z',
  affectedPurchaseOrders: ['PO-1007'],
  warehouseAvailability: { totalAvailable: 5700, shortfallQty: 2000, maxCoverageGapDays: 6.67 },
  productionImpact: { impactedOrders: 2, customerOrdersAtRisk: 1, valueAtRisk: 1250000 },
  recoveryProgress: { planId: 'p1', planStatus: 'PENDING_APPROVAL', completed: 0, total: 0 },
};

export const warehouse: WarehousePosition = {
  warehouseId: 'w1',
  code: 'WH-PUNE',
  name: 'Pune Plant Warehouse',
  facilityId: 'f1',
  facilityCode: 'PLANT-PUNE',
  currentQty: 1800,
  reservedQty: 200,
  availableQty: 1600,
  avgDailyConsumption: 300,
  daysOfCover: 5.33,
  stockoutDate: '2026-12-21',
  incomingOnTimeQty: 0,
  requiredQty: 3600,
  shortfallQty: 2000,
  coverageGapDays: 6.67,
  belowDelay: true,
  surplusQty: 0,
};

function step(agentName: AgentName, index: number, status: InvestigationStep['status']): InvestigationStep {
  return {
    step: index + 1,
    agentName,
    status,
    attempt: status === 'PENDING' ? 0 : 1,
    durationMs: status === 'COMPLETED' ? 700 : null,
    confidence: status === 'COMPLETED' ? 0.9 : null,
    error: null,
    startedAt: null,
    completedAt: null,
    input: null,
    output: null,
  };
}

/** Investigation with the first `completed` steps done and the next one running. */
export function investigationView(completed: number, overrides: Partial<InvestigationView> = {}): InvestigationView {
  return {
    disruptionId: 'd1',
    reference: 'DSR-2026-0002',
    type: 'SUPPLIER_DELAY',
    investigationStatus: completed >= 7 ? 'COMPLETED' : 'RUNNING',
    isRunning: completed < 7,
    isPartial: false,
    executionCount: Math.min(7, completed + 1),
    steps: AGENT_ORDER.map((name, i) => step(name, i, i < completed ? 'COMPLETED' : i === completed ? 'RUNNING' : 'PENDING')),
    ...overrides,
  };
}

export const disruptionDetail: DisruptionDetail = {
  label: 'Simulated demo data',
  id: 'd1',
  reference: 'DSR-2026-0002',
  type: 'SUPPLIER_DELAY',
  severity: 'CRITICAL',
  status: 'PENDING_APPROVAL',
  investigationStatus: 'COMPLETED',
  delayDays: 12,
  reason: 'wafer shortage',
  originalExpectedDate: '2026-12-22',
  newExpectedDate: '2027-01-03',
  finalOutcome: null,
  actualCost: null,
  closedAt: null,
  createdAt: '2026-12-16T15:00:00.000Z',
  supplier: { id: 's1', code: 'SUP-001', name: 'Voltix Electronics', country: 'Taiwan', approvalStatus: 'APPROVED', certification: 'IATF 16949', onTimeRate: 0.91, avgLeadTimeDays: 14, qualityRating: 4.3, contactEmail: 'x@example' },
  material: { id: 'm1', code: 'ECU-100', name: 'ECU-100 Engine Control Unit', category: 'Electronics', unit: 'pcs' },
  shipment: null,
  events: [{ id: 'e1', rawMessage: 'Delay notice PO-1007', source: 'SIMULATED_SUPPLIER_EMAIL', parserSource: 'FALLBACK', createdAt: '2026-12-16T15:00:00.000Z' }],
  affectedPurchaseOrders: [{ id: 'a1', remainingQty: 5000, purchaseOrder: { id: 'po1', poNumber: 'PO-1007' } }],
  recoveryPlan: { id: 'p1', status: 'PENDING_APPROVAL', recommendedOptionKey: 'B', approvedOptionKey: null },
};

function option(key: RecoveryOption['key'], overrides: Partial<RecoveryOption> = {}): RecoveryOption {
  return {
    id: `o-${key}`,
    key,
    title: `Option title ${key}`,
    description: 'Description',
    estimatedCost: 1000,
    costFormula: 'qty × rate',
    timeToRecoverDays: 2,
    coveredQty: 2000,
    feasible: true,
    recommended: false,
    responsibleDepartment: 'INVENTORY',
    advantages: [`Advantage ${key}`],
    limitations: [`Limitation ${key}`],
    rationale: 'Rationale',
    proposedActions: [{ id: `pa-${key}`, sequence: 1, title: 'Do the thing', ownerDepartment: 'INVENTORY' }],
    ...overrides,
  };
}

export function planDetail(overrides: Partial<RecoveryPlanDetail> = {}): RecoveryPlanDetail {
  const { label: _label, events: _events, affectedPurchaseOrders: _a, recoveryPlan: _r, shipment: _s, ...disruption } = disruptionDetail;
  void _label;
  void _events;
  void _a;
  void _r;
  void _s;
  return {
    label: 'Simulated demo data',
    id: 'p1',
    disruptionId: 'd1',
    status: 'PENDING_APPROVAL',
    recommendedOptionKey: 'B',
    approvedOptionKey: null,
    summary: 'Recommended: Option B.',
    narrativeSource: 'FALLBACK',
    isPartial: false,
    createdAt: '2026-12-16T15:00:00.000Z',
    disruption: { ...disruption, shipment: null },
    options: [option('A'), option('B', { recommended: true }), option('C', { feasible: false })],
    approvals: [],
    actions: [],
    canDecide: true,
    executionNotice: 'No purchase order or external transaction will be executed automatically.',
    ...overrides,
  };
}
