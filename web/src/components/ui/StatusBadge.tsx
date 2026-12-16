import { humanize } from '../../lib/format';

export type BadgeTone = 'red' | 'orange' | 'amber' | 'blue' | 'green' | 'slate' | 'indigo' | 'teal';

const TONE_BY_VALUE: Record<string, BadgeTone> = {
  CRITICAL: 'red',
  FAILED: 'red',
  REJECTED: 'red',
  HIGH: 'orange',
  AT_RISK: 'orange',
  DELAYED: 'orange',
  MEDIUM: 'amber',
  PENDING_APPROVAL: 'amber',
  MODIFICATION_REQUESTED: 'amber',
  MODIFY: 'amber',
  PARTIAL: 'amber',
  ESTIMATE: 'amber',
  RUNNING: 'blue',
  IN_PROGRESS: 'blue',
  INVESTIGATING: 'blue',
  IN_RECOVERY: 'blue',
  OPEN: 'blue',
  IN_TRANSIT: 'blue',
  AI: 'blue',
  COMPLETED: 'green',
  APPROVED: 'green',
  CLOSED: 'green',
  ON_TRACK: 'green',
  DELIVERED: 'green',
  RECEIVED: 'green',
  SUPPLIER_DELAY: 'indigo',
  TRANSPORT_DELAY: 'teal',
};

const LABELS: Record<string, string> = {
  SUPPLIER_DELAY: 'Supplier',
  TRANSPORT_DELAY: 'Transport',
  ESTIMATE: 'ESTIMATE',
  ACTUAL: 'ACTUAL',
  AI: 'AI',
  FALLBACK: 'Fallback',
  MODIFY: 'Modification requested',
};

const CLASSES: Record<BadgeTone, string> = {
  red: 'bg-red-50 text-red-800 ring-red-200',
  orange: 'bg-orange-50 text-orange-800 ring-orange-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  blue: 'bg-blue-50 text-blue-800 ring-blue-200',
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  indigo: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
  teal: 'bg-teal-50 text-teal-800 ring-teal-200',
};

/** Consistent colour for any severity / status / basis value across the app. */
export function badgeTone(value: string): BadgeTone {
  return TONE_BY_VALUE[value] ?? 'slate';
}

export function badgeLabel(value: string): string {
  return LABELS[value] ?? humanize(value);
}

export interface StatusBadgeProps {
  value: string;
  label?: string;
  title?: string;
  tone?: BadgeTone;
}

export function StatusBadge({ value, label, title, tone }: StatusBadgeProps) {
  const resolved = tone ?? badgeTone(value);
  return (
    <span
      title={title}
      data-tone={resolved}
      className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${CLASSES[resolved]} ${title ? 'cursor-help' : ''}`}
    >
      {label ?? badgeLabel(value)}
    </span>
  );
}
