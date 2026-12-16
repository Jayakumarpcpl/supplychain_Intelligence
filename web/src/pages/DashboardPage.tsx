import { Link } from 'react-router-dom';
import { EstimateTag, PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { DisruptionTimelineChart, RiskDistributionChart, SupplierPerformanceChart } from '../components/dashboard/Charts';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiCard } from '../components/ui/KpiCard';
import { Skeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatCurrency, formatDateTime } from '../lib/format';
import { useDashboard } from '../lib/queries';
import type { DashboardSummary } from '../lib/types';

function DashboardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="Loading dashboard">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </div>
  );
}

function Kpis({ kpis }: { kpis: DashboardSummary['kpis'] }) {
  const exposure = kpis.estimatedFinancialExposure;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label="Active suppliers" value={kpis.activeSuppliers} hint="Approved suppliers" to="/suppliers" />
      <KpiCard label="Purchase orders" value={kpis.totalPurchaseOrders} to="/purchase-orders" />
      <KpiCard label="Active disruptions" value={kpis.activeDisruptions} tone={kpis.activeDisruptions > 0 ? 'warning' : 'default'} to="/control-tower" />
      <KpiCard label="Critical risks" value={kpis.criticalRisks} tone={kpis.criticalRisks > 0 ? 'danger' : 'default'} to="/control-tower" />
      <KpiCard label="Affected production orders" value={kpis.affectedProductionOrders} to="/production" />
      <KpiCard label="Shortage alerts" value={kpis.shortageAlerts} hint="Below reorder threshold" tone={kpis.shortageAlerts > 0 ? 'warning' : 'default'} to="/inventory" />
      <KpiCard
        label="Financial exposure"
        value={formatCurrency(exposure.value)}
        hint={exposure.formula}
        title={`ESTIMATE: ${exposure.formula}`}
        tag={<EstimateTag formula={exposure.formula} />}
      />
      <KpiCard label="Pending approvals" value={kpis.pendingApprovals} tone={kpis.pendingApprovals > 0 ? 'warning' : 'default'} to="/recovery" />
    </div>
  );
}

function CriticalAlerts({ alerts }: { alerts: DashboardSummary['criticalAlerts'] }) {
  if (alerts.length === 0) return <EmptyState title="No critical or high alerts" />;
  return (
    <ul className="divide-y divide-slate-100">
      {alerts.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0">
            <Link to={`/disruptions/${a.id}/investigation`} className="text-sm font-medium text-blue-700 hover:underline">
              {a.reference}
            </Link>
            <p className="text-xs text-slate-600">
              {a.supplierName ?? 'Unknown supplier'} · {a.materialCode} · {a.delayDays}-day delay
            </p>
          </div>
          <div className="flex gap-2">
            <StatusBadge value={a.severity} />
            <StatusBadge value={a.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RecentActivities({ items }: { items: DashboardSummary['recentRecoveryActivities'] }) {
  if (items.length === 0) return <EmptyState title="No recovery activity yet" message="Actions appear after a recovery option is approved." />;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
          <div className="min-w-0">
            <Link to={`/recovery/${a.planId}`} className="text-sm text-slate-900 hover:text-blue-700 hover:underline">
              {a.title}
            </Link>
            <p className="text-xs text-slate-500">
              {a.disruptionReference} · {a.ownerDepartment} · {formatDateTime(a.updatedAt)}
            </p>
          </div>
          <StatusBadge value={a.status} />
        </li>
      ))}
    </ul>
  );
}

export function DashboardPage() {
  const query = useDashboard();
  return (
    <>
      <PageHeader title="Executive dashboard" description="Supply risk across suppliers, inventory and production." badges={<StatusBadge value="SIMULATED" label="Simulated demo data" tone="amber" />} />
      <QueryView query={query} loading={<DashboardSkeleton />} errorTitle="Could not load the dashboard">
        {(data) => (
          <div className="space-y-6">
            <Kpis kpis={data.kpis} />
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Card title="Risk distribution" subtitle="Active disruptions by severity">
                <RiskDistributionChart data={data.riskDistribution} />
              </Card>
              <Card title="Disruption timeline" subtitle="Disruptions created per day" className="xl:col-span-2">
                <DisruptionTimelineChart data={data.disruptionTimeline} />
              </Card>
            </div>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Card title="Supplier on-time performance" subtitle="Share of deliveries on time" className="xl:col-span-2">
                <SupplierPerformanceChart data={data.supplierPerformance} />
              </Card>
              <div className="space-y-6">
                <Card title="Critical alerts" subtitle="Active HIGH and CRITICAL disruptions">
                  <CriticalAlerts alerts={data.criticalAlerts} />
                </Card>
                <Card title="Recent recovery activities">
                  <RecentActivities items={data.recentRecoveryActivities} />
                </Card>
              </div>
            </div>
          </div>
        )}
      </QueryView>
    </>
  );
}
