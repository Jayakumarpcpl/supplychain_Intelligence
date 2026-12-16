// Response shapes of the SupplyChainIQ API (api/src/services/read-models.ts, routes and agent output schemas).
import type { Department, Permission, Role } from './permissions';

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type DisruptionType = 'SUPPLIER_DELAY' | 'TRANSPORT_DELAY';
export type DisruptionStatus = 'OPEN' | 'INVESTIGATING' | 'PENDING_APPROVAL' | 'IN_RECOVERY' | 'REJECTED' | 'CLOSED';
export type InvestigationStatus = 'NOT_STARTED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
export type StepStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
export type RecoveryPlanStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'MODIFICATION_REQUESTED';
export type ActionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
export type ApprovalDecision = 'APPROVED' | 'REJECTED' | 'MODIFY';
export type DecisionInput = 'APPROVE' | 'REJECT' | 'MODIFY';
export type OptionKey = 'A' | 'B' | 'C' | 'D' | 'E';
export type NarrativeSource = 'AI' | 'FALLBACK';
export type Basis = 'ACTUAL' | 'ESTIMATE';
export type SupplierApproval = 'APPROVED' | 'PENDING' | 'REJECTED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Labelled {
  label: string;
}
export interface ListResponse<T> extends Labelled {
  items: T[];
}

// ---------- Auth ----------
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}
export interface LoginResponse {
  token: string;
  user: User;
  permissions: Permission[];
}
export interface MeResponse {
  user: User;
  permissions: Permission[];
}

// ---------- Dashboard ----------
export interface DashboardSummary extends Labelled {
  kpis: {
    activeSuppliers: number;
    totalPurchaseOrders: number;
    activeDisruptions: number;
    criticalRisks: number;
    affectedProductionOrders: number;
    shortageAlerts: number;
    estimatedFinancialExposure: { value: number; basis: 'ESTIMATE'; formula: string };
    pendingApprovals: number;
  };
  riskDistribution: { severity: Severity; count: number }[];
  supplierPerformance: { supplierName: string; onTimeRate: number; qualityRating: number; approvalStatus: SupplierApproval }[];
  disruptionTimeline: { date: string; count: number }[];
  criticalAlerts: {
    id: string;
    reference: string;
    severity: Severity;
    supplierName: string | null;
    materialCode: string;
    delayDays: number;
    status: DisruptionStatus;
  }[];
  recentRecoveryActivities: {
    id: string;
    title: string;
    ownerDepartment: Department;
    status: ActionStatus;
    updatedAt: string;
    disruptionReference: string;
    planId: string;
  }[];
}

// ---------- Master data ----------
export interface Supplier {
  id: string;
  code: string;
  name: string;
  country: string;
  approvalStatus: SupplierApproval;
  certification: string;
  onTimeRate: number;
  avgLeadTimeDays: number;
  qualityRating: number;
  contactEmail: string;
}
export interface SupplierListItem extends Supplier {
  materialsCount: number;
  disruptionsCount: number;
  openPurchaseOrders: number;
}
export interface Material {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
}
export interface SupplierDetail extends Supplier, Labelled {
  materials: { id: string; unitPrice: number; leadTimeDays: number; availableQty: number; compatible: boolean; material: Material }[];
  purchaseOrders: {
    id: string;
    poNumber: string;
    status: string;
    priority: Priority;
    expectedDate: string;
    items: { id: string; qty: number; receivedQty: number; unitPrice: number; material: Material }[];
  }[];
  disruptions: { id: string; reference: string; severity: Severity; status: DisruptionStatus; delayDays: number; createdAt: string }[];
}

export interface PurchaseOrderListItem {
  id: string;
  poNumber: string;
  supplierName: string;
  supplierId: string;
  status: 'OPEN' | 'PARTIAL' | 'RECEIVED' | 'DELAYED';
  priority: Priority;
  orderedDate: string;
  expectedDate: string;
  items: { materialCode: string; qty: number; receivedQty: number; unitPrice: number }[];
  delay: { disruptionId: string; reference: string; delayDays: number; newExpectedDate: string } | null;
}

