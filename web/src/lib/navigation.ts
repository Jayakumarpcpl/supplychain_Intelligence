import { hasPermission, type Permission } from './permissions';

export interface NavItem {
  to: string;
  label: string;
  permission: Permission;
  group: 'Monitor' | 'Respond' | 'Records' | 'Admin';
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Executive dashboard', permission: 'dashboard:view', group: 'Monitor' },
  { to: '/control-tower', label: 'Control tower', permission: 'disruptions:view', group: 'Monitor' },
  { to: '/recovery', label: 'Recovery & approvals', permission: 'recovery:view', group: 'Respond' },
  { to: '/reports', label: 'Impact reports', permission: 'reports:view', group: 'Respond' },
  { to: '/suppliers', label: 'Suppliers', permission: 'suppliers:view', group: 'Records' },
  { to: '/purchase-orders', label: 'Purchase orders', permission: 'purchaseOrders:view', group: 'Records' },
  { to: '/inventory', label: 'Inventory', permission: 'inventory:view', group: 'Records' },
  { to: '/production', label: 'Production', permission: 'production:view', group: 'Records' },
  { to: '/audit', label: 'Audit log', permission: 'audit:view', group: 'Admin' },
  { to: '/settings', label: 'Settings & assumptions', permission: 'reports:view', group: 'Admin' },
];

/** Modules the role may use; the rest are hidden from navigation. */
export function visibleNavItems(permissions: readonly string[]): NavItem[] {
  return NAV_ITEMS.filter((item) => hasPermission(permissions, item.permission));
}
