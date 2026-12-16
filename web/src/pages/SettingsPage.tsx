import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { ResetDemoButton } from '../components/layout/ResetDemoButton';
import { Card } from '../components/ui/Card';
import { DataTable } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatDate, formatNumber } from '../lib/format';
import { useAssumptions } from '../lib/queries';

export function SettingsPage() {
  const { can } = useAuth();
  const query = useAssumptions();
  return (
    <>
      <PageHeader title="Settings & assumptions" description="Sample cost assumptions used for every ESTIMATE in the app." />
      <div className="space-y-6">
        <Card
          title={<span className="flex items-center gap-2">Cost assumptions <StatusBadge value="SAMPLE" label="SAMPLE ASSUMPTIONS" tone="amber" /></span>}
          subtitle={query.data ? `${query.data.organisation} · simulation date ${formatDate(query.data.simulationDate)}` : undefined}
          bodyClassName=""
        >
          <QueryView query={query} isEmpty={(d) => d.settings.length === 0} emptyTitle="No assumptions configured">
            {(data) => (
              <>
                <p className="px-4 pt-4 text-xs text-amber-800">{data.label}</p>
                <DataTable
                  caption="Assumptions"
                  columns={[
                    { key: 'label', header: 'Assumption', sortValue: (s) => s.label, render: (s) => s.label },
                    { key: 'value', header: 'Value', align: 'right', sortValue: (s) => s.value, render: (s) => formatNumber(s.value, 2) },
                    { key: 'unit', header: 'Unit', render: (s) => s.unit },
                    { key: 'sample', header: 'Basis', render: (s) => (s.isSampleAssumption ? <StatusBadge value="ESTIMATE" label="Sample assumption" /> : 'Configured') },
                  ]}
                  rows={data.settings}
                  rowKey={(s) => s.key}
                />
              </>
            )}
          </QueryView>
        </Card>
        {can('demo:reset') && (
          <Card title="Demo data" subtitle="Simulated demo data">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-slate-600">Restore the initial simulated scenario: removes simulated disruptions, plans, approvals and actions. The audit log is preserved.</p>
              <ResetDemoButton size="md" />
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
