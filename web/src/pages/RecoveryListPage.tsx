import { Link } from 'react-router-dom';
import { EstimateTag, PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatCurrency, formatDateTime } from '../lib/format';
import { useRecoveryPlans } from '../lib/queries';
import type { RecoveryPlanListItem } from '../lib/types';

const columns: Column<RecoveryPlanListItem>[] = [
  {
    key: 'disruption',
    header: 'Disruption',
    sortValue: (p) => p.disruption.reference,
    render: (p) => (
      <div>
        <Link to={`/recovery/${p.id}`} className="font-medium text-blue-700 hover:underline">
          {p.disruption.reference}
        </Link>
        <p className="text-xs text-slate-500">
          {p.disruption.supplierName ?? '—'} · {p.disruption.materialCode}
        </p>
      </div>
    ),
  },
  { key: 'severity', header: 'Severity', sortValue: (p) => p.disruption.severity, render: (p) => <StatusBadge value={p.disruption.severity} /> },
  { key: 'status', header: 'Plan status', sortValue: (p) => p.status, render: (p) => <StatusBadge value={p.status} /> },
  {
    key: 'recommended',
    header: 'Recommended option',
    render: (p) =>
      p.recommendedOption ? (
        <div>
          <p>
            {p.recommendedOptionKey}. {p.recommendedOption.title}
          </p>
          <p className="flex items-center gap-1 text-xs text-slate-500">
            {formatCurrency(p.recommendedOption.estimatedCost)} <EstimateTag />
          </p>
        </div>
      ) : (
        '—'
      ),
  },
  { key: 'approved', header: 'Approved', render: (p) => p.approvedOptionKey ?? '—' },
  {
    key: 'source',
    header: 'Narrative',
    render: (p) => <StatusBadge value={p.narrativeSource} label={p.narrativeSource === 'AI' ? 'AI' : 'Fallback'} />,
  },
  {
    key: 'progress',
    header: 'Actions',
    sortValue: (p) => (p.actionsTotal ? p.actionsCompleted / p.actionsTotal : -1),
    render: (p) => (p.actionsTotal > 0 ? <ProgressBar value={p.actionsCompleted} max={p.actionsTotal} label={`Actions for ${p.disruption.reference}`} /> : '—'),
  },
  { key: 'created', header: 'Created', sortValue: (p) => p.createdAt, render: (p) => formatDateTime(p.createdAt) },
];

export function RecoveryListPage() {
  const query = useRecoveryPlans();
  return (
    <>
      <PageHeader title="Recovery & approval center" description="Agent-recommended recovery plans awaiting decisions, and the actions in progress." />
      <Card title="Recovery plans" subtitle={query.data?.label} bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No recovery plans" emptyMessage="A plan is created when an investigation completes.">
          {(data) => <DataTable caption="Recovery plans" columns={columns} rows={data.items} rowKey={(p) => p.id} initialSort={{ key: 'created', direction: 'desc' }} />}
        </QueryView>
      </Card>
    </>
  );
}
