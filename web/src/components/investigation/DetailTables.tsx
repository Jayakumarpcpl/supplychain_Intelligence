import { formatCurrency, formatDate, formatNumber, formatPercent } from '../../lib/format';
import type {
  AlternativeSupplier,
  AffectedPurchaseOrder,
  CostLine,
  CustomerOrderAtRisk,
  InventoryIntelligenceData,
  ProductionOrderImpact,
  WarehousePosition,
} from '../../lib/types';
import { DataTable, type Column } from '../ui/DataTable';
import { StatusBadge } from '../ui/StatusBadge';

const poColumns: Column<AffectedPurchaseOrder>[] = [
  { key: 'po', header: 'PO', sortValue: (p) => p.poNumber, render: (p) => <span className="font-medium">{p.poNumber}</span> },
  { key: 'supplier', header: 'Supplier', sortValue: (p) => p.supplierName, render: (p) => p.supplierName },
  { key: 'status', header: 'Status', render: (p) => <StatusBadge value={p.status} /> },
  { key: 'priority', header: 'Priority', sortValue: (p) => p.priority, render: (p) => <StatusBadge value={p.priority} /> },
  { key: 'remaining', header: 'Remaining qty', align: 'right', sortValue: (p) => p.remainingQty, render: (p) => formatNumber(p.remainingQty) },
  { key: 'price', header: 'Unit price', align: 'right', sortValue: (p) => p.unitPrice, render: (p) => formatCurrency(p.unitPrice) },
  { key: 'expected', header: 'Expected', sortValue: (p) => p.expectedDate, render: (p) => formatDate(p.expectedDate) },
  { key: 'new', header: 'New date', sortValue: (p) => p.newExpectedDate, render: (p) => <span className="font-medium text-red-700">{formatDate(p.newExpectedDate)}</span> },
];

export function AffectedPoTable({ rows }: { rows: AffectedPurchaseOrder[] }) {
  return <DataTable caption="Affected purchase orders" columns={poColumns} rows={rows} rowKey={(p) => p.purchaseOrderId} emptyTitle="No open purchase orders affected" />;
}

/** Rows that need attention: cover shorter than the delay or a shortfall. */
export function isWarehouseAtRisk(w: WarehousePosition): boolean {
  return w.belowDelay || w.shortfallQty > 0;
}

function warehouseColumns(formulas: Record<string, string>): Column<WarehousePosition>[] {
  return [
    {
      key: 'code',
      header: 'Warehouse',
      sortValue: (w) => w.code,
      render: (w) => (
        <div>
          <p className="font-medium">{w.code}</p>
          <p className="text-xs text-slate-500">{w.facilityCode ?? 'Distribution hub'}</p>
        </div>
      ),
    },
    { key: 'available', header: <span title={formulas.availableQty}>Available</span>, align: 'right', sortValue: (w) => w.availableQty, render: (w) => formatNumber(w.availableQty) },
    { key: 'daily', header: 'Daily use', align: 'right', sortValue: (w) => w.avgDailyConsumption, render: (w) => formatNumber(w.avgDailyConsumption, 1) },
    {
      key: 'cover',
      header: <span title={formulas.daysOfCover}>Days of cover</span>,
      align: 'right',
      sortValue: (w) => w.daysOfCover,
      render: (w) => <span className={w.belowDelay ? 'font-semibold text-red-700' : ''}>{w.daysOfCover === null ? 'No usage' : formatNumber(w.daysOfCover, 1)}</span>,
    },
    { key: 'stockout', header: <span title={formulas.stockoutDate}>Stockout</span>, sortValue: (w) => w.stockoutDate, render: (w) => formatDate(w.stockoutDate) },
    { key: 'incoming', header: 'On-time incoming', align: 'right', sortValue: (w) => w.incomingOnTimeQty, render: (w) => formatNumber(w.incomingOnTimeQty) },
    { key: 'required', header: 'Required', align: 'right', sortValue: (w) => w.requiredQty, render: (w) => formatNumber(w.requiredQty) },
    {
      key: 'shortfall',
      header: <span title={formulas.shortfallQty}>Shortfall</span>,
      align: 'right',
      sortValue: (w) => w.shortfallQty,
      render: (w) => <span className={w.shortfallQty > 0 ? 'font-semibold text-red-700' : 'text-slate-500'}>{formatNumber(w.shortfallQty)}</span>,
    },
    { key: 'surplus', header: 'Surplus', align: 'right', sortValue: (w) => w.surplusQty, render: (w) => formatNumber(w.surplusQty) },
  ];
}

