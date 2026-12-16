import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryView, type QueryViewProps } from './QueryView';

type Query = QueryViewProps<string[]>['query'];

const base: Query = { data: undefined, error: null, isPending: false, isError: false, refetch: vi.fn() };

function view(query: Query) {
  return render(
    <QueryView query={query} isEmpty={(d) => d.length === 0} emptyTitle="No suppliers">
      {(data) => <p>{data.join(',')}</p>}
    </QueryView>,
  );
}

describe('QueryView', () => {
  it('shows loading, error, empty and data states', () => {
    const { unmount } = view({ ...base, isPending: true });
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    unmount();

    const errored = view({ ...base, isError: true, error: new Error('API unreachable') });
    expect(screen.getByRole('alert')).toHaveTextContent('API unreachable');
    errored.unmount();

    const empty = view({ ...base, data: [] });
    expect(screen.getByText('No suppliers')).toBeInTheDocument();
    empty.unmount();

    view({ ...base, data: ['Voltix', 'Sakura'] });
    expect(screen.getByText('Voltix,Sakura')).toBeInTheDocument();
  });
});
