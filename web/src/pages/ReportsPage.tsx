import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatDateTime } from '../lib/format';
import { useDisruptions } from '../lib/queries';
import type { DisruptionListItem } from '../lib/types';

const columns: Column<DisruptionListItem>[] = [
  {
    key: 'reference',
    header: 'Disruption',
    sortValue: (d) => d.reference,
    render: (d) => (
      <Link to={`/reports/${d.id}`} className="font-medium text-blue-700 hover:underline">
        {d.reference}
      </Link>
    ),
  },
  { key: 'type', header: 'Type', render: (d) => <StatusBadge value={d.type} /> },
  { key: 'severity', header: 'Severity', sortValue: (d) => d.severity, render: (d) => <StatusBadge value={d.severity} /> },
  { key: 'status', header: 'Status', sortValue: (d) => d.status, render: (d) => <StatusBadge value={d.status} /> },
  { key: 'supplier', header: 'Supplier', sortValue: (d) => d.supplier?.name, render: (d) => d.supplier?.name ?? '—' },
  { key: 'material', header: 'Material', render: (d) => d.material.code },
  { key: 'created', header: 'Created', sortValue: (d) => d.createdAt, render: (d) => formatDateTime(d.createdAt) },
];

export function ReportsPage() {
  const query = useDisruptions({ status: 'all' });
  return (
    <>
      <PageHeader title="Business impact reports" description="One report per disruption: impact, decisions, recovery status and actual vs estimated cost." />
      <Card title="Disruptions" subtitle={query.data?.label} bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No disruptions yet">
          {(data) => <DataTable caption="Reports" columns={columns} rows={data.items} rowKey={(d) => d.id} initialSort={{ key: 'created', direction: 'desc' }} />}
        </QueryView>
      </Card>
    </>
  );
}
