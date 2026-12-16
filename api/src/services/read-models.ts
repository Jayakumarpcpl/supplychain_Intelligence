import type { Prisma } from '@prisma/client';
import { inventoryIntelligenceOutput, type InventoryIntelligenceOutput } from '../agents/inventory-intelligence.agent';
import { productionImpactOutput, type ProductionImpactOutput } from '../agents/production-impact.agent';
import { riskFinancialOutput, type RiskFinancialOutput } from '../agents/risk-financial.agent';
import { purchaseOrderAnalysisOutput, type PurchaseOrderAnalysisOutput } from '../agents/purchase-order-analysis.agent';
import { alternativeSupplierOutput, type AlternativeSupplierOutput } from '../agents/alternative-supplier.agent';
import { responseCoordinationOutput, type ResponseCoordinationOutput } from '../agents/response-coordination.agent';
import type { Db } from '../db/client';
import { availableStock, daysOfCover, stockoutDate, toIsoDate } from '../domain/calculators';
import { notFound } from '../domain/errors';
import { AGENT_ORDER } from '../orchestrator/registry';

export const ACTIVE_STATUSES = ['OPEN', 'INVESTIGATING', 'PENDING_APPROVAL', 'IN_RECOVERY'] as const;
export const SIMULATED_LABEL = 'Simulated demo data';

export interface AgentOutputs {
  purchaseOrders?: PurchaseOrderAnalysisOutput;
  inventory?: InventoryIntelligenceOutput;
  production?: ProductionImpactOutput;
  alternatives?: AlternativeSupplierOutput;
  risk?: RiskFinancialOutput;
  response?: ResponseCoordinationOutput;
}

const PARSERS = {
  PurchaseOrderAnalysisAgent: ['purchaseOrders', purchaseOrderAnalysisOutput],
  InventoryIntelligenceAgent: ['inventory', inventoryIntelligenceOutput],
  ProductionImpactAgent: ['production', productionImpactOutput],
  AlternativeSupplierAgent: ['alternatives', alternativeSupplierOutput],
  RiskFinancialAgent: ['risk', riskFinancialOutput],
  ResponseCoordinationAgent: ['response', responseCoordinationOutput],
} as const;

/** Completed agent outputs per disruption, validated with each agent's output schema. */
export async function loadAgentOutputs(db: Db, disruptionIds: string[]): Promise<Map<string, AgentOutputs>> {
  const rows = await db.agentExecution.findMany({ where: { disruptionId: { in: disruptionIds }, status: 'COMPLETED' } });
  const map = new Map<string, AgentOutputs>();
  for (const row of rows) {
    const entry = PARSERS[row.agentName as keyof typeof PARSERS];
    if (!entry) continue;
    const parsed = entry[1].safeParse(row.output);
    if (!parsed.success) continue;
    const outputs = map.get(row.disruptionId) ?? {};
    (outputs as Record<string, unknown>)[entry[0]] = parsed.data;
    map.set(row.disruptionId, outputs);
  }
  return map;
}

const totalCostLine = (risk?: RiskFinancialOutput) => risk?.data.costLines.find((l) => l.key === 'totalEstimatedExposure')?.value ?? 0;