export interface InventoryListItem {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  materialCode: string;
  materialName: string;
  currentQty: number;
  reservedQty: number;
  availableQty: number;
  reorderThreshold: number;
  avgDailyConsumption: number;
  daysOfCover: number | null;
  stockoutDate: string | null;
  belowReorder: boolean;
}

export interface ProductionOrderListItem {
  id: string;
  orderNo: string;
  facilityCode: string;
  productionLine: string;
  productCode: string;
  qty: number;
  startDate: string;
  dueDate: string;
  priority: Priority;
  materials: { materialCode: string; totalRequired: number }[];
  customerOrders: { orderNo: string; customerName: string; commitmentDate: string; priority: Priority; orderValue: number }[];
  riskStatus: 'AT_RISK' | 'ON_TRACK';
  risk: { reference: string; disruptionId: string; potentialDelayDays: number } | null;
}

export interface AssumptionsResponse extends Labelled {
  organisation: string;
  simulationDate: string;
  settings: { key: string; label: string; value: number; unit: string; isSampleAssumption: boolean }[];
}

// ---------- Disruptions ----------
export interface DisruptionFilters {
  supplierId?: string;
  materialId?: string;
  facilityId?: string;
  severity?: Severity;
  from?: string;
  to?: string;
  status?: 'active' | 'closed' | 'all';
}

export interface DisruptionListItem {
  id: string;
  reference: string;
  type: DisruptionType;
  severity: Severity;
  status: DisruptionStatus;
  investigationStatus: InvestigationStatus;
  supplier: { id: string; name: string } | null;
  material: { id: string; code: string; name: string };
  shipmentNo: string | null;
  delayDays: number;
  newExpectedDate: string;
  createdAt: string;
  affectedPurchaseOrders: string[];
  warehouseAvailability: { totalAvailable: number; shortfallQty: number; maxCoverageGapDays: number } | null;
  productionImpact: { impactedOrders: number; customerOrdersAtRisk: number; valueAtRisk: number } | null;
  recoveryProgress: { planId: string | null; planStatus: RecoveryPlanStatus | null; completed: number; total: number };
}

export interface Shipment {
  id: string;
  shipmentNo: string;
  carrier: string;
  mode: 'SEA' | 'AIR' | 'ROAD';
  origin: string;
  status: 'IN_TRANSIT' | 'DELAYED' | 'DELIVERED';
  plannedArrival: string;
  revisedArrival: string | null;
  delayReason: string | null;
}

export interface DisruptionDetail extends Labelled {
  id: string;
  reference: string;
  type: DisruptionType;
  severity: Severity;
  status: DisruptionStatus;
  investigationStatus: InvestigationStatus;
  delayDays: number;
  reason: string;
  originalExpectedDate: string | null;
  newExpectedDate: string;
  finalOutcome: string | null;
  actualCost: number | null;
  closedAt: string | null;
  createdAt: string;
  supplier: Supplier | null;
  material: Material;
  shipment: (Shipment & { destinationWarehouse: { code: string; name: string }; purchaseOrder: { poNumber: string } }) | null;
  events: { id: string; rawMessage: string; source: string; parserSource: NarrativeSource; createdAt: string }[];
  affectedPurchaseOrders: { id: string; remainingQty: number; purchaseOrder: { id: string; poNumber: string } }[];
  recoveryPlan: { id: string; status: RecoveryPlanStatus; recommendedOptionKey: string; approvedOptionKey: string | null } | null;
}

// ---------- Investigation / agent outputs ----------
export const AGENT_ORDER = [
  'SupplierMonitoringAgent',
  'PurchaseOrderAnalysisAgent',
  'InventoryIntelligenceAgent',
  'ProductionImpactAgent',
  'AlternativeSupplierAgent',
  'RiskFinancialAgent',
  'ResponseCoordinationAgent',
] as const;
export type AgentName = (typeof AGENT_ORDER)[number];

