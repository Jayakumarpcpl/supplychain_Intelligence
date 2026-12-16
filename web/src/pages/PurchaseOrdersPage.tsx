import { Link } from 'react-router-dom';
import { PageHeader, SearchInput } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useSearchQuery } from '../hooks/useSearchQuery';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { matchesQuery } from '../lib/investigation';
import { usePurchaseOrders } from '../lib/queries';
import type { PurchaseOrderListItem } from '../lib/types';

export function purchaseOrderValue(po: PurchaseOrderListItem): number {
  return po.items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0);
}

const columns: Column<PurchaseOrderListItem>[] = [
  { key: 'po', header: 'PO', sortValue: (p) => p.poNumber, render: (p) => <span className="font-medium">{p.poNumber}</span> },
  {
    key: 'supplier',
    header: 'Supplier',
    sortValue: (p) => p.supplierName,
    render: (p) => (
      <Link to={`/suppliers/${p.supplierId}`} className="text-blue-700 hover:underline">
        {p.supplierName}
      </Link>
    ),
  },
  { key: 'status', header: 'Status', sortValue: (p) => p.status, render: (p) => <StatusBadge value={p.status} /> },
  { key: 'priority', header: 'Priority', sortValue: (p) => p.priority, render: (p) => <StatusBadge value={p.priority} /> },
  {
    key: 'items',
    header: 'Items',
    render: (p) => (
      <ul className="text-xs">
        {p.items.map((i) => (
          <li key={i.materialCode}>
            {i.materialCode}: {formatNumber(i.receivedQty)}/{formatNumber(i.qty)} received
          </li>
        ))}
      </ul>
    ),
  },
  { key: 'value', header: 'Value', align: 'right', sortValue: purchaseOrderValue, render: (p) => formatCurrency(purchaseOrderValue(p)) },
  { key: 'expected', header: 'Expected', sortValue: (p) => p.expectedDate, render: (p) => formatDate(p.expectedDate) },
  {
    key: 'delay',
    header: 'Delay',
    sortValue: (p) => p.delay?.delayDays ?? 0,
    render: (p) =>
      p.delay ? (
        <div className="text-xs">
          <p className="font-medium text-red-700">
            +{p.delay.delayDays} d → {formatDate(p.delay.newExpectedDate)}
          </p>
          <Link to={`/disruptions/${p.delay.disruptionId}/investigation`} className="text-blue-700 hover:underline">
            {p.delay.reference}
          </Link>
        </div>
      ) : (
        <span className="text-xs text-slate-400">On schedule</span>
      ),
  },
];

export function PurchaseOrdersPage() {
  const query = usePurchaseOrders();
  const [q, setQ] = useSearchQuery();
  return (
    <>
      <PageHeader title="Purchase orders" description="Read-only view from the (simulated) ERP. Agents never create or change purchase orders." actions={<SearchInput value={q} onChange={setQ} placeholder="Search POs, suppliers, materials" />} />
      <Card title="Purchase orders" subtitle={query.data?.label} bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No purchase orders">
          {(data) => (
            <DataTable
              caption="Purchase orders"
              columns={columns}
              rows={data.items.filter((p) => matchesQuery(p, q, (r) => [r.poNumber, r.supplierName, r.status, r.delay?.reference, ...r.items.map((i) => i.materialCode)]))}
              rowKey={(p) => p.id}
              rowClassName={(p) => (p.delay ? 'bg-red-50/50' : undefined)}
              emptyTitle="No purchase orders match the search"
            />
          )}
        </QueryView>
      </Card>
    </>
  );
}
