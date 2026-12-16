import { Link } from 'react-router-dom';
import { PageHeader, SearchInput } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useSearchQuery } from '../hooks/useSearchQuery';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { matchesQuery } from '../lib/investigation';
import { useProductionOrders } from '../lib/queries';
import type { ProductionOrderListItem } from '../lib/types';

const columns: Column<ProductionOrderListItem>[] = [
  { key: 'order', header: 'Order', sortValue: (p) => p.orderNo, render: (p) => <span className="font-medium">{p.orderNo}</span> },
  { key: 'facility', header: 'Facility / line', sortValue: (p) => p.facilityCode, render: (p) => `${p.facilityCode} · ${p.productionLine}` },
  { key: 'product', header: 'Product', sortValue: (p) => p.productCode, render: (p) => `${p.productCode} × ${formatNumber(p.qty)}` },
  { key: 'materials', header: 'Materials', render: (p) => <span className="text-xs">{p.materials.map((m) => m.materialCode).join(', ')}</span> },
  { key: 'dates', header: 'Start → due', sortValue: (p) => p.dueDate, render: (p) => `${formatDate(p.startDate)} → ${formatDate(p.dueDate)}` },
  { key: 'priority', header: 'Priority', sortValue: (p) => p.priority, render: (p) => <StatusBadge value={p.priority} /> },
  {
    key: 'customers',
    header: 'Customer orders',
    render: (p) => (
      <ul className="text-xs">
        {p.customerOrders.map((c) => (
          <li key={c.orderNo}>
            {c.orderNo} {c.customerName} · {formatCurrency(c.orderValue)} · {formatDate(c.commitmentDate)}
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: 'risk',
    header: 'Risk status',
    sortValue: (p) => p.riskStatus,
    render: (p) => (
      <div className="space-y-1">
        <StatusBadge value={p.riskStatus} />
        {p.risk && (
          <p className="text-xs">
            +{formatNumber(p.risk.potentialDelayDays, 1)} d ·{' '}
            <Link to={`/disruptions/${p.risk.disruptionId}/investigation`} className="text-blue-700 hover:underline">
              {p.risk.reference}
            </Link>
          </p>
        )}
      </div>
    ),
  },
];

export function ProductionPage() {
  const query = useProductionOrders();
  const [q, setQ] = useSearchQuery();
  return (
    <>
      <PageHeader title="Production" description="Production orders and customer commitments with their risk status." actions={<SearchInput value={q} onChange={setQ} placeholder="Search orders, facilities, customers" />} />
      <Card title="Production orders" subtitle={query.data?.label} bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No production orders">
          {(data) => (
            <DataTable
              caption="Production orders"
              columns={columns}
              rows={data.items.filter((p) =>
                matchesQuery(p, q, (r) => [r.orderNo, r.facilityCode, r.productCode, r.productionLine, ...r.materials.map((m) => m.materialCode), ...r.customerOrders.flatMap((c) => [c.orderNo, c.customerName])]),
              )}
              rowKey={(p) => p.id}
              initialSort={{ key: 'risk', direction: 'asc' }}
              rowClassName={(p) => (p.riskStatus === 'AT_RISK' ? 'bg-orange-50/60' : undefined)}
              emptyTitle="No production orders match the search"
            />
          )}
        </QueryView>
      </Card>
    </>
  );
}
