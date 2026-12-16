import type { AlternativeSupplierOutput } from '../agents/alternative-supplier.agent';
import type { PurchaseOrderAnalysisOutput } from '../agents/purchase-order-analysis.agent';
import type { ResponseCoordinationOutput } from '../agents/response-coordination.agent';
import type { CostLine, RiskFinancialOutput } from '../agents/risk-financial.agent';
import type { Db } from '../db/client';

/** Persistence of investigation results. All writes are idempotent (upsert / create-if-missing). */
export async function saveAffectedPurchaseOrders(db: Db, disruptionId: string, out: PurchaseOrderAnalysisOutput): Promise<void> {
  for (const po of out.data.affectedPurchaseOrders) {
    await db.affectedPurchaseOrder.upsert({
      where: { disruptionId_purchaseOrderId: { disruptionId, purchaseOrderId: po.purchaseOrderId } },
      create: { disruptionId, purchaseOrderId: po.purchaseOrderId, remainingQty: po.remainingQty },
      update: { remainingQty: po.remainingQty },
    });
  }
}

export async function saveAlternatives(db: Db, disruptionId: string, out: AlternativeSupplierOutput): Promise<void> {
  for (const a of out.data.alternatives) {
    const data = {
      rank: a.rank,
      eligible: a.eligible,
      ineligibleReason: a.ineligibleReason,
      feasible: a.feasible,
      unitPrice: a.unitPrice,
      leadTimeDays: a.leadTimeDays,
      availableQty: a.availableQty,
      totalCost: a.totalCost,
      recommended: a.supplierId === out.data.recommendedSupplierId,
    };
    await db.alternativeSupplierRecommendation.upsert({
      where: { disruptionId_supplierId: { disruptionId, supplierId: a.supplierId } },
      create: { disruptionId, supplierId: a.supplierId, ...data },
      update: data,
    });
  }
}

function line(lines: CostLine[], key: CostLine['key']): CostLine {
  const found = lines.find((l) => l.key === key);
  if (!found) throw new Error(`Missing cost line ${key}`);
  return found;
}

export async function saveRiskAssessment(db: Db, disruptionId: string, out: RiskFinancialOutput): Promise<void> {
  const l = out.data.costLines;
  const field = (key: CostLine['key'], prefix: string) => {
    const c = line(l, key);
    return { [prefix]: c.value, [`${prefix}IsEstimate`]: c.basis === 'ESTIMATE', [`${prefix}Formula`]: c.formula };
  };
  const data = {
    severity: out.data.severity,
    coverageGapDays: out.data.coverageGapDays,
    shortfallQty: out.data.shortfallQty,
    ...field('additionalProcurementCost', 'additionalProcurementCost'),
    ...field('expeditedShippingCost', 'expeditedShippingCost'),
    ...field('downtimeExposure', 'downtimeExposure'),
    ...field('customerExposure', 'customerExposure'),
    ...field('delayedOrderValue', 'delayedOrderValue'),
  } as {
    severity: RiskFinancialOutput['data']['severity'];
    coverageGapDays: number;
    shortfallQty: number;
    additionalProcurementCost: number;
    additionalProcurementCostIsEstimate: boolean;
    additionalProcurementCostFormula: string;
    expeditedShippingCost: number;
    expeditedShippingCostIsEstimate: boolean;
    expeditedShippingCostFormula: string;
    downtimeExposure: number;
    downtimeExposureIsEstimate: boolean;
    downtimeExposureFormula: string;
    customerExposure: number;
    customerExposureIsEstimate: boolean;
    customerExposureFormula: string;
    delayedOrderValue: number;
    delayedOrderValueIsEstimate: boolean;
    delayedOrderValueFormula: string;
  };
  await db.riskAssessment.upsert({ where: { disruptionId }, create: { disruptionId, ...data }, update: data });
  await db.disruption.update({ where: { id: disruptionId }, data: { severity: out.data.severity } });
}

function optionRows(out: ResponseCoordinationOutput) {
  return out.data.options.map((o) => ({
    key: o.key,
    title: o.title,
    description: o.description,
    estimatedCost: o.estimatedCost,
    costFormula: o.costFormula,
    timeToRecoverDays: o.timeToRecoverDays,
    coveredQty: o.coveredQty,
    feasible: o.feasible,
    recommended: o.recommended,
    responsibleDepartment: o.responsibleDepartment,
    advantages: o.advantages.join('\n'),
    limitations: o.limitations.join('\n'),
    rationale: o.rationale,
    proposedActions: { create: o.proposedActions.map((a, i) => ({ sequence: i + 1, title: a.title, ownerDepartment: a.ownerDepartment })) },
  }));
}

const REPLACEABLE = ['PENDING_APPROVAL', 'MODIFICATION_REQUESTED'];

/**
 * Creates the recovery plan (PENDING_APPROVAL). When a re-run produced a new response (`regenerated`), an undecided
 * plan is replaced; an approved or rejected plan is never changed.
 */
export async function saveRecoveryPlan(db: Db, disruptionId: string, out: ResponseCoordinationOutput, isPartial: boolean, regenerated: boolean): Promise<void> {
  const fields = { recommendedOptionKey: out.data.recommendedOptionKey, summary: out.data.narrativeSummary, narrativeSource: out.data.narrativeSource, isPartial };
  const existing = await db.recoveryPlan.findUnique({ where: { disruptionId } });
  if (!existing) {
    await db.recoveryPlan.create({ data: { disruptionId, ...fields, options: { create: optionRows(out) } } });
    return;
  }
  if (!regenerated && existing.isPartial === isPartial) return;
  if (!REPLACEABLE.includes(existing.status)) return;
  await db.$transaction([
    db.recoveryOption.deleteMany({ where: { planId: existing.id } }),
    db.recoveryPlan.update({ where: { id: existing.id }, data: { ...fields, status: 'PENDING_APPROVAL', options: { create: optionRows(out) } } }),
  ]);
}
