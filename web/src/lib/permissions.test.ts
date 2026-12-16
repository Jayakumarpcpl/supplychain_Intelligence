import { describe, expect, it } from 'vitest';
import { visibleNavItems } from './navigation';
import { departmentForRole, hasPermission, isRole, roleHasPermission, ROLES } from './permissions';
import { permissionsFor } from '../test/utils';

describe('permissions mirror', () => {
  it('matches the API role map for the key permissions', () => {
    expect(roleHasPermission('PROCUREMENT', 'disruptions:simulate')).toBe(true);
    expect(ROLES.filter((r) => roleHasPermission(r, 'demo:reset'))).toEqual(['ADMIN']);
    expect(roleHasPermission('EXECUTIVE', 'approvals:decide')).toBe(false);
    expect(roleHasPermission('FINANCE', 'actions:update')).toBe(true);
    expect(roleHasPermission('EXECUTIVE', 'actions:update')).toBe(false);
    expect(ROLES.filter((r) => roleHasPermission(r, 'audit:view'))).toEqual(['ADMIN']);
  });

  it('checks the permission list returned by the API', () => {
    expect(hasPermission(['dashboard:view'], 'dashboard:view')).toBe(true);
    expect(hasPermission(['dashboard:view'], 'audit:view')).toBe(false);
  });

  it('maps roles to departments', () => {
    expect(departmentForRole('INVENTORY')).toBe('INVENTORY');
    expect(departmentForRole('ADMIN')).toBeNull();
    expect(departmentForRole('EXECUTIVE')).toBeNull();
  });

  it('validates role strings', () => {
    expect(isRole('FINANCE')).toBe(true);
    expect(isRole('SUPERUSER')).toBe(false);
    expect(isRole(3)).toBe(false);
  });
});

describe('visibleNavItems', () => {
  it('hides the audit log from everyone but ADMIN', () => {
    const labels = (role: (typeof ROLES)[number]) => visibleNavItems(permissionsFor(role)).map((i) => i.label);
    expect(labels('ADMIN')).toContain('Audit log');
    expect(labels('EXECUTIVE')).not.toContain('Audit log');
    expect(labels('EXECUTIVE')).toContain('Control tower');
  });

  it('shows nothing without permissions', () => {
    expect(visibleNavItems([])).toEqual([]);
  });
});
