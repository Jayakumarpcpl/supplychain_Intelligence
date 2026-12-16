import type { Role } from '@prisma/client';

export const ROLES = ['ADMIN', 'PROCUREMENT', 'INVENTORY', 'PRODUCTION', 'FINANCE', 'EXECUTIVE'] as const satisfies readonly Role[];

const ALL: readonly Role[] = ROLES;

/** Permission -> roles allowed. The API is the source of truth; the web app only mirrors it for display. */
export const PERMISSIONS = {
  'dashboard:view': ALL,
  'suppliers:view': ALL,
  'purchaseOrders:view': ALL,
  'inventory:view': ALL,
  'production:view': ALL,
  'disruptions:view': ALL,
  'disruptions:simulate': ['ADMIN', 'PROCUREMENT'],
  'disruptions:close': ['ADMIN', 'PROCUREMENT'],
  'investigation:run': ['ADMIN', 'PROCUREMENT'],
  'recovery:view': ALL,
  'approvals:decide': ['ADMIN', 'PROCUREMENT'],
  'actions:update': ['ADMIN', 'PROCUREMENT', 'INVENTORY', 'PRODUCTION', 'FINANCE'],
  'reports:view': ALL,
  'notifications:view': ALL,
  'audit:view': ['ADMIN'],
  'demo:reset': ['ADMIN', 'PROCUREMENT'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function permissionsForRole(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => hasPermission(role, p));
}

export type DepartmentName = 'PROCUREMENT' | 'INVENTORY' | 'PRODUCTION' | 'FINANCE';

/** Department a role belongs to (ADMIN and EXECUTIVE do not own recovery actions). */
export function departmentForRole(role: Role): DepartmentName | null {
  return role === 'PROCUREMENT' || role === 'INVENTORY' || role === 'PRODUCTION' || role === 'FINANCE' ? role : null;
}
