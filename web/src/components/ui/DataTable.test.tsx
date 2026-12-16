import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DataTable, nextSort, sortRows, type Column } from './DataTable';

interface Row {
  id: string;
  name: string;
  qty: number | null;
}

const rows: Row[] = [
  { id: '1', name: 'Bravo', qty: 20 },
  { id: '2', name: 'alpha', qty: null },
  { id: '3', name: 'Charlie', qty: 5 },
];

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', sortValue: (r) => r.name, render: (r) => r.name },
  { key: 'qty', header: 'Qty', align: 'right', sortValue: (r) => r.qty, render: (r) => r.qty ?? '—' },
  { key: 'note', header: 'Note', render: () => 'n' },
];

const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]?.textContent);

describe('sortRows', () => {
  it('sorts numbers and strings (case-insensitive) and keeps nulls last', () => {
    expect(sortRows(rows, (r) => r.qty, 'asc').map((r) => r.id)).toEqual(['3', '1', '2']);
    expect(sortRows(rows, (r) => r.qty, 'desc').map((r) => r.id)).toEqual(['1', '3', '2']);
    expect(sortRows(rows, (r) => r.name, 'asc').map((r) => r.name)).toEqual(['alpha', 'Bravo', 'Charlie']);
  });

  it('does not mutate the input', () => {
    const copy = [...rows];
    sortRows(rows, (r) => r.name, 'desc');
    expect(rows).toEqual(copy);
  });
});

describe('nextSort', () => {
  it('starts ascending and toggles on the same column', () => {
    expect(nextSort(null, 'a')).toEqual({ key: 'a', direction: 'asc' });
    expect(nextSort({ key: 'a', direction: 'asc' }, 'a')).toEqual({ key: 'a', direction: 'desc' });
    expect(nextSort({ key: 'a', direction: 'desc' }, 'b')).toEqual({ key: 'b', direction: 'asc' });
  });
});

describe('DataTable', () => {
  it('sorts when a sortable header is clicked and exposes aria-sort', () => {
    render(<DataTable caption="Test" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    expect(names()).toEqual(['Bravo', 'alpha', 'Charlie']);
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(names()).toEqual(['alpha', 'Bravo', 'Charlie']);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(names()).toEqual(['Charlie', 'Bravo', 'alpha']);
    expect(screen.queryByRole('button', { name: 'Note' })).toBeNull();
  });

  it('applies the initial sort and row classes', () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} initialSort={{ key: 'qty', direction: 'desc' }} rowClassName={(r) => (r.qty === null ? 'missing' : undefined)} />);
    expect(names()).toEqual(['Bravo', 'Charlie', 'alpha']);
    expect(screen.getAllByRole('row')[3]).toHaveClass('missing');
  });

  it('shows the empty state without rows', () => {
    render(<DataTable columns={columns} rows={[]} rowKey={(r) => r.id} emptyTitle="No purchase orders" />);
    expect(screen.getByText('No purchase orders')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
