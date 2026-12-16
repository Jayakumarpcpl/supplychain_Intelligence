import { useState } from 'react';
import { PageHeader, inputClass } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { Card } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { formatDateTime } from '../lib/format';
import { useAuditLogs } from '../lib/queries';
import type { AuditFilters, AuditLogEntry } from '../lib/types';

/** Compact one-line rendering of the JSON details column. */
export function detailsText(details: unknown): string {
  if (details === null || details === undefined) return '';
  if (typeof details !== 'object') return String(details);
  return Object.entries(details as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

const columns: Column<AuditLogEntry>[] = [
  { key: 'time', header: 'Time', sortValue: (a) => a.createdAt, render: (a) => <span className="whitespace-nowrap">{formatDateTime(a.createdAt)}</span> },
  { key: 'action', header: 'Action', sortValue: (a) => a.action, render: (a) => <span className="font-mono text-xs">{a.action}</span> },
  { key: 'entity', header: 'Entity', sortValue: (a) => a.entityType, render: (a) => <span title={a.entityId ?? undefined}>{a.entityType}</span> },
  { key: 'user', header: 'User', sortValue: (a) => a.user?.email, render: (a) => (a.user ? `${a.user.name} (${a.user.role})` : <span className="text-slate-400">System</span>) },
  { key: 'details', header: 'Details', wrap: true, render: (a) => <span className="line-clamp-2 max-w-md text-xs text-slate-600" title={detailsText(a.details)}>{detailsText(a.details)}</span> },
  { key: 'ip', header: 'IP', className: 'hidden md:table-cell', render: (a) => <span className="text-xs text-slate-500">{a.ipAddress ?? '—'}</span> },
];

export function AuditLogPage() {
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [limit, setLimit] = useState(100);
  const filters: AuditFilters = { action: action.trim() || undefined, entityType: entityType.trim() || undefined, limit };
  const query = useAuditLogs(filters);
  return (
    <>
      <PageHeader title="Audit log" description="Every state change, login and permission denial (Administrator only)." />
      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="audit-action" className="block text-xs font-medium text-slate-600">
              Action (exact)
            </label>
            <input id="audit-action" value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. RECOVERY_PLAN_APPROVED" className={`${inputClass} mt-1`} />
          </div>
          <div>
            <label htmlFor="audit-entity" className="block text-xs font-medium text-slate-600">
              Entity type (exact)
            </label>
            <input id="audit-entity" value={entityType} onChange={(e) => setEntityType(e.target.value)} placeholder="e.g. RecoveryPlan" className={`${inputClass} mt-1`} />
          </div>
          <div>
            <label htmlFor="audit-limit" className="block text-xs font-medium text-slate-600">
              Rows
            </label>
            <select id="audit-limit" value={limit} onChange={(e) => setLimit(Number(e.target.value))} className={`${inputClass} mt-1`}>
              {[50, 100, 250, 500].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>
      <Card title="Entries" className="mt-6" bodyClassName="">
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyTitle="No audit entries match">
          {(data) => <DataTable caption="Audit log" columns={columns} rows={data.items} rowKey={(a) => a.id} rowClassName={(a) => (a.action === 'PERMISSION_DENIED' ? 'bg-red-50/50' : undefined)} />}
        </QueryView>
      </Card>
    </>
  );
}