export async function dashboardSummary(db: Db) {
  const [activeSuppliers, totalPurchaseOrders, suppliers, active, pendingApprovals, inventory, recentActions, allDisruptions] = await Promise.all([
    db.supplier.count({ where: { approvalStatus: 'APPROVED' } }),
    db.purchaseOrder.count(),
    db.supplier.findMany({ orderBy: { onTimeRate: 'desc' } }),
    db.disruption.findMany({ where: { status: { in: [...ACTIVE_STATUSES] } }, include: { supplier: true, material: true }, orderBy: { createdAt: 'desc' } }),
    db.recoveryPlan.count({ where: { status: 'PENDING_APPROVAL' } }),
    db.inventory.findMany(),
    db.recoveryAction.findMany({ take: 8, orderBy: { updatedAt: 'desc' }, include: { plan: { include: { disruption: true } } } }),
    db.disruption.findMany({ select: { createdAt: true, severity: true } }),
  ]);
  const outputs = await loadAgentOutputs(db, active.map((d) => d.id));
  const impactedOrders = new Set<string>();
  outputs.forEach((o) => o.production?.data.productionOrders.filter((p) => p.impacted).forEach((p) => impactedOrders.add(p.orderNo)));
  const exposure = [...outputs.values()].reduce((s, o) => s + totalCostLine(o.risk), 0);
  const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
  const timeline = new Map<string, number>();
  allDisruptions.forEach((d) => timeline.set(toIsoDate(d.createdAt), (timeline.get(toIsoDate(d.createdAt)) ?? 0) + 1));
  return {
    label: SIMULATED_LABEL,
    kpis: {
      activeSuppliers,
      totalPurchaseOrders,
      activeDisruptions: active.length,
      criticalRisks: active.filter((d) => d.severity === 'CRITICAL').length,
      affectedProductionOrders: impactedOrders.size,
      shortageAlerts: inventory.filter((i) => availableStock(i.currentQty, i.reservedQty).value < i.reorderThreshold).length,
      estimatedFinancialExposure: { value: exposure, basis: 'ESTIMATE' as const, formula: 'Σ totalEstimatedExposure of active disruptions' },
      pendingApprovals,
    },
    riskDistribution: severities.map((severity) => ({ severity, count: active.filter((d) => d.severity === severity).length })),
    supplierPerformance: suppliers.map((s) => ({ supplierName: s.name, onTimeRate: s.onTimeRate, qualityRating: s.qualityRating, approvalStatus: s.approvalStatus })),
    disruptionTimeline: [...timeline.entries()].sort().map(([date, count]) => ({ date, count })),
    criticalAlerts: active
      .filter((d) => d.severity === 'CRITICAL' || d.severity === 'HIGH')
      .map((d) => ({ id: d.id, reference: d.reference, severity: d.severity, supplierName: d.supplier?.name ?? null, materialCode: d.material.code, delayDays: d.delayDays, status: d.status })),
    recentRecoveryActivities: recentActions.map((a) => ({ id: a.id, title: a.title, ownerDepartment: a.ownerDepartment, status: a.status, updatedAt: a.updatedAt, disruptionReference: a.plan.disruption.reference, planId: a.planId })),
  };
}

export interface DisruptionFilters {
  supplierId?: string;
  materialId?: string;
  facilityId?: string;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  from?: Date;
  to?: Date;
  status?: 'active' | 'closed' | 'all';
}