export function WarehouseTable({ data }: { data: InventoryIntelligenceData }) {
  return (
    <div className="space-y-2">
      <DataTable
        caption="Inventory per warehouse"
        columns={warehouseColumns(data.formulas)}
        rows={data.warehouses}
        rowKey={(w) => w.warehouseId}
        rowClassName={(w) => (isWarehouseAtRisk(w) ? 'bg-red-50' : undefined)}
        rowTitle={(w) => (isWarehouseAtRisk(w) ? `Cover is shorter than the ${data.exposureDays}-day exposure window` : undefined)}
      />
      <p className="text-xs text-slate-500">
        Exposure window {data.exposureDays} days · need-by {formatDate(data.needByDate)} · rows highlighted where cover is below the delay or a shortfall exists.
        {data.transferCandidates.length > 0 &&
          ` Transfer candidates: ${data.transferCandidates.map((t) => `${t.qty} from ${t.fromWarehouseCode} to ${t.toWarehouseCode}`).join('; ')}.`}
      </p>
    </div>
  );
}

const productionColumns: Column<ProductionOrderImpact>[] = [
  { key: 'order', header: 'Production order', sortValue: (p) => p.orderNo, render: (p) => <span className="font-medium">{p.orderNo}</span> },
  { key: 'facility', header: 'Facility / line', sortValue: (p) => p.facilityCode, render: (p) => `${p.facilityCode} · ${p.productionLine}` },
  { key: 'product', header: 'Product', render: (p) => p.productCode },
  { key: 'required', header: 'Required qty', align: 'right', sortValue: (p) => p.requiredQty, render: (p) => formatNumber(p.requiredQty) },
  { key: 'due', header: 'Due', sortValue: (p) => p.dueDate, render: (p) => formatDate(p.dueDate) },
  { key: 'priority', header: 'Priority', render: (p) => <StatusBadge value={p.priority} /> },
  {
    key: 'impact',
    header: 'Impact',
    sortValue: (p) => p.potentialDelayDays,
    render: (p) => (p.impacted ? <StatusBadge value="AT_RISK" label={`+${formatNumber(p.potentialDelayDays, 1)} days`} /> : <StatusBadge value="ON_TRACK" />),
  },
];

const customerColumns: Column<CustomerOrderAtRisk>[] = [
  { key: 'order', header: 'Customer order', sortValue: (c) => c.orderNo, render: (c) => <span className="font-medium">{c.orderNo}</span> },
  { key: 'customer', header: 'Customer', sortValue: (c) => c.customerName, render: (c) => c.customerName },
  { key: 'priority', header: 'Priority', render: (c) => <StatusBadge value={c.priority} /> },
  { key: 'value', header: 'Order value', align: 'right', sortValue: (c) => c.orderValue, render: (c) => formatCurrency(c.orderValue) },
  { key: 'commit', header: 'Commitment', sortValue: (c) => c.commitmentDate, render: (c) => formatDate(c.commitmentDate) },
  { key: 'projected', header: 'Projected', render: (c) => <span className="text-red-700">{formatDate(c.projectedCompletionDate)}</span> },
  { key: 'via', header: 'Via', render: (c) => c.productionOrderNo },
];

export function ProductionImpactTables({ orders, customers }: { orders: ProductionOrderImpact[]; customers: CustomerOrderAtRisk[] }) {
  return (
    <div className="space-y-4">
      <DataTable caption="Production orders" columns={productionColumns} rows={orders} rowKey={(p) => p.productionOrderId} rowClassName={(p) => (p.impacted ? 'bg-orange-50/60' : undefined)} emptyTitle="No production orders use this material" />
      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Customer commitments at risk</h4>
        <DataTable caption="Customer commitments at risk" columns={customerColumns} rows={customers} rowKey={(c) => c.orderNo} emptyTitle="No customer commitments at risk" />
      </div>
    </div>
  );
}

