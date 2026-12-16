import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { disruptionDetail, investigationView } from '../test/fixtures';
import { meResponse, mockFetch, renderWithProviders, sseResponse } from '../test/utils';
import { InvestigationPage } from './InvestigationPage';

function routes(view = investigationView(3)) {
  return {
    '/api/auth/me': meResponse('PROCUREMENT'),
    '/api/disruptions/d1': disruptionDetail,
    '/api/disruptions/d1/investigation': view,
    '/api/disruptions/d1/investigation/stream': () => sseResponse(`event: snapshot\ndata: ${JSON.stringify(view)}\n\n`),
  };
}

describe('InvestigationPage', () => {
  it('renders one timeline node per agent with live status and progress', async () => {
    mockFetch(routes());
    renderWithProviders(<InvestigationPage />, { role: 'PROCUREMENT', route: '/disruptions/d1/investigation', path: '/disruptions/:id/investigation' });
    const timeline = await screen.findByRole('list', { name: 'Agent steps' });
    const nodes = timeline.querySelectorAll(':scope > li');
    expect(nodes).toHaveLength(7);
    expect([...nodes].map((n) => n.getAttribute('data-tone'))).toEqual(['success', 'success', 'success', 'running', 'pending', 'pending', 'pending']);
    expect(screen.getByText('Supplier Monitoring Agent')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Agent steps completed' })).toHaveAttribute('aria-valuenow', '3');
    expect(await screen.findByRole('button', { name: 'Re-run investigation' })).toBeDisabled();
    expect(screen.getAllByRole('link', { name: 'Open recovery plan' })[0]).toHaveAttribute('href', '/recovery/p1');
  });

  it('shows the partial report banner', async () => {
    mockFetch(routes(investigationView(7, { investigationStatus: 'PARTIAL', isPartial: true })));
    renderWithProviders(<InvestigationPage />, { role: 'PROCUREMENT', route: '/disruptions/d1/investigation', path: '/disruptions/:id/investigation' });
    expect(await screen.findByText('Partial report.')).toBeInTheDocument();
  });

  it('shows the error state when the investigation cannot be loaded', async () => {
    mockFetch({ '/api/auth/me': meResponse('PROCUREMENT') });
    renderWithProviders(<InvestigationPage />, { role: 'PROCUREMENT', route: '/disruptions/zz/investigation', path: '/disruptions/:id/investigation' });
    expect(await screen.findByText('Could not load the investigation')).toBeInTheDocument();
  });
});
