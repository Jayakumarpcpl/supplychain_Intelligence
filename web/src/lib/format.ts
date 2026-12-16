const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

const EMPTY = '—';

export function formatCurrency(value: number | null | undefined): string {
  return value === null || value === undefined ? EMPTY : usd.format(value);
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return EMPTY;
  return value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** 0.94 -> "94%". */
export function formatPercent(rate: number | null | undefined): string {
  return rate === null || rate === undefined ? EMPTY : `${Math.round(rate * 100)}%`;
}

function toDate(value: string): Date | null {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00.000Z`) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "2026-12-22" or an ISO timestamp -> "22 Dec 2026" (calendar date, UTC). */
export function formatDate(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const date = toDate(value);
  return date ? dateFmt.format(date) : value;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const date = toDate(value);
  return date ? dateTimeFmt.format(date) : value;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return EMPTY;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** "PENDING_APPROVAL" -> "Pending approval". */
export function humanize(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "SupplierMonitoringAgent" -> "Supplier Monitoring Agent". */
export function agentLabel(name: string): string {
  return name.replace(/([a-z])([A-Z])/g, '$1 $2');
}