const alternativeColumns: Column<AlternativeSupplier>[] = [
  {
    key: 'supplier',
    header: 'Supplier',
    wrap: true,
    sortValue: (a) => a.rank ?? 99,
    render: (a) => (
      <div>
        <p className="font-medium">
          {a.rank !== null && <span className="mr-1 text-slate-500">#{a.rank}</span>}
          {a.supplierName}
        </p>
        <p className="text-xs">{a.country}</p>
        {!a.eligible && a.ineligibleReason && <p className="text-xs italic">Not eligible: {a.ineligibleReason}</p>}
      </div>
    ),
  },
  { key: 'compatible', header: 'Compatibility', render: (a) => (a.compatible ? 'Compatible' : 'Not compatible') },
  { key: 'qty', header: 'Available qty', align: 'right', sortValue: (a) => a.availableQty, render: (a) => formatNumber(a.availableQty) },
  { key: 'price', header: 'Unit price', align: 'right', sortValue: (a) => a.unitPrice, render: (a) => formatCurrency(a.unitPrice) },
  { key: 'lead', header: 'Lead time', align: 'right', sortValue: (a) => a.leadTimeDays, render: (a) => `${a.leadTimeDays} d` },
  { key: 'onTime', header: 'On-time', align: 'right', sortValue: (a) => a.onTimeRate, render: (a) => formatPercent(a.onTimeRate) },
  { key: 'cert', header: 'Certification', render: (a) => a.certification },
  { key: 'approval', header: 'Approval', render: (a) => <StatusBadge value={a.approvalStatus} /> },
  {
    key: 'feasible',
    header: 'Feasible',
    render: (a) => <span title={a.feasibilityNotes.join(' ')}>{a.eligible ? (a.feasible ? 'Yes' : 'Too late') : '—'}</span>,
  },
];

export function AlternativesTable({ rows, recommendedSupplierId }: { rows: AlternativeSupplier[]; recommendedSupplierId: string | null }) {
  return (
    <DataTable
      caption="Alternative suppliers"
      columns={alternativeColumns}
      rows={rows}
      rowKey={(a) => a.supplierId}
      initialSort={{ key: 'supplier', direction: 'asc' }}
      rowClassName={(a) => (!a.eligible ? 'text-slate-400 bg-slate-50 [&_td]:text-slate-400' : a.supplierId === recommendedSupplierId ? 'bg-blue-50/60' : undefined)}
      rowTitle={(a) => (!a.eligible ? (a.ineligibleReason ?? 'Not eligible') : a.supplierId === recommendedSupplierId ? 'Best ranked alternative' : undefined)}
      emptyTitle="No alternative suppliers registered for this material"
    />
  );
}

function inputsText(inputs: CostLine['inputs']): string {
  return Object.entries(inputs)
    .map(([k, v]) => `${k} = ${v ?? 'n/a'}`)
    .join(', ');
}

const costColumns: Column<CostLine>[] = [
  { key: 'label', header: 'Impact line', render: (l) => <span className={l.key === 'totalEstimatedExposure' ? 'font-semibold' : ''}>{l.label}</span> },
  {
    key: 'value',
    header: 'Amount',
    align: 'right',
    render: (l) => (
      <span title={l.formula} className={`cursor-help underline decoration-dotted underline-offset-2 ${l.key === 'totalEstimatedExposure' ? 'font-semibold' : ''}`}>
        {formatCurrency(l.value)}
      </span>
    ),
  },
  { key: 'basis', header: 'Basis', render: (l) => <StatusBadge value={l.basis} title={`${l.basis}: ${l.formula}`} /> },
  {
    key: 'formula',
    header: 'Formula',
    wrap: true,
    className: 'hidden md:table-cell',
    render: (l) => (
      <span className="font-mono text-xs text-slate-500" title={inputsText(l.inputs) || undefined}>
        {l.formula}
      </span>
    ),
  },
];

export function CostLinesTable({ lines }: { lines: CostLine[] }) {
  return (
    <DataTable
      caption="Financial impact"
      columns={costColumns}
      rows={lines}
      rowKey={(l) => l.key}
      rowTitle={(l) => `${l.basis}: ${l.formula}`}
      rowClassName={(l) => (l.key === 'totalEstimatedExposure' ? 'bg-slate-50' : undefined)}
      emptyTitle="No financial impact calculated"
    />
  );
}
