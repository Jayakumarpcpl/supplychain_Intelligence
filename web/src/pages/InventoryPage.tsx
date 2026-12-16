import { PageHeader, SearchInput } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useSearchQuery } from '../hooks/useSearchQuery';
import { formatDate, formatNumber } from '../lib/format';
import { matchesQuery } from '../lib/investigation';
import { useInventory } from '../lib/queries';
import type { InventoryListItem } from '../lib/types';

const columns: Column<InventoryListItem>[] = [
  {
    key: 'material',
    header: 'Material',
    sortValue: (i) => i.materialCode,
    render: (i) => (
      <div>
        <p className="font-medium">{i.materialCode}</p>
        <p className="text-xs text-slate-500">{i.materialName}</p>
      </div>
    ),
  },
  { key: 'warehouse', header: 'Warehouse', sortValue: (i) => i.warehouseCode, render: (i) => <span title={i.warehouseName}>{i.warehouseCode}</span> },
  { key: 'current', header: 'On hand', align: 'right', sortValue: (i) => i.currentQty, render: (i) => formatNumber(i.currentQty) },
  { key: 'reserved', header: 'Reserved', align: 'right', sortValue: (i) => i.reservedQty, render: (i) => formatNumber(i.reservedQty) },
  { key: 'available', header: 'Available', align: 'right', sortValue: (i) => i.availableQty, render: (i) => <span className="font-medium">{formatNumber(i.availableQty)}</span> },
  { key: 'reorder', header: 'Reorder at', align: 'right', sortValue: (i) => i.reorderThreshold, render: (i) => formatNumber(i.reorderThreshold) },
  { key: 'daily', header: 'Daily use', align: 'right', sortValue: (i) => i.avgDailyConsumption, render: (i) => formatNumber(i.avgDailyConsumption, 1) },
  {
    key: 'cover',
    header: 'Days remaining',
    align: 'right',
    sortValue: (i) => i.daysOfCover,
    render: (i) => <span className={i.daysOfCover !== null && i.daysOfCover < 7 ? 'font-semibold text-red-700' : ''}>{i.daysOfCover === null ? 'No usage' : formatNumber(i.daysOfCover, 1)}</span>,
  },
  { key: 'stockout', header: 'Stockout', sortValue: (i) => i.stockoutDate, render: (i) => formatDate(i.stockoutDate) },
  { key: 'flag', header: 'Status', sortValue: (i) => i.belowReorder, render: (i) => (i.belowReorder ? <StatusBadge value="BELOW_REORDER" label="Below reorder" tone="orange" /> : <StatusBadge value="OK" label="OK" tone="green" />) },
];

export function InventoryPage() {
  const query = useInventory();
  const [q, setQ] = useSearchQuery();
  return (
    <>
      <PageHeader title="Inventory" description="Stock per warehouse with days remaining at the average daily consumption." actions={<SearchInput value={q} onChange={setQ} placeholder="Search material or warehouse" />} />
      <Card title="Inventory positions" subtitle={query.data?.label} bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No inventory records">
          {(data) => (
            <DataTable
              caption="Inventory"
              columns={columns}
              rows={data.items.filter((i) => matchesQuery(i, q, (r) => [r.materialCode, r.materialName, r.warehouseCode, r.warehouseName]))}
              rowKey={(i) => i.id}
              rowClassName={(i) => (i.belowReorder ? 'bg-orange-50/60' : undefined)}
              emptyTitle="No inventory matches the search"
            />
          )}
        </QueryView>
      </Card>
    </>
  );
}
