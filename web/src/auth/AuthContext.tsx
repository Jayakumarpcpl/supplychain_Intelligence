import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler } from '../lib/api';
import { hasPermission, type Permission } from '../lib/permissions';
import type { User } from '../lib/types';
import { tokenStore } from './token-store';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthState {
  status: AuthStatus;
  user: User | null;
  permissions: string[];
  login(email: string, password: string): Promise<void>;
  logout(): void;
  can(permission: Permission): boolean;
}

const AuthContext = createContext<AuthState | null>(null);

interface Session {
  status: AuthStatus;
  user: User | null;
  permissions: string[];
}

const anonymous: Session = { status: 'anonymous', user: null, permissions: [] };

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [session, setSession] = useState<Session>(() => (tokenStore.get() ? { ...anonymous, status: 'loading' } : anonymous));

  const logout = useCallback(() => {
    tokenStore.clear();
    client.clear();
    setSession(anonymous);
  }, [client]);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    if (session.status !== 'loading') return;
    let active = true;
    api
      .me()
      .then((me) => active && setSession({ status: 'authenticated', user: me.user, permissions: me.permissions }))
      .catch(() => {
        if (!active) return;
        tokenStore.clear();
        setSession(anonymous);
      });
    return () => {
      active = false;
    };
  }, [session.status]);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api.login(email, password);
      tokenStore.set(result.token);
      client.clear();
      setSession({ status: 'authenticated', user: result.user, permissions: result.permissions });
    },
    [client],
  );

  const value = useMemo<AuthState>(
    () => ({ ...session, login, logout, can: (permission) => hasPermission(session.permissions, permission) }),
    [session, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
