import type { ReactNode } from 'react';
import { StatusBadge } from './ui/StatusBadge';

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  badges?: ReactNode;
}

export function PageHeader({ title, description, actions, badges }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          {badges}
        </div>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

/** Label for any number that is an estimate (sample assumptions), with the formula on hover. */
export function EstimateTag({ formula }: { formula?: string }) {
  return <StatusBadge value="ESTIMATE" title={formula ? `ESTIMATE: ${formula}` : 'ESTIMATE based on sample assumptions'} />;
}

export function SearchInput({ value, onChange, placeholder = 'Search…', label = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  return (
    <input
      type="search"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-10 w-full max-w-xs rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
    />
  );
}

export const inputClass =
  'h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600';
