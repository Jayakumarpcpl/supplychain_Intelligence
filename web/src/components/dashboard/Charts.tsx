import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatPercent } from '../../lib/format';
import type { DashboardSummary, Severity } from '../../lib/types';
import { EmptyState } from '../ui/EmptyState';

export const SEVERITY_COLORS: Record<Severity, string> = {
  LOW: '#64748b',
  MEDIUM: '#d97706',
  HIGH: '#ea580c',
  CRITICAL: '#b91c1c',
};

const AXIS = { fontSize: 12, fill: '#475569' };

export function RiskDistributionChart({ data }: { data: DashboardSummary['riskDistribution'] }) {
  if (data.every((d) => d.count === 0)) return <EmptyState title="No active risks" message="Active disruptions appear here by severity." />;
  return (
    <div className="h-56" role="img" aria-label={`Risk distribution: ${data.map((d) => `${d.severity} ${d.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="severity" tick={AXIS} />
          <YAxis allowDecimals={false} tick={AXIS} />
          <Tooltip />
          <Bar dataKey="count" name="Active disruptions" radius={[4, 4, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.severity} fill={SEVERITY_COLORS[d.severity]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SupplierPerformanceChart({ data }: { data: DashboardSummary['supplierPerformance'] }) {
  if (data.length === 0) return <EmptyState title="No suppliers" />;
  const rows = data.map((d) => ({ name: d.supplierName, onTime: Math.round(d.onTimeRate * 100), status: d.approvalStatus }));
  return (
    <div style={{ height: Math.max(200, rows.length * 28) }} role="img" aria-label="Supplier on-time delivery performance">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} unit="%" tick={AXIS} />
          <YAxis type="category" dataKey="name" width={150} tick={AXIS} />
          <Tooltip formatter={(v) => formatPercent(Number(v) / 100)} />
          <Bar dataKey="onTime" name="On-time rate" radius={[0, 4, 4, 0]}>
            {rows.map((r) => (
              <Cell key={r.name} fill={r.onTime < 85 ? '#d97706' : '#1d4ed8'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DisruptionTimelineChart({ data }: { data: DashboardSummary['disruptionTimeline'] }) {
  if (data.length === 0) return <EmptyState title="No disruptions yet" message="Simulate a supplier or transport delay to start." />;
  const rows = data.map((d) => ({ ...d, label: formatDate(d.date) }));
  return (
    <div className="h-56" role="img" aria-label="Disruptions over time">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={AXIS} />
          <YAxis allowDecimals={false} tick={AXIS} />
          <Tooltip />
          <Line type="monotone" dataKey="count" name="Disruptions" stroke="#1d4ed8" strokeWidth={2} dot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
