import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EstimateTag, PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { AffectedPoTable, CostLinesTable, ProductionImpactTables, WarehouseTable } from '../components/investigation/DetailTables';
import { ApprovalHistory } from '../components/recovery/ApprovalHistory';
import { StatusStepper } from '../components/recovery/ActionTracker';
import { Button, buttonClasses } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiCard } from '../components/ui/KpiCard';
import { SkeletonRows } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatCurrency, formatDate, formatDateTime } from '../lib/format';
import { useImpactReport } from '../lib/queries';
import type { ImpactReport } from '../lib/types';

/** Actual minus estimate; null until both are known. */
export function costVariance(estimated: number | null, actual: number | null): number | null {
  return estimated === null || actual === null ? null : actual - estimated;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title} className="print:border-slate-300">
      {children}
    </Card>
  );
}

function CostComparison({ report }: { report: ImpactReport }) {
  const { estimatedCost, actualCost } = report.costComparison;
  const variance = costVariance(estimatedCost, actualCost);
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <KpiCard label="Estimated cost" value={formatCurrency(estimatedCost)} tag={<EstimateTag formula="Approved option estimate based on sample assumptions" />} hint="Approved recovery option" />
      <KpiCard label="Actual cost" value={formatCurrency(actualCost)} tag={<StatusBadge value="ACTUAL" />} hint={actualCost === null ? 'Recorded when the disruption is closed' : 'Recorded at closure'} />
      <KpiCard
        label="Variance"
        value={variance === null ? '—' : `${variance > 0 ? '+' : ''}${formatCurrency(variance)}`}
        tone={variance !== null && variance > 0 ? 'warning' : 'default'}
        hint="Actual − estimate"
      />
    </div>
  );
}

function ReportBody({ report }: { report: ImpactReport }) {
  const d = report.disruption;
  const rec = report.recommendation;
  const recommended = rec?.options.find((o) => o.key === rec.recommendedOptionKey);
  const approved = rec?.options.find((o) => o.key === rec.approvedOptionKey);
  return (
    <div className="space-y-6">
      <p className="text-xs font-medium text-amber-800">{report.label}. Amounts marked ESTIMATE use sample assumptions; ACTUAL amounts come from records.</p>
      <Section title="Original disruption">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Type">
            <StatusBadge value={d.type} />
          </Fact>
          <Fact label="Reason">{d.reason}</Fact>
          <Fact label="Delay">{d.delayDays} days</Fact>
          <Fact label="Dates">
            {formatDate(d.originalExpectedDate)} → {formatDate(d.newExpectedDate)}
          </Fact>
          <Fact label="Supplier">{report.supplier ? `${report.supplier.name} (${report.supplier.country})` : '—'}</Fact>
          <Fact label="Material">
            {report.material.code} · {report.material.name}
          </Fact>
          <Fact label="Detected">{formatDateTime(d.createdAt)}</Fact>
          <Fact label="Closed">{formatDateTime(d.closedAt)}</Fact>
          {d.shipment && (
            <Fact label="Shipment">
              {d.shipment.shipmentNo} · {d.shipment.carrier} ({d.shipment.mode}) → {d.shipment.destination}
            </Fact>
          )}
          {d.parserSource && (
            <Fact label="Message parsed by">
              <StatusBadge value={d.parserSource} label={d.parserSource === 'AI' ? 'AI parser' : 'Deterministic fallback'} />
            </Fact>
          )}
        </dl>
        {d.rawMessage && <pre className="mt-4 whitespace-pre-wrap rounded bg-slate-50 p-2 font-mono text-xs text-slate-700">{d.rawMessage}</pre>}
      </Section>
      <Section title="Affected purchase orders">
        <AffectedPoTable rows={report.affectedPurchaseOrders} />
      </Section>
      <Section title="Inventory exposure">{report.inventoryExposure ? <WarehouseTable data={report.inventoryExposure} /> : <EmptyState title="Inventory analysis not available" />}</Section>
      <Section title="Production impact">
        {report.productionImpact ? (
          <ProductionImpactTables orders={report.productionImpact.productionOrders} customers={report.productionImpact.customerOrdersAtRisk} />
        ) : (
          <EmptyState title="Production analysis not available" />
        )}
      </Section>
      <Section title="Financial impact">{report.financialImpact ? <CostLinesTable lines={report.financialImpact.costLines} /> : <EmptyState title="Financial analysis not available" />}</Section>
      <Section title="Recommended action">
        {rec ? (
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={rec.status} />
              {rec.narrativeSource === 'AI' ? <StatusBadge value="AI" label="Narrative: AI" /> : <StatusBadge value="FALLBACK" label="Generated without AI (fallback)" />}
              {rec.isPartial && <StatusBadge value="PARTIAL" label="Partial report" />}
            </div>
            <p className="text-slate-700">{rec.summary}</p>
            {recommended && (
              <p>
                Recommended: <strong>Option {recommended.key}</strong> {recommended.title} · {formatCurrency(recommended.estimatedCost)} <EstimateTag formula={recommended.costFormula} />
              </p>
            )}
            <p>Approved: {approved ? <strong>{`Option ${approved.key} ${approved.title}`}</strong> : 'not yet approved'}</p>
          </div>
        ) : (
          <EmptyState title="No recovery plan" />
        )}
      </Section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title="Approval history">
          <ApprovalHistory approvals={report.approvals} />
        </Section>
        <Section title={`Recovery status (${report.recoveryStatus.completed}/${report.recoveryStatus.total} actions complete)`}>
          {report.actions.length === 0 ? (
            <EmptyState title="No recovery actions" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {report.actions.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    {a.sequence}. {a.title} <span className="text-xs text-slate-500">({a.ownerDepartment})</span>
                  </span>
                  <StatusStepper status={a.status} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <Section title="Actual vs estimated">
        <CostComparison report={report} />
        {d.finalOutcome && <p className="mt-4 text-sm text-slate-700">Final outcome: {d.finalOutcome}</p>}
      </Section>
    </div>
  );
}

export function ReportPage() {
  const { disruptionId = '' } = useParams();
  const query = useImpactReport(disruptionId);
  const report = query.data;
  return (
    <>
      <PageHeader
        title={report ? `Business impact report · ${report.disruption.reference}` : 'Business impact report'}
        description={report ? `${report.supplier?.name ?? '—'} · ${report.material.code}` : undefined}
        badges={
          report && (
            <>
              <StatusBadge value={report.disruption.severity} />
              <StatusBadge value={report.disruption.status} />
            </>
          )
        }
        actions={
          <>
            {report?.recommendation && (
              <Link to={`/recovery/${report.recommendation.planId}`} className={buttonClasses('secondary')}>
                Recovery plan
              </Link>
            )}
            <Button onClick={() => window.print()} disabled={!report}>
              Print / Download PDF
            </Button>
          </>
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={10} label="Loading report" />} errorTitle="Could not load the report">
        {(data) => <ReportBody report={data} />}
      </QueryView>
    </>
  );
}
