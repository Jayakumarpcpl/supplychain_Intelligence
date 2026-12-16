import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/token-store';
import { jsonResponse, meResponse, mockFetch, renderWithProviders } from '../test/utils';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, LoginPage } from './LoginPage';

describe('LoginPage', () => {
  it('lists every demo account and fills the form from a quick-fill button', () => {
    mockFetch({});
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    expect(DEMO_ACCOUNTS).toHaveLength(6);
    expect(screen.getByText('Demo accounts')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use demo account Procurement' }));
    expect(screen.getByLabelText('Email')).toHaveValue('procurement@meridian.demo');
    expect(screen.getByLabelText('Password')).toHaveValue(DEMO_PASSWORD);
  });

  it('logs in, stores the token and leaves the login page', async () => {
    const me = meResponse('PROCUREMENT');
    mockFetch({ 'POST /api/auth/login': { token: 'jwt-1', ...me } });
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    fireEvent.click(screen.getByRole('button', { name: 'Use demo account Procurement' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
    expect(tokenStore.get()).toBe('jwt-1');
  });

  it('shows the API error for a wrong password', async () => {
    mockFetch({ 'POST /api/auth/login': () => jsonResponse({ error: 'Invalid email or password' }, 401) });
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@meridian.demo' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(tokenStore.get()).toBeNull();
  });
});
