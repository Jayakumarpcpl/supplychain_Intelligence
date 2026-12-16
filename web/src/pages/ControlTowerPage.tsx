import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { DisruptionFiltersBar } from '../components/dashboard/DisruptionFiltersBar';
import { SimulateButton } from '../components/simulate/SimulateDialog';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { facilityOptionsFromInvestigations, uniqueOptions } from '../lib/investigation';
import { useDisruptions, useInvestigations, useSuppliers } from '../lib/queries';
import type { DisruptionFilters, DisruptionListItem } from '../lib/types';

const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 } as const;

export const disruptionColumns: Column<DisruptionListItem>[] = [
  {
    key: 'reference',
    header: 'Disruption',
    sortValue: (d) => d.reference,
    render: (d) => (
      <div>
        <Link to={`/disruptions/${d.id}/investigation`} className="whitespace-nowrap font-medium text-blue-700 hover:underline">
          {d.reference}
        </Link>
        <p className="text-xs text-slate-500">
          {d.delayDays}-day delay · new date {formatDate(d.newExpectedDate)}
        </p>
      </div>
    ),
  },
  { key: 'severity', header: 'Severity', sortValue: (d) => SEVERITY_RANK[d.severity], render: (d) => <StatusBadge value={d.severity} /> },
  {
    key: 'type',
    header: 'Type',
    sortValue: (d) => d.type,
    render: (d) => (
      <div className="space-y-1">
        <StatusBadge value={d.type} />
        {d.shipmentNo && <p className="text-xs text-slate-500">{d.shipmentNo}</p>}
      </div>
    ),
  },
  { key: 'supplier', header: 'Supplier', sortValue: (d) => d.supplier?.name, render: (d) => d.supplier?.name ?? '—' },
  { key: 'material', header: 'Material', sortValue: (d) => d.material.code, render: (d) => <span title={d.material.name}>{d.material.code}</span> },
  {
    key: 'pos',
    header: 'Affected POs',
    sortValue: (d) => d.affectedPurchaseOrders.length,
    render: (d) => (d.affectedPurchaseOrders.length > 0 ? d.affectedPurchaseOrders.join(', ') : '—'),
  },
  {
    key: 'warehouse',
    header: 'Warehouse availability',
    sortValue: (d) => d.warehouseAvailability?.shortfallQty,
    render: (d) =>
      d.warehouseAvailability ? (
        <div className="text-xs">
          <p>{formatNumber(d.warehouseAvailability.totalAvailable)} available</p>
          <p className={d.warehouseAvailability.shortfallQty > 0 ? 'font-medium text-red-700' : 'text-slate-500'}>
            Shortfall {formatNumber(d.warehouseAvailability.shortfallQty)} · gap {formatNumber(d.warehouseAvailability.maxCoverageGapDays, 1)} d
          </p>
        </div>
      ) : (
        <span className="text-xs text-slate-400">Pending analysis</span>
      ),
  },
  {
    key: 'production',
    header: 'Production impact',
    sortValue: (d) => d.productionImpact?.impactedOrders,
    render: (d) =>
      d.productionImpact ? (
        <div className="text-xs">
          <p>{d.productionImpact.impactedOrders} order(s) impacted</p>
          <p className="text-slate-500">
            {d.productionImpact.customerOrdersAtRisk} customer order(s) · {formatCurrency(d.productionImpact.valueAtRisk)}
          </p>
        </div>
      ) : (
        <span className="text-xs text-slate-400">Pending analysis</span>
      ),
  },
  {
    key: 'recovery',
    header: 'Recovery progress',
    sortValue: (d) => d.recoveryProgress.planStatus,
    render: (d) =>
      d.recoveryProgress.planId ? (
        <div className="space-y-1">
          <Link to={`/recovery/${d.recoveryProgress.planId}`} className="block">
            <StatusBadge value={d.recoveryProgress.planStatus ?? 'PENDING'} />
          </Link>
          {d.recoveryProgress.total > 0 && <ProgressBar value={d.recoveryProgress.completed} max={d.recoveryProgress.total} label={`Recovery actions for ${d.reference}`} />}
        </div>
      ) : (
        <StatusBadge value={d.investigationStatus} label={d.investigationStatus === 'RUNNING' ? 'Investigating' : undefined} />
      ),
  },
];

export function ControlTowerPage() {
  const { can } = useAuth();
  const [filters, setFilters] = useState<DisruptionFilters>({});
  const query = useDisruptions(filters);
  const all = useDisruptions({ status: 'all' });
  const suppliers = useSuppliers();

  const allIds = useMemo(() => (all.data?.items ?? []).slice(0, 20).map((d) => d.id), [all.data]);
  const investigations = useInvestigations(allIds);
  const facilityOptions = facilityOptionsFromInvestigations(investigations.map((q) => q.data));
  const supplierOptions = uniqueOptions(suppliers.data?.items ?? [], (s) => ({ value: s.id, label: s.name }));
  const materialOptions = uniqueOptions(all.data?.items ?? [], (d) => ({ value: d.material.id, label: d.material.code }));

  return (
    <>
      <PageHeader
        title="Control tower"
        description="Active supplier and transport disruptions with their downstream impact."
        badges={<StatusBadge value="SIMULATED" label="Simulated demo data" tone="amber" />}
        actions={
          can('disruptions:simulate') && (
            <>
              <SimulateButton kind="supplier" />
              <SimulateButton kind="transport" variant="secondary" />
            </>
          )
        }
      />
      <div className="space-y-6">
        <Card>
          <DisruptionFiltersBar value={filters} onChange={setFilters} suppliers={supplierOptions} materials={materialOptions} facilities={facilityOptions} />
        </Card>
        <Card title="Disruptions" subtitle={query.data ? `${query.data.items.length} result(s) · ${query.data.label}` : undefined} bodyClassName="">
          <QueryView
            query={query}
            isEmpty={(d) => d.items.length === 0}
            emptyTitle={Object.keys(filters).length > 0 ? 'No disruptions match the filters' : 'No active disruptions'}
            emptyMessage={can('disruptions:simulate') ? 'Use "Simulate supplier delay" to create a simulated disruption.' : 'All clear. New disruptions appear here.'}
          >
            {(data) => (
              <DataTable
                caption="Disruptions"
                columns={disruptionColumns}
                rows={data.items}
                rowKey={(d) => d.id}
                initialSort={{ key: 'severity', direction: 'desc' }}
                rowClassName={(d) => (d.severity === 'CRITICAL' ? 'bg-red-50/40' : undefined)}
              />
            )}
          </QueryView>
        </Card>
      </div>
    </>
  );
}
