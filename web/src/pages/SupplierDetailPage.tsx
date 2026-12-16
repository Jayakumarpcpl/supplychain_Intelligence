import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { buttonClasses } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { SkeletonRows } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatCurrency, formatDate, formatDateTime, formatNumber, formatPercent } from '../lib/format';
import { useSupplier } from '../lib/queries';
import type { SupplierDetail } from '../lib/types';

type MaterialRow = SupplierDetail['materials'][number];
type PoRow = SupplierDetail['purchaseOrders'][number];
type DisruptionRow = SupplierDetail['disruptions'][number];

const materialColumns: Column<MaterialRow>[] = [
  { key: 'code', header: 'Material', sortValue: (m) => m.material.code, render: (m) => `${m.material.code} · ${m.material.name}` },
  { key: 'price', header: 'Unit price', align: 'right', sortValue: (m) => m.unitPrice, render: (m) => formatCurrency(m.unitPrice) },
  { key: 'lead', header: 'Lead time', align: 'right', sortValue: (m) => m.leadTimeDays, render: (m) => `${m.leadTimeDays} d` },
  { key: 'qty', header: 'Available qty', align: 'right', sortValue: (m) => m.availableQty, render: (m) => formatNumber(m.availableQty) },
  { key: 'compatible', header: 'Compatible', render: (m) => (m.compatible ? 'Yes' : 'No') },
];

const poColumns: Column<PoRow>[] = [
  { key: 'po', header: 'PO', sortValue: (p) => p.poNumber, render: (p) => <Link to={`/purchase-orders?q=${p.poNumber}`} className="text-blue-700 hover:underline">{p.poNumber}</Link> },
  { key: 'status', header: 'Status', render: (p) => <StatusBadge value={p.status} /> },
  { key: 'priority', header: 'Priority', render: (p) => <StatusBadge value={p.priority} /> },
  { key: 'items', header: 'Items', wrap: true, render: (p) => p.items.map((i) => `${i.material.code} × ${formatNumber(i.qty)}`).join(', ') },
  { key: 'expected', header: 'Expected', sortValue: (p) => p.expectedDate, render: (p) => formatDate(p.expectedDate) },
];

const disruptionColumns: Column<DisruptionRow>[] = [
  { key: 'ref', header: 'Disruption', render: (d) => <Link to={`/disruptions/${d.id}/investigation`} className="text-blue-700 hover:underline">{d.reference}</Link> },
  { key: 'severity', header: 'Severity', render: (d) => <StatusBadge value={d.severity} /> },
  { key: 'status', header: 'Status', render: (d) => <StatusBadge value={d.status} /> },
  { key: 'delay', header: 'Delay', align: 'right', render: (d) => `${d.delayDays} d` },
  { key: 'created', header: 'Created', render: (d) => formatDateTime(d.createdAt) },
];

function SupplierView({ s }: { s: SupplierDetail }) {
  return (
    <div className="space-y-6">
      <Card title="Profile" subtitle={s.label}>
        <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Code', s.code],
            ['Country', s.country],
            ['Certification', s.certification],
            ['On-time rate', formatPercent(s.onTimeRate)],
            ['Quality', `${formatNumber(s.qualityRating, 1)} / 5`],
            ['Avg lead time', `${s.avgLeadTimeDays} days`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="text-sm font-medium text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Materials supplied" bodyClassName="">
        <DataTable caption="Materials" columns={materialColumns} rows={s.materials} rowKey={(m) => m.id} emptyTitle="No materials" />
      </Card>
      <Card title="Purchase orders" bodyClassName="">
        <DataTable caption="Purchase orders" columns={poColumns} rows={s.purchaseOrders} rowKey={(p) => p.id} emptyTitle="No purchase orders" />
      </Card>
      <Card title="Disruptions" bodyClassName="">
        <DataTable caption="Disruptions" columns={disruptionColumns} rows={s.disruptions} rowKey={(d) => d.id} emptyTitle="No disruptions for this supplier" />
      </Card>
    </div>
  );
}

export function SupplierDetailPage() {
  const { id = '' } = useParams();
  const query = useSupplier(id);
  return (
    <>
      <PageHeader
        title={query.data?.name ?? 'Supplier'}
        badges={query.data && <StatusBadge value={query.data.approvalStatus} />}
        actions={
          <Link to="/suppliers" className={buttonClasses('ghost')}>
            ← All suppliers
          </Link>
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={6} label="Loading supplier" />} errorTitle="Could not load the supplier">
        {(data) => <SupplierView s={data} />}
      </QueryView>
    </>
  );
}