export type RecordType = 'Supplier' | 'Material' | 'PurchaseOrder' | 'Shipment' | 'Warehouse' | 'ProductionOrder' | 'CustomerOrder' | 'Facility';
export interface SupportingRecord {
  type: RecordType;
  id: string;
  label: string;
}
export interface Finding {
  message: string;
  severity: Severity;
}

export interface AgentOutput<D> {
  summary: string;
  findings: Finding[];
  supportingRecords: SupportingRecord[];
  confidence: number;
  uncertaintyNotes: string[];
  data: D;
}

export interface SupplierMonitoringData {
  kind: DisruptionType;
  supplierName: string;
  materialCode: string;
  materialName: string;
  poNumber: string | null;
  shipmentNo: string | null;
  destinationWarehouseCode: string | null;
  delayDays: number;
  originalExpectedDate: string | null;
  newExpectedDate: string;
  reason: string;
  parserSource: NarrativeSource;
}

export interface AffectedPurchaseOrder {
  purchaseOrderId: string;
  poNumber: string;
  supplierName: string;
  status: string;
  priority: string;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  unitPrice: number;
  expectedDate: string;
  newExpectedDate: string;
}
export interface PurchaseOrderAnalysisData {
  affectedPurchaseOrders: AffectedPurchaseOrder[];
  totalDelayedQty: number;
  delayedOrderValue: number;
  delayedOrderValueFormula: string;
  originalUnitPrice: number;
}

export interface WarehousePosition {
  warehouseId: string;
  code: string;
  name: string;
  facilityId: string | null;
  facilityCode: string | null;
  currentQty: number;
  reservedQty: number;
  availableQty: number;
  avgDailyConsumption: number;
  daysOfCover: number | null;
  stockoutDate: string | null;
  incomingOnTimeQty: number;
  requiredQty: number;
  shortfallQty: number;
  coverageGapDays: number;
  belowDelay: boolean;
  surplusQty: number;
}
export interface InventoryIntelligenceData {
  exposureDays: number;
  warehouses: WarehousePosition[];
  totalShortfallQty: number;
  maxCoverageGapDays: number;
  needByDate: string;
  surplusWarehouseCodes: string[];
  transferCandidates: { fromWarehouseCode: string; toWarehouseCode: string; qty: number }[];
  transferableQty: number;
  formulas: Record<string, string>;
}

export interface ProductionOrderImpact {
  productionOrderId: string;
  orderNo: string;
  facilityCode: string;
  productionLine: string;
  productCode: string;
  qty: number;
  requiredQty: number;
  startDate: string;
  dueDate: string;
  priority: string;
  impacted: boolean;
  potentialDelayDays: number;
  projectedCompletionDate: string;
}
export interface CustomerOrderAtRisk {
  orderNo: string;
  customerName: string;
  priority: Priority;
  orderValue: number;
  commitmentDate: string;
  projectedCompletionDate: string;
  productionOrderNo: string;
  facilityCode: string;
}
export interface ProductionImpactData {
  productionOrders: ProductionOrderImpact[];
  customerOrdersAtRisk: CustomerOrderAtRisk[];
  totalValueAtRisk: number;
  highPriorityAtRisk: boolean;
  lineDaysLost: number;
  lineDaysLostFormula: string;
  customerExposureFormula: string;
}

export interface AlternativeSupplier {
  supplierId: string;
  supplierName: string;
  country: string;
  approvalStatus: SupplierApproval;
  certification: string;
  compatible: boolean;
  unitPrice: number;
  leadTimeDays: number;
  availableQty: number;
  onTimeRate: number;
  eligible: boolean;
  ineligibleReason: string | null;
  feasible: boolean;
  feasibilityNotes: string[];
  arrivalDate: string;
  procurableQty: number;
  totalCost: number;
  rank: number | null;
}
export interface AlternativeSupplierData {
  requiredQty: number;
  needByDate: string;
  alternatives: AlternativeSupplier[];
  recommendedSupplierId: string | null;
  rankingFormula: string;
}

