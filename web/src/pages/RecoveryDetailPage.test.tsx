import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { planDetail } from '../test/fixtures';
import { meResponse, mockFetch, renderWithProviders } from '../test/utils';
import { canCloseDisruption, defaultOptionKey, optionsSubtitle, RecoveryDetailPage } from './RecoveryDetailPage';

const completedAction = { id: 'a1', sequence: 1, title: 'Transfer', ownerDepartment: 'INVENTORY' as const, status: 'COMPLETED' as const, startedAt: null, completedAt: null, updatedAt: '2026-12-16T15:00:00.000Z', canUpdate: false };

describe('recovery plan helpers', () => {
  it('preselects the recommended option only when feasible', () => {
    expect(defaultOptionKey(planDetail())).toBe('B');
    expect(defaultOptionKey(planDetail({ recommendedOptionKey: 'C' }))).toBeNull();
  });

  it('allows closing only when approved and every action is complete', () => {
    expect(canCloseDisruption(planDetail())).toBe(false);
    expect(canCloseDisruption(planDetail({ status: 'APPROVED', actions: [completedAction] }))).toBe(true);
    expect(canCloseDisruption(planDetail({ status: 'APPROVED', actions: [{ ...completedAction, status: 'IN_PROGRESS' }] }))).toBe(false);
    expect(canCloseDisruption(planDetail({ status: 'APPROVED', actions: [] }))).toBe(false);
  });

  it('describes who can decide', () => {
    expect(optionsSubtitle(planDetail())).toMatch(/Select an option/);
    expect(optionsSubtitle(planDetail({ canDecide: false }))).toMatch(/Read-only/);
    expect(optionsSubtitle(planDetail({ canDecide: false, status: 'APPROVED', approvedOptionKey: 'B' }))).toBe('Decision recorded: option B approved.');
  });
});

describe('RecoveryDetailPage', () => {
  it('shows options side by side with AI-recommended, fallback narrative, ESTIMATE and decision buttons', async () => {
    mockFetch({ '/api/auth/me': meResponse('PROCUREMENT'), '/api/recovery-plans/p1': planDetail() });
    renderWithProviders(<RecoveryDetailPage />, { role: 'PROCUREMENT', route: '/recovery/p1', path: '/recovery/:id' });
    const optionB = await screen.findByRole('article', { name: 'Option B' });
    expect(within(optionB).getByText('AI-recommended')).toBeInTheDocument();
    expect(within(optionB).getByText('ESTIMATE')).toHaveAttribute('title', 'ESTIMATE: qty × rate');
    expect(within(optionB).getByRole('radio')).toBeChecked();
    expect(within(screen.getByRole('article', { name: 'Option C' })).queryByRole('radio')).toBeNull();
    expect(screen.getByText('Generated without AI (fallback)')).toBeInTheDocument();
    expect(screen.getAllByText('No purchase order or external transaction will be executed automatically.').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Approve option B' })).toBeInTheDocument();
  });

  it('is read-only for roles that cannot decide', async () => {
    mockFetch({ '/api/auth/me': meResponse('EXECUTIVE'), '/api/recovery-plans/p1': planDetail({ canDecide: false }) });
    renderWithProviders(<RecoveryDetailPage />, { role: 'EXECUTIVE', route: '/recovery/p1', path: '/recovery/:id' });
    await screen.findByRole('article', { name: 'Option B' });
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: /Approve|Reject|Request modification/ })).toBeNull();
    expect(screen.getByText(/Read-only/)).toBeInTheDocument();
  });

  it('offers closing to procurement once all actions are complete', async () => {
    mockFetch({ '/api/auth/me': meResponse('PROCUREMENT'), '/api/recovery-plans/p1': planDetail({ status: 'APPROVED', approvedOptionKey: 'B', canDecide: false, actions: [completedAction] }) });
    renderWithProviders(<RecoveryDetailPage />, { role: 'PROCUREMENT', route: '/recovery/p1', path: '/recovery/:id' });
    expect(await screen.findByRole('button', { name: 'Close disruption' })).toBeInTheDocument();
  });

  it('shows the error state for an unknown plan', async () => {
    mockFetch({ '/api/auth/me': meResponse('PROCUREMENT') });
    renderWithProviders(<RecoveryDetailPage />, { role: 'PROCUREMENT', route: '/recovery/zzz', path: '/recovery/:id' });
    expect(await screen.findByText('Could not load the recovery plan')).toBeInTheDocument();
  });
});
