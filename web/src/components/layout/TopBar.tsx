import { useAuth } from '../../auth/AuthContext';
import { ROLE_LABELS } from '../../lib/permissions';
import { Button } from '../ui/Button';
import { NotificationBell } from './NotificationBell';
import { ResetDemoButton } from './ResetDemoButton';

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const { user, can, logout } = useAuth();
  return (
    <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 print:hidden">
      <button type="button" onClick={onMenu} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open navigation">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <div className="flex flex-1 items-center justify-end gap-2">
        {can('demo:reset') && <ResetDemoButton />}
        <NotificationBell />
        {user && (
          <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-white" title="Your role">
              {ROLE_LABELS[user.role]}
            </span>
            <Button variant="ghost" size="sm" onClick={logout}>
              Log out
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