export type CostLineKey =
  | 'delayedOrderValue'
  | 'additionalProcurementCost'
  | 'expeditedShippingCost'
  | 'downtimeExposure'
  | 'customerExposure'
  | 'totalEstimatedExposure';
export interface CostLine {
  key: CostLineKey;
  label: string;
  value: number;
  basis: Basis;
  formula: string;
  inputs: Record<string, number | string | null>;
}
export interface RiskFinancialData {
  severity: Severity;
  severityRule: string;
  coverageGapDays: number;
  shortfallQty: number;
  costLines: CostLine[];
}

export interface RecoveryOptionDraft {
  key: OptionKey;
  title: string;
  description: string;
  estimatedCost: number;
  costFormula: string;
  timeToRecoverDays: number;
  coveredQty: number;
  feasible: boolean;
  recommended: boolean;
  responsibleDepartment: Department;
  advantages: string[];
  limitations: string[];
  rationale: string;
  proposedActions: { title: string; ownerDepartment: Department }[];
}
export interface ResponseCoordinationData {
  options: RecoveryOptionDraft[];
  recommendedOptionKey: string;
  narrativeSummary: string;
  narrativeSource: NarrativeSource;
  narrativeFallbackReason: string | null;
}

export interface AgentDataMap {
  SupplierMonitoringAgent: SupplierMonitoringData;
  PurchaseOrderAnalysisAgent: PurchaseOrderAnalysisData;
  InventoryIntelligenceAgent: InventoryIntelligenceData;
  ProductionImpactAgent: ProductionImpactData;
  AlternativeSupplierAgent: AlternativeSupplierData;
  RiskFinancialAgent: RiskFinancialData;
  ResponseCoordinationAgent: ResponseCoordinationData;
}

export interface InvestigationStep {
  step: number;
  agentName: AgentName;
  status: StepStatus;
  attempt: number;
  durationMs: number | null;
  confidence: number | null;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  input: Record<string, unknown> | null;
  output: AgentOutput<unknown> | null;
}

export interface InvestigationView {
  disruptionId: string;
  reference: string;
  type: DisruptionType;
  investigationStatus: InvestigationStatus;
  isRunning: boolean;
  isPartial: boolean;
  executionCount: number;
  steps: InvestigationStep[];
}

export interface RerunResponse {
  status: 'STARTED' | 'ALREADY_RUNNING';
  disruptionId: string;
  note?: string;
}

// ---------- Simulation ----------
export interface SampleMessages extends Labelled {
  supplierEmail: string;
  carrierMessage: string;
}
export interface SimulateResponse extends Labelled {
  simulated: boolean;
  message: string;
  disruptionId: string;
  reference: string;
  duplicate: boolean;
  kind: DisruptionType;
  supplierName: string;
  materialCode: string;
  delayDays: number;
  newExpectedDate: string;
  shipmentNo: string | null;
  affectedPoNumbers: string[];
  parserSource: NarrativeSource;
}
export interface ResetResponse extends Labelled {
  simulated: boolean;
  message: string;
}

// ---------- Recovery ----------
export interface RecoveryPlanListItem {
  id: string;
  status: RecoveryPlanStatus;
  recommendedOptionKey: string;
  approvedOptionKey: string | null;
  narrativeSource: NarrativeSource;
  isPartial: boolean;
  createdAt: string;
  recommendedOption: { title: string; estimatedCost: number } | null;
  disruption: { id: string; reference: string; severity: Severity; status: DisruptionStatus; supplierName: string | null; materialCode: string };
  actionsCompleted: number;
  actionsTotal: number;
}

