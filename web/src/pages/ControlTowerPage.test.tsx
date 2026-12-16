import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { disruptionItem } from '../test/fixtures';
import { jsonResponse, meResponse, mockFetch, renderWithProviders } from '../test/utils';
import { setFilter } from '../components/dashboard/DisruptionFiltersBar';
import { ControlTowerPage } from './ControlTowerPage';

const suppliers = { label: 'Simulated demo data', items: [{ id: 's1', name: 'Voltix Electronics' }] };
const transport = { ...disruptionItem, id: 'd2', reference: 'DSR-2026-0001', type: 'TRANSPORT_DELAY' as const, severity: 'HIGH' as const, shipmentNo: 'SHP-2041', warehouseAvailability: null, productionImpact: null };

function routes(role: 'PROCUREMENT' | 'EXECUTIVE', items = [disruptionItem, transport]) {
  return {
    '/api/auth/me': meResponse(role),
    '/api/suppliers': suppliers,
    '/api/disruptions': (url: URL) => jsonResponse({ label: 'Simulated demo data', items: url.searchParams.get('severity') === 'LOW' ? [] : items }),
    '/api/disruptions/d1/investigation': { steps: [] },
  };
}

describe('setFilter', () => {
  it('sets values and removes blank ones', () => {
    expect(setFilter({}, 'severity', 'HIGH')).toEqual({ severity: 'HIGH' });
    expect(setFilter({ severity: 'HIGH', from: '2026-12-01' }, 'severity', '')).toEqual({ from: '2026-12-01' });
  });
});

describe('ControlTowerPage', () => {
  it('lists active disruptions with type badge, impact and recovery progress, sorted by severity', async () => {
    mockFetch(routes('PROCUREMENT'));
    renderWithProviders(<ControlTowerPage />, { role: 'PROCUREMENT' });
    const table = await screen.findByRole('table', { name: 'Disruptions' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('DSR-2026-0002');
    expect(rows[0]).toHaveTextContent('Critical');
    expect(rows[0]).toHaveTextContent('Supplier');
    expect(rows[0]).toHaveTextContent('Shortfall 2,000');
    expect(rows[1]).toHaveTextContent('Transport');
    expect(rows[1]).toHaveTextContent('SHP-2041');
    expect(rows[1]).toHaveTextContent('Pending analysis');
    expect(within(table).getByRole('link', { name: 'DSR-2026-0002' })).toHaveAttribute('href', '/disruptions/d1/investigation');
    expect(await screen.findByRole('button', { name: 'Simulate supplier delay' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simulate transport delay' })).toBeInTheDocument();
  });

  it('hides the simulate buttons for roles without permission', async () => {
    mockFetch(routes('EXECUTIVE'));
    renderWithProviders(<ControlTowerPage />, { role: 'EXECUTIVE' });
    await screen.findByRole('table', { name: 'Disruptions' });
    await waitFor(() => expect(screen.getByText(/All clear|result/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Simulate/ })).toBeNull();
  });

  it('sends filters to the API and shows the filtered empty state', async () => {
    const fetchMock = mockFetch(routes('PROCUREMENT'));
    renderWithProviders(<ControlTowerPage />, { role: 'PROCUREMENT' });
    await screen.findByRole('table', { name: 'Disruptions' });
    fireEvent.change(screen.getByLabelText('Severity'), { target: { value: 'LOW' } });
    expect(await screen.findByText('No disruptions match the filters')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/disruptions?severity=LOW')).toBe(true);
  });

  it('shows an error state when the API fails', async () => {
    mockFetch({ ...routes('PROCUREMENT'), '/api/disruptions': () => jsonResponse({ error: 'Internal server error' }, 500) });
    renderWithProviders(<ControlTowerPage />, { role: 'PROCUREMENT' });
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
