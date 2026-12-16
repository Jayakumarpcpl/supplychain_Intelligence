import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { formatCurrency, formatDate, formatNumber } from '../../lib/format';
import type { AgentDataMap, AgentName, AgentOutput, InvestigationStep } from '../../lib/types';
import { EstimateTag } from '../PageHeader';
import { StatusBadge } from '../ui/StatusBadge';
import { AffectedPoTable, AlternativesTable, CostLinesTable, ProductionImpactTables, WarehouseTable } from './DetailTables';

function outputOf<K extends AgentName>(step: InvestigationStep, _name: K): AgentOutput<AgentDataMap[K]> {
  void _name;
  return step.output as AgentOutput<AgentDataMap[K]>;
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

/** Agent-specific detail view of a completed step (tables, cost lines, options). */
export function StepDetails({ step, planId }: { step: InvestigationStep; planId: string | null }) {
  if (step.status !== 'COMPLETED' || !step.output) return null;
  switch (step.agentName) {
    case 'SupplierMonitoringAgent': {
      const d = outputOf(step, 'SupplierMonitoringAgent').data;
      return (
        <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Fact label="Event type" value={<StatusBadge value={d.kind} />} />
          <Fact label="Supplier" value={d.supplierName} />
          <Fact label="Material" value={`${d.materialCode} · ${d.materialName}`} />
          <Fact label="Delay" value={`${d.delayDays} days`} />
          <Fact label="Original date" value={formatDate(d.originalExpectedDate)} />
          <Fact label="New expected date" value={formatDate(d.newExpectedDate)} />
          <Fact label="Reason" value={d.reason} />
          <Fact label="Parsed by" value={<StatusBadge value={d.parserSource} label={d.parserSource === 'AI' ? 'AI parser' : 'Deterministic fallback'} />} />
          {d.shipmentNo && <Fact label="Shipment" value={`${d.shipmentNo} → ${d.destinationWarehouseCode ?? '—'}`} />}
          {d.poNumber && <Fact label="Purchase order" value={d.poNumber} />}
        </dl>
      );
    }
    case 'PurchaseOrderAnalysisAgent': {
      const d = outputOf(step, 'PurchaseOrderAnalysisAgent').data;
      return (
        <div className="space-y-2">
          <AffectedPoTable rows={d.affectedPurchaseOrders} />
          <p className="text-xs text-slate-500" title={d.delayedOrderValueFormula}>
            {formatNumber(d.totalDelayedQty)} units delayed · delayed order value {formatCurrency(d.delayedOrderValue)} <StatusBadge value="ACTUAL" title={d.delayedOrderValueFormula} />
          </p>
        </div>
      );
    }
    case 'InventoryIntelligenceAgent':
      return <WarehouseTable data={outputOf(step, 'InventoryIntelligenceAgent').data} />;
    case 'ProductionImpactAgent': {
      const d = outputOf(step, 'ProductionImpactAgent').data;
      return (
        <div className="space-y-2">
          <ProductionImpactTables orders={d.productionOrders} customers={d.customerOrdersAtRisk} />
          <p className="text-xs text-slate-500">
            <span title={d.lineDaysLostFormula}>Line-days lost: {formatNumber(d.lineDaysLost, 1)}</span> ·{' '}
            <span title={d.customerExposureFormula}>Customer value at risk {formatCurrency(d.totalValueAtRisk)}</span>
            {d.highPriorityAtRisk && <span className="ml-2 font-medium text-red-700">High-priority customer at risk</span>}
          </p>
        </div>
      );
    }
    case 'AlternativeSupplierAgent': {
      const d = outputOf(step, 'AlternativeSupplierAgent').data;
      return (
        <div className="space-y-2">
          <AlternativesTable rows={d.alternatives} recommendedSupplierId={d.recommendedSupplierId} />
          <p className="text-xs text-slate-500">
            Required {formatNumber(d.requiredQty)} units by {formatDate(d.needByDate)} · ranking: <span className="font-mono">{d.rankingFormula}</span> · ineligible suppliers are greyed out.
          </p>
        </div>
      );
    }
    case 'RiskFinancialAgent': {
      const d = outputOf(step, 'RiskFinancialAgent').data;
      return (
        <div className="space-y-2">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            Severity <StatusBadge value={d.severity} title={d.severityRule} /> <span className="text-xs text-slate-500">{d.severityRule}</span>
          </p>
          <CostLinesTable lines={d.costLines} />
          <p className="text-xs text-slate-500">Hover an amount to see its formula. ACTUAL = from purchase order records; ESTIMATE = uses sample cost assumptions.</p>
        </div>
      );
    }
    case 'ResponseCoordinationAgent': {
      const d = outputOf(step, 'ResponseCoordinationAgent').data;
      return (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">{d.narrativeSummary}</p>
          <p className="flex items-center gap-2 text-xs text-slate-500">
            Narrative: {d.narrativeSource === 'AI' ? <StatusBadge value="AI" /> : <StatusBadge value="FALLBACK" label="Generated without AI (fallback)" title={d.narrativeFallbackReason ?? undefined} />}
          </p>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {d.options.map((o) => (
              <li key={o.key} className={`rounded-md border p-2 text-sm ${o.recommended ? 'border-blue-400 bg-blue-50/50' : 'border-slate-200'} ${o.feasible ? '' : 'opacity-70'}`}>
                <p className="font-medium text-slate-900">
                  {o.key}. {o.title}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  {formatCurrency(o.estimatedCost)} <EstimateTag formula={o.costFormula} /> · {formatNumber(o.timeToRecoverDays, 1)} d
                </p>
                <div className="mt-1 flex gap-2">
                  {o.recommended && <StatusBadge value="RECOMMENDED" label="AI-recommended" tone="blue" />}
                  {!o.feasible && <StatusBadge value="INFEASIBLE" label="Not feasible" tone="slate" />}
                </div>
              </li>
            ))}
          </ul>
          {planId && (
            <Link to={`/recovery/${planId}`} className="inline-block text-sm font-medium text-blue-700 hover:underline">
              Review options in the recovery plan →
            </Link>
          )}
        </div>
      );
    }
  }
}