export interface ProposedAction {
  id: string;
  sequence: number;
  title: string;
  ownerDepartment: Department;
}
export interface RecoveryOption {
  id: string;
  key: OptionKey;
  title: string;
  description: string;
  estimatedCost: number;
  costFormula: string;
  timeToRecoverDays: number;
  coveredQty: number;
  feasible: boolean;
  recommended: boolean;
  responsibleDepartment: Department;
  advantages: string[];
  limitations: string[];
  rationale: string;
  proposedActions: ProposedAction[];
}
export interface Approval {
  id: string;
  decision: ApprovalDecision;
  optionKey: string | null;
  comment: string;
  createdAt: string;
  user: { name: string; role: Role; email?: string };
}
export interface RecoveryAction {
  id: string;
  sequence: number;
  title: string;
  ownerDepartment: Department;
  status: ActionStatus;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
  canUpdate?: boolean;
}
export interface RecoveryPlanDetail extends Labelled {
  id: string;
  disruptionId: string;
  status: RecoveryPlanStatus;
  recommendedOptionKey: string;
  approvedOptionKey: string | null;
  summary: string;
  narrativeSource: NarrativeSource;
  isPartial: boolean;
  createdAt: string;
  disruption: Omit<DisruptionDetail, 'label' | 'events' | 'affectedPurchaseOrders' | 'recoveryPlan' | 'shipment'> & { shipment: Shipment | null };
  options: RecoveryOption[];
  approvals: Approval[];
  actions: (RecoveryAction & { canUpdate: boolean })[];
  canDecide: boolean;
  executionNotice: string;
}

export interface DecisionBody {
  decision: DecisionInput;
  optionKey?: OptionKey;
  comment: string;
}
export interface CloseDisruptionBody {
  finalOutcome: string;
  actualCost: number;
}

// ---------- Report ----------
export interface ReportOption {
  key: string;
  title: string;
  description: string;
  estimatedCost: number;
  costFormula: string;
  timeToRecoverDays: number;
  coveredQty: number;
  feasible: boolean;
  recommended: boolean;
  responsibleDepartment: Department;
  advantages: string[];
  limitations: string[];
  rationale: string;
}
export interface ImpactReport extends Labelled {
  disruption: {
    id: string;
    reference: string;
    type: DisruptionType;
    severity: Severity;
    status: DisruptionStatus;
    reason: string;
    delayDays: number;
    originalExpectedDate: string | null;
    newExpectedDate: string;
    rawMessage: string | null;
    parserSource: NarrativeSource | null;
    createdAt: string;
    closedAt: string | null;
    finalOutcome: string | null;
    shipment: { shipmentNo: string; carrier: string; mode: string; destination: string } | null;
  };
  supplier: { id: string; name: string; country: string } | null;
  material: { code: string; name: string };
  affectedPurchaseOrders: AffectedPurchaseOrder[];
  inventoryExposure: InventoryIntelligenceData | null;
  productionImpact: ProductionImpactData | null;
  alternatives: AlternativeSupplier[];
  financialImpact: RiskFinancialData | null;
  recommendation: {
    planId: string;
    status: RecoveryPlanStatus;
    recommendedOptionKey: string;
    approvedOptionKey: string | null;
    summary: string;
    narrativeSource: NarrativeSource;
    isPartial: boolean;
    options: ReportOption[];
  } | null;
  approvals: Approval[];
  actions: RecoveryAction[];
  recoveryStatus: { total: number; completed: number };
  costComparison: { estimatedCost: number | null; estimatedBasis: 'ESTIMATE'; actualCost: number | null; actualBasis: 'ACTUAL' };
}

// ---------- Audit & notifications ----------
export interface AuditLogEntry {
  id: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: unknown;
  ipAddress: string | null;
  createdAt: string;
  user: { email: string; name: string; role: Role } | null;
}
export interface AuditFilters {
  action?: string;
  entityType?: string;
  limit?: number;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  department: Department | null;
}
export interface NotificationsResponse {
  items: Notification[];
  unreadCount: number;
}
