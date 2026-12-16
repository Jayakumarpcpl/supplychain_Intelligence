/**
 * Mirror of api/src/config/permissions.ts, used only to hide or disable UI.
 * The API is the source of truth and enforces every permission.
 */
export const ROLES = ['ADMIN', 'PROCUREMENT', 'INVENTORY', 'PRODUCTION', 'FINANCE', 'EXECUTIVE'] as const;
export type Role = (typeof ROLES)[number];

const ALL: readonly Role[] = ROLES;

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
  'demo:reset': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export type Department = 'PROCUREMENT' | 'INVENTORY' | 'PRODUCTION' | 'FINANCE';

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrator',
  PROCUREMENT: 'Procurement',
  INVENTORY: 'Inventory',
  PRODUCTION: 'Production',
  FINANCE: 'Finance',
  EXECUTIVE: 'Executive',
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Checks the permission list returned by the API at login / me. */
export function hasPermission(granted: readonly string[], permission: Permission): boolean {
  return granted.includes(permission);
}

export function departmentForRole(role: Role): Department | null {
  return role === 'PROCUREMENT' || role === 'INVENTORY' || role === 'PRODUCTION' || role === 'FINANCE' ? role : null;
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
