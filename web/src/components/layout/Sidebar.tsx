import { NavLink } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { visibleNavItems, type NavItem } from '../../lib/navigation';

const GROUPS: NavItem['group'][] = ['Monitor', 'Respond', 'Records', 'Admin'];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { permissions } = useAuth();
  const items = visibleNavItems(permissions);
  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-6 overflow-y-auto px-2 py-4">
      <div className="px-2">
        <p className="text-base font-semibold text-white">SupplyChainIQ</p>
        <p className="text-xs text-slate-400">Risk &amp; response</p>
      </div>
      {GROUPS.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group}>
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{group}</p>
            <ul className="space-y-0.5">
              {groupItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `block rounded-md px-2 py-2 text-sm ${isActive ? 'bg-slate-700 font-medium text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
