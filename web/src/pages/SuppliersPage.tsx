import { Link } from 'react-router-dom';
import { PageHeader, SearchInput } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useSearchQuery } from '../hooks/useSearchQuery';
import { formatNumber, formatPercent } from '../lib/format';
import { matchesQuery } from '../lib/investigation';
import { useSuppliers } from '../lib/queries';
import type { SupplierListItem } from '../lib/types';

const columns: Column<SupplierListItem>[] = [
  {
    key: 'name',
    header: 'Supplier',
    sortValue: (s) => s.name,
    render: (s) => (
      <div>
        <Link to={`/suppliers/${s.id}`} className="font-medium text-blue-700 hover:underline">
          {s.name}
        </Link>
        <p className="text-xs text-slate-500">
          {s.code} · {s.country}
        </p>
      </div>
    ),
  },
  { key: 'approval', header: 'Approval', sortValue: (s) => s.approvalStatus, render: (s) => <StatusBadge value={s.approvalStatus} /> },
  { key: 'cert', header: 'Certification', render: (s) => s.certification },
  {
    key: 'onTime',
    header: 'On-time rate',
    align: 'right',
    sortValue: (s) => s.onTimeRate,
    render: (s) => <span className={s.onTimeRate < 0.85 ? 'font-medium text-amber-800' : ''}>{formatPercent(s.onTimeRate)}</span>,
  },
  { key: 'quality', header: 'Quality', align: 'right', sortValue: (s) => s.qualityRating, render: (s) => `${formatNumber(s.qualityRating, 1)} / 5` },
  { key: 'lead', header: 'Avg lead time', align: 'right', sortValue: (s) => s.avgLeadTimeDays, render: (s) => `${s.avgLeadTimeDays} d` },
  { key: 'materials', header: 'Materials', align: 'right', sortValue: (s) => s.materialsCount, render: (s) => s.materialsCount },
  { key: 'openPos', header: 'Open POs', align: 'right', sortValue: (s) => s.openPurchaseOrders, render: (s) => s.openPurchaseOrders },
  { key: 'disruptions', header: 'Disruptions', align: 'right', sortValue: (s) => s.disruptionsCount, render: (s) => s.disruptionsCount },
];

export function SuppliersPage() {
  const query = useSuppliers();
  const [q, setQ] = useSearchQuery();
  return (
    <>
      <PageHeader title="Suppliers" description="Supplier master with delivery and quality performance." actions={<SearchInput value={q} onChange={setQ} placeholder="Search suppliers" />} />
      <Card title="Supplier performance" subtitle={query.data?.label} bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No suppliers">
          {(data) => (
            <DataTable
              caption="Suppliers"
              columns={columns}
              rows={data.items.filter((s) => matchesQuery(s, q, (r) => [r.name, r.code, r.country, r.certification]))}
              rowKey={(s) => s.id}
              initialSort={{ key: 'onTime', direction: 'desc' }}
              emptyTitle="No suppliers match the search"
            />
          )}
        </QueryView>
      </Card>
    </>
  );
}
