import { describe, expect, it } from 'vitest';
import { departmentForRole, hasPermission, permissionsForRole } from './permissions';

describe('permissions', () => {
  it('lets only PROCUREMENT and ADMIN decide approvals', () => {
    expect(hasPermission('PROCUREMENT', 'approvals:decide')).toBe(true);
    expect(hasPermission('ADMIN', 'approvals:decide')).toBe(true);
    expect(hasPermission('INVENTORY', 'approvals:decide')).toBe(false);
    expect(hasPermission('EXECUTIVE', 'approvals:decide')).toBe(false);
  });

  it('restricts audit logs to ADMIN and lets everyone view reports', () => {
    expect(hasPermission('ADMIN', 'audit:view')).toBe(true);
    expect(hasPermission('PROCUREMENT', 'audit:view')).toBe(false);
    expect(hasPermission('EXECUTIVE', 'reports:view')).toBe(true);
  });

  it('lists permissions per role', () => {
    expect(permissionsForRole('EXECUTIVE')).not.toContain('disruptions:simulate');
    expect(permissionsForRole('ADMIN')).toContain('audit:view');
  });

  it('maps roles to owning departments', () => {
    expect(departmentForRole('INVENTORY')).toBe('INVENTORY');
    expect(departmentForRole('EXECUTIVE')).toBeNull();
    expect(departmentForRole('ADMIN')).toBeNull();
  });
});
