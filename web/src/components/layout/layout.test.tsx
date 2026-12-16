import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequireAuth, RequirePermission } from '../../auth/RequireAuth';
import { meResponse, mockFetch, renderWithProviders } from '../../test/utils';
import { NotificationBell } from './NotificationBell';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const notifications = {
  unreadCount: 1,
  items: [{ id: 'n1', title: 'Recovery actions assigned (DSR-2026-0002)', message: 'Option B was approved.', link: '/recovery/p1', readAt: null, createdAt: '2026-12-16T15:00:00.000Z', department: 'INVENTORY' }],
};

describe('Sidebar', () => {
  it('shows the audit log to ADMIN only', async () => {
    mockFetch({ '/api/auth/me': meResponse('ADMIN') });
    renderWithProviders(<Sidebar />, { role: 'ADMIN' });
    expect(await screen.findByRole('link', { name: 'Audit log' })).toBeInTheDocument();
  });

  it('hides modules the role cannot use', async () => {
    mockFetch({ '/api/auth/me': meResponse('EXECUTIVE') });
    renderWithProviders(<Sidebar />, { role: 'EXECUTIVE' });
    expect(await screen.findByRole('link', { name: 'Control tower' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Audit log' })).toBeNull();
  });
});

describe('TopBar', () => {
  it('shows the user, role chip and reset demo for the administrator', async () => {
    mockFetch({ '/api/auth/me': meResponse('ADMIN'), '/api/notifications': notifications });
    renderWithProviders(<TopBar onMenu={() => undefined} />, { role: 'ADMIN' });
    expect(await screen.findByText('Administrator')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset demo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset demo' }));
    expect(screen.getByRole('dialog', { name: 'Reset demo data?' })).toHaveTextContent('The audit log is preserved.');
  });

  it.each(['PROCUREMENT', 'EXECUTIVE'] as const)('has no reset demo for %s', async (role) => {
    mockFetch({ '/api/auth/me': meResponse(role), '/api/notifications': { items: [], unreadCount: 0 } });
    renderWithProviders(<TopBar onMenu={() => undefined} />, { role });
    expect(await screen.findByText(role === 'PROCUREMENT' ? 'Procurement' : 'Executive')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset demo' })).toBeNull();
  });
});

describe('NotificationBell', () => {
  it('shows the unread count, marks an item read and follows its link', async () => {
    const fetchMock = mockFetch({ '/api/notifications': notifications, 'POST /api/notifications/n1/read': { id: 'n1' } });
    renderWithProviders(<NotificationBell />);
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    fireEvent.click(screen.getByRole('button', { name: /Recovery actions assigned/ }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u, init]) => String(u) === '/api/notifications/n1/read' && init?.method === 'POST')).toBe(true);
  });

  it('shows the empty state', async () => {
    mockFetch({ '/api/notifications': { items: [], unreadCount: 0 } });
    renderWithProviders(<NotificationBell />);
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 0 unread' }));
    expect(await screen.findByText('No notifications')).toBeInTheDocument();
  });
});

describe('RequireAuth / RequirePermission', () => {
  it('redirects anonymous users to the login page', () => {
    mockFetch({});
    renderWithProviders(
      <RequireAuth>
        <p>secret</p>
      </RequireAuth>,
    );
    expect(screen.getByText('Navigated away')).toBeInTheDocument();
  });

  it('shows the not-available state for a module outside the role', async () => {
    mockFetch({ '/api/auth/me': meResponse('EXECUTIVE') });
    renderWithProviders(
      <RequireAuth>
        <RequirePermission permission="audit:view">
          <p>audit</p>
        </RequirePermission>
      </RequireAuth>,
      { role: 'EXECUTIVE' },
    );
    expect(await screen.findByText('Not available for your role')).toBeInTheDocument();
    expect(screen.queryByText('audit')).toBeNull();
  });
});
