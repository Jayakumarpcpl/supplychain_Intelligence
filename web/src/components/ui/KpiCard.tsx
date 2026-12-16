import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type KpiTone = 'default' | 'danger' | 'warning';

export interface KpiCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tag?: ReactNode;
  tone?: KpiTone;
  to?: string;
  title?: string;
}

const TONES: Record<KpiTone, string> = {
  default: 'border-slate-200',
  warning: 'border-amber-300',
  danger: 'border-red-300',
};

const VALUE_TONES: Record<KpiTone, string> = {
  default: 'text-slate-900',
  warning: 'text-amber-800',
  danger: 'text-red-700',
};

export function KpiCard({ label, value, hint, tag, tone = 'default', to, title }: KpiCardProps) {
  const body = (
    <div className={`h-full rounded-lg border bg-white p-4 shadow-sm ${TONES[tone]} ${to ? 'hover:border-blue-400' : ''}`} title={title}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {tag}
      </div>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${VALUE_TONES[tone]}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return to ? (
    <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
      {body}
    </Link>
  ) : (
    body
  );
}
