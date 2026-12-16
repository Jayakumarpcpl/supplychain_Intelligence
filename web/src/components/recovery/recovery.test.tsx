import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { jsonResponse, meResponse, mockFetch, renderWithProviders } from '../../test/utils';
import type { RecoveryAction } from '../../lib/types';
import { ActionTracker, nextActionStatus, StatusStepper } from './ActionTracker';
import { parseCost } from './CloseDisruptionPanel';
import { DecisionPanel, isValidComment } from './DecisionPanel';

const action = (overrides: Partial<RecoveryAction & { canUpdate: boolean }>): RecoveryAction & { canUpdate: boolean } => ({
  id: 'a1',
  sequence: 1,
  title: 'Transfer 2,000 units',
  ownerDepartment: 'INVENTORY',
  status: 'PENDING',
  startedAt: null,
  completedAt: null,
  updatedAt: '2026-12-16T15:00:00.000Z',
  canUpdate: true,
  ...overrides,
});

describe('recovery helpers', () => {
  it('only allows the next action status', () => {
    expect(nextActionStatus('PENDING')).toBe('IN_PROGRESS');
    expect(nextActionStatus('IN_PROGRESS')).toBe('COMPLETED');
    expect(nextActionStatus('COMPLETED')).toBeNull();
  });

  it('requires a comment of at least 3 characters', () => {
    expect(isValidComment('  ok ')).toBe(false);
    expect(isValidComment('Fine')).toBe(true);
  });

  it('parses the actual cost', () => {
    expect(parseCost('2650.5')).toBe(2650.5);
    expect(parseCost('')).toBeNull();
    expect(parseCost('-1')).toBeNull();
    expect(parseCost('abc')).toBeNull();
  });
});

describe('StatusStepper', () => {
  it('marks the current step', () => {
    renderWithProviders(<StatusStepper status="IN_PROGRESS" />);
    expect(screen.getByRole('list', { name: 'Status: In progress' })).toBeInTheDocument();
    expect(screen.getByText('In progress').closest('li')).toHaveAttribute('aria-current', 'step');
  });
});

describe('ActionTracker', () => {
  it('shows a button only for actions the user can update and PATCHes the next status', async () => {
    const fetchMock = mockFetch({ 'PATCH /api/recovery-actions/a1': action({ status: 'IN_PROGRESS' }) });
    renderWithProviders(<ActionTracker actions={[action({}), action({ id: 'a2', title: 'Finance forecast', ownerDepartment: 'FINANCE', canUpdate: false })]} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('Read-only for your role')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('/api/recovery-actions/a1');
    expect(init?.body).toBe(JSON.stringify({ status: 'IN_PROGRESS' }));
    expect(await screen.findByText('Action started')).toBeInTheDocument();
  });

  it('shows the empty state before approval', () => {
    renderWithProviders(<ActionTracker actions={[]} />);
    expect(screen.getByText('No recovery actions yet')).toBeInTheDocument();
  });
});

describe('DecisionPanel', () => {
  const notice = 'No purchase order or external transaction will be executed automatically.';

  it('requires a comment and sends the approval with the selected option', async () => {
    const fetchMock = mockFetch({ '/api/auth/me': meResponse('PROCUREMENT'), 'POST /api/recovery-plans/p1/decision': { id: 'p1' } });
    renderWithProviders(<DecisionPanel planId="p1" selectedKey="B" executionNotice={notice} />, { role: 'PROCUREMENT' });
    fireEvent.click(screen.getByRole('button', { name: 'Approve option B' }));
    expect(screen.getByRole('dialog', { name: 'Approve recovery option B' })).toHaveTextContent(notice);
    const confirm = screen.getByRole('button', { name: 'Approve' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Comment (required)'), { target: { value: 'Lowest cost' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/recovery-plans/p1/decision')).toBe(true));
    const call = fetchMock.mock.calls.find(([u]) => String(u) === '/api/recovery-plans/p1/decision');
    expect(call?.[1]?.body).toBe(JSON.stringify({ decision: 'APPROVE', comment: 'Lowest cost', optionKey: 'B' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the API error inside the dialog and sends no option for a rejection', async () => {
    const fetchMock = mockFetch({ 'POST /api/recovery-plans/p1/decision': () => jsonResponse({ error: 'Plan is already APPROVED' }, 409) });
    renderWithProviders(<DecisionPanel planId="p1" selectedKey={null} executionNotice={notice} />);
    expect(screen.getByRole('button', { name: 'Select an option to approve' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByLabelText('Comment (required)'), { target: { value: 'Too costly' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject plan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Plan is already APPROVED');
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ decision: 'REJECT', comment: 'Too costly' }));
  });
});