export async function listDisruptions(db: Db, f: DisruptionFilters) {
  const where: Prisma.DisruptionWhereInput = {
    supplierId: f.supplierId,
    materialId: f.materialId,
    severity: f.severity,
    createdAt: f.from || f.to ? { gte: f.from, lte: f.to } : undefined,
    status: f.status === 'closed' ? 'CLOSED' : f.status === 'all' ? undefined : { in: [...ACTIVE_STATUSES] },
    material: f.facilityId ? { requirements: { some: { productionOrder: { facilityId: f.facilityId } } } } : undefined,
  };
  const rows = await db.disruption.findMany({
    where,
    include: { supplier: true, material: true, shipment: true, affectedPurchaseOrders: { include: { purchaseOrder: true } }, recoveryPlan: { include: { actions: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const outputs = await loadAgentOutputs(db, rows.map((r) => r.id));
  return rows.map((d) => {
    const o = outputs.get(d.id) ?? {};
    const actions = d.recoveryPlan?.actions ?? [];
    return {
      id: d.id,
      reference: d.reference,
      type: d.type,
      severity: d.severity,
      status: d.status,
      investigationStatus: d.investigationStatus,
      supplier: d.supplier ? { id: d.supplier.id, name: d.supplier.name } : null,
      material: { id: d.material.id, code: d.material.code, name: d.material.name },
      shipmentNo: d.shipment?.shipmentNo ?? null,
      delayDays: d.delayDays,
      newExpectedDate: toIsoDate(d.newExpectedDate),
      createdAt: d.createdAt,
      affectedPurchaseOrders: d.affectedPurchaseOrders.map((a) => a.purchaseOrder.poNumber),
      warehouseAvailability: o.inventory
        ? { totalAvailable: o.inventory.data.warehouses.reduce((s, w) => s + w.availableQty, 0), shortfallQty: o.inventory.data.totalShortfallQty, maxCoverageGapDays: o.inventory.data.maxCoverageGapDays }
        : null,
      productionImpact: o.production
        ? { impactedOrders: o.production.data.productionOrders.filter((p) => p.impacted).length, customerOrdersAtRisk: o.production.data.customerOrdersAtRisk.length, valueAtRisk: o.production.data.totalValueAtRisk }
        : null,
      recoveryProgress: { planId: d.recoveryPlan?.id ?? null, planStatus: d.recoveryPlan?.status ?? null, completed: actions.filter((a) => a.status === 'COMPLETED').length, total: actions.length },
    };
  });
}

export async function disruptionDetail(db: Db, id: string) {
  const d = await db.disruption.findUnique({
    where: { id },
    include: {
      supplier: true,
      material: true,
      shipment: { include: { destinationWarehouse: true, purchaseOrder: true } },
      events: { orderBy: { createdAt: 'asc' } },
      affectedPurchaseOrders: { include: { purchaseOrder: { include: { supplier: true } } } },
      riskAssessment: true,
      recommendations: { include: { supplier: true }, orderBy: [{ eligible: 'desc' }, { rank: 'asc' }] },
      recoveryPlan: { select: { id: true, status: true, recommendedOptionKey: true, approvedOptionKey: true } },
    },
  });
  if (!d) throw notFound('Disruption');
  return { ...d, label: SIMULATED_LABEL, newExpectedDate: toIsoDate(d.newExpectedDate), originalExpectedDate: d.originalExpectedDate ? toIsoDate(d.originalExpectedDate) : null };
}

export async function investigationView(db: Db, id: string, isRunning: boolean) {
  const d = await db.disruption.findUnique({ where: { id }, select: { id: true, reference: true, type: true, investigationStatus: true } });
  if (!d) throw notFound('Disruption');
  const executions = await db.agentExecution.findMany({ where: { disruptionId: id }, include: { findings: true } });
  const steps = AGENT_ORDER.map((agentName, index) => {
    const e = executions.find((x) => x.agentName === agentName);
    return {
      step: index + 1,
      agentName,
      status: e?.status ?? 'PENDING',
      attempt: e?.attempt ?? 0,
      durationMs: e?.durationMs ?? null,
      confidence: e?.confidence ?? null,
      error: e?.error ?? null,
      startedAt: e?.startedAt ?? null,
      completedAt: e?.completedAt ?? null,
      input: e?.input ?? null,
      output: e?.output ?? null,
    };
  });
  return { disruptionId: d.id, reference: d.reference, type: d.type, investigationStatus: d.investigationStatus, isRunning, isPartial: d.investigationStatus === 'PARTIAL', executionCount: executions.length, steps };
}

export async function listInventory(db: Db, filters: { materialCode?: string; warehouseCode?: string }) {
  const org = await db.organisation.findFirst();
  const today = org?.simulationDate ?? new Date();
  const rows = await db.inventory.findMany({
    where: { material: filters.materialCode ? { code: filters.materialCode } : undefined, warehouse: filters.warehouseCode ? { code: filters.warehouseCode } : undefined },
    include: { warehouse: true, material: true },
    orderBy: [{ material: { code: 'asc' } }, { warehouse: { code: 'asc' } }],
  });
  return rows.map((r) => {
    const available = availableStock(r.currentQty, r.reservedQty).value;
    const cover = daysOfCover(available, r.avgDailyConsumption).value;
    return {
      id: r.id,
      warehouseCode: r.warehouse.code,
      warehouseName: r.warehouse.name,
      materialCode: r.material.code,
      materialName: r.material.name,
      currentQty: r.currentQty,
      reservedQty: r.reservedQty,
      availableQty: available,
      reorderThreshold: r.reorderThreshold,
      avgDailyConsumption: r.avgDailyConsumption,
      daysOfCover: cover,
      stockoutDate: stockoutDate(today, cover).value,
      belowReorder: available < r.reorderThreshold,
    };
  });
}

export async function listPurchaseOrders(db: Db) {
  const rows = await db.purchaseOrder.findMany({
    include: { supplier: true, items: { include: { material: true } }, affectedBy: { include: { disruption: true } } },
    orderBy: { poNumber: 'asc' },
  });
  return rows.map((po) => {
    const active = po.affectedBy.map((a) => a.disruption).find((d) => d.status !== 'CLOSED');
    return {
      id: po.id,
      poNumber: po.poNumber,
      supplierName: po.supplier.name,
      supplierId: po.supplierId,
      status: po.status,
      priority: po.priority,
      orderedDate: toIsoDate(po.orderedDate),
      expectedDate: toIsoDate(po.expectedDate),
      items: po.items.map((i) => ({ materialCode: i.material.code, qty: i.qty, receivedQty: i.receivedQty, unitPrice: i.unitPrice })),
      delay: active ? { disruptionId: active.id, reference: active.reference, delayDays: active.delayDays, newExpectedDate: toIsoDate(active.newExpectedDate) } : null,
    };
  });
}

export async function listProductionOrders(db: Db) {
  const [rows, active] = await Promise.all([
    db.productionOrder.findMany({ include: { facility: true, requirements: { include: { material: true } }, customerOrders: true }, orderBy: { orderNo: 'asc' } }),
    db.disruption.findMany({ where: { status: { in: [...ACTIVE_STATUSES] } }, select: { id: true, reference: true } }),
  ]);
  const outputs = await loadAgentOutputs(db, active.map((d) => d.id));
  const risk = new Map<string, { reference: string; disruptionId: string; potentialDelayDays: number }>();
  for (const d of active) {
    outputs.get(d.id)?.production?.data.productionOrders.filter((p) => p.impacted).forEach((p) => risk.set(p.orderNo, { reference: d.reference, disruptionId: d.id, potentialDelayDays: p.potentialDelayDays }));
  }
  return rows.map((p) => ({
    id: p.id,
    orderNo: p.orderNo,
    facilityCode: p.facility.code,
    productionLine: p.productionLine,
    productCode: p.productCode,
    qty: p.qty,
    startDate: toIsoDate(p.startDate),
    dueDate: toIsoDate(p.dueDate),
    priority: p.priority,
    materials: p.requirements.map((r) => ({ materialCode: r.material.code, totalRequired: r.totalRequired })),
    customerOrders: p.customerOrders.map((c) => ({ orderNo: c.orderNo, customerName: c.customerName, commitmentDate: toIsoDate(c.commitmentDate), priority: c.priority, orderValue: c.orderValue })),
    riskStatus: risk.has(p.orderNo) ? ('AT_RISK' as const) : ('ON_TRACK' as const),
    risk: risk.get(p.orderNo) ?? null,
  }));
}

export async function impactReport(db: Db, disruptionId: string) {
  const detail = await disruptionDetail(db, disruptionId);
  const outputs = (await loadAgentOutputs(db, [disruptionId])).get(disruptionId) ?? {};
  const plan = await db.recoveryPlan.findUnique({
    where: { disruptionId },
    include: { options: { include: { proposedActions: true } }, approvals: { include: { user: { select: { name: true, role: true } } }, orderBy: { createdAt: 'asc' } }, actions: { orderBy: { sequence: 'asc' } } },
  });
  const approved = plan?.options.find((o) => o.key === plan.approvedOptionKey) ?? null;
  return {
    label: SIMULATED_LABEL,
    disruption: {
      id: detail.id,
      reference: detail.reference,
      type: detail.type,
      severity: detail.severity,
      status: detail.status,
      reason: detail.reason,
      delayDays: detail.delayDays,
      originalExpectedDate: detail.originalExpectedDate,
      newExpectedDate: detail.newExpectedDate,
      rawMessage: detail.events[0]?.rawMessage ?? null,
      parserSource: detail.events[0]?.parserSource ?? null,
      createdAt: detail.createdAt,
      closedAt: detail.closedAt,
      finalOutcome: detail.finalOutcome,
      shipment: detail.shipment ? { shipmentNo: detail.shipment.shipmentNo, carrier: detail.shipment.carrier, mode: detail.shipment.mode, destination: detail.shipment.destinationWarehouse.code } : null,
    },
    supplier: detail.supplier ? { id: detail.supplier.id, name: detail.supplier.name, country: detail.supplier.country } : null,
    material: { code: detail.material.code, name: detail.material.name },
    affectedPurchaseOrders: outputs.purchaseOrders?.data.affectedPurchaseOrders ?? [],
    inventoryExposure: outputs.inventory?.data ?? null,
    productionImpact: outputs.production?.data ?? null,
    alternatives: outputs.alternatives?.data.alternatives ?? [],
    financialImpact: outputs.risk?.data ?? null,
    recommendation: plan
      ? {
          planId: plan.id,
          status: plan.status,
          recommendedOptionKey: plan.recommendedOptionKey,
          approvedOptionKey: plan.approvedOptionKey,
          summary: plan.summary,
          narrativeSource: plan.narrativeSource,
          isPartial: plan.isPartial,
          options: plan.options.map((o) => ({ ...o, advantages: o.advantages.split('\n').filter(Boolean), limitations: o.limitations.split('\n').filter(Boolean) })),
        }
      : null,
    approvals: plan?.approvals ?? [],
    actions: plan?.actions ?? [],
    recoveryStatus: { total: plan?.actions.length ?? 0, completed: plan?.actions.filter((a) => a.status === 'COMPLETED').length ?? 0 },
    costComparison: { estimatedCost: approved?.estimatedCost ?? null, estimatedBasis: 'ESTIMATE' as const, actualCost: detail.actualCost, actualBasis: 'ACTUAL' as const },
  };
}
