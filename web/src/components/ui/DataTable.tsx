import { useMemo, useState, type ReactNode } from 'react';
import { EmptyState } from './EmptyState';

export type SortDirection = 'asc' | 'desc';
export type SortValue = string | number | boolean | null | undefined;

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: T) => SortValue;
  align?: 'left' | 'right' | 'center';
  className?: string;
  /** Allow long text to wrap (cells are single-line by default for readability). */
  wrap?: boolean;
}

export interface SortState {
  key: string;
  direction: SortDirection;
}

function compare(a: SortValue, b: SortValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/** Stable sort; null/undefined always sort last. */
export function sortRows<T>(rows: readonly T[], sortValue: (row: T) => SortValue, direction: SortDirection): T[] {
  const factor = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: sortValue(row) }))
    .sort((x, y) => {
      const xEmpty = x.value === null || x.value === undefined;
      const yEmpty = y.value === null || y.value === undefined;
      if (xEmpty || yEmpty) return xEmpty === yEmpty ? x.index - y.index : xEmpty ? 1 : -1;
      return compare(x.value, y.value) * factor || x.index - y.index;
    })
    .map((x) => x.row);
}

export function nextSort(current: SortState | null, key: string): SortState {
  return current?.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' };
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  initialSort?: SortState;
  rowClassName?: (row: T) => string | undefined;
  rowTitle?: (row: T) => string | undefined;
  caption?: string;
  emptyTitle?: string;
  emptyMessage?: string;
}

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

export function DataTable<T>({ columns, rows, rowKey, initialSort, rowClassName, rowTitle, caption, emptyTitle = 'No records', emptyMessage }: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);
  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === sort?.key);
    return column?.sortValue && sort ? sortRows(rows, column.sortValue, sort.direction) : [...rows];
  }, [columns, rows, sort]);

  if (rows.length === 0) return <EmptyState title={emptyTitle} message={emptyMessage} />;

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50">
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined;
              return (
                <th key={c.key} scope="col" aria-sort={ariaSort} className={`whitespace-nowrap px-4 py-2 text-xs font-semibold text-slate-600 ${ALIGN[c.align ?? 'left']} ${c.className ?? ''}`}>
                  {c.sortValue ? (
                    <button type="button" className="inline-flex items-center gap-1 hover:text-slate-900 print:pointer-events-none" onClick={() => setSort((s) => nextSort(s, c.key))}>
                      {c.header}
                      <span aria-hidden="true" className={`print:hidden ${active ? 'text-blue-700' : 'text-slate-300'}`}>
                        {active && sort.direction === 'desc' ? '▼' : '▲'}
                      </span>
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)} title={rowTitle?.(row)} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50 ${rowClassName?.(row) ?? ''}`}>
              {columns.map((c) => (
                <td key={c.key} className={`px-4 py-2 align-top text-slate-800 ${c.wrap ? 'min-w-48' : 'whitespace-nowrap'} ${ALIGN[c.align ?? 'left']} ${c.align === 'right' ? 'tabular-nums' : ''} ${c.className ?? ''}`}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
