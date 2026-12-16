import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import type { Permission } from '../lib/permissions';
import { useAuth } from './AuthContext';

/** Redirects anonymous users to /login, keeping the page they asked for. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return (
      <div className="p-8" aria-label="Loading session">
        <Skeleton className="h-8 w-64" />
      </div>
    );
  }
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <>{children}</>;
}

/** Shows a "not available for your role" state instead of a module the role cannot use. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can, user } = useAuth();
  if (!can(permission)) {
    return <EmptyState title="Not available for your role" message={`The ${user?.role ?? 'current'} role cannot use this module.`} />;
  }
  return <>{children}</>;
}
