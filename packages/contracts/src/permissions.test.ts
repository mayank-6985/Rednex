import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  PERMISSION_CATALOG,
  PermissionSchema,
  resolveEffectivePermissions,
  hasPermission,
  hasAllPermissions,
  humanizeLabel,
  humanizePermission,
} from './permissions';

describe('permissions contracts & RBAC resolution', () => {
  it('supports resource:action, field-level resource:field:action, and wildcard', () => {
    expect(PermissionSchema.parse('dashboard:read')).toBe('dashboard:read');
    expect(PermissionSchema.parse('orders:rate:read')).toBe('orders:rate:read');
    expect(PermissionSchema.parse('*')).toBe('*');
    expect(() => PermissionSchema.parse('INVALID')).toThrow();
    expect(() => PermissionSchema.parse('a:b:c:d')).toThrow();
    expect(() => PermissionSchema.parse('$ne:read')).toThrow();
  });

  it('returns empty permission set for inactive users regardless of role permissions', () => {
    const set = resolveEffectivePermissions(['*', PERMISSIONS.USERS_READ], false);
    expect(set.size).toBe(0);
    expect(hasPermission(set, PERMISSIONS.DASHBOARD_READ)).toBe(false);
  });

  it('expands wildcard permission for active users and checks specific permissions', () => {
    const set = resolveEffectivePermissions(['*'], true);
    expect(hasPermission(set, PERMISSIONS.DASHBOARD_READ)).toBe(true);
    expect(hasPermission(set, PERMISSIONS.USERS_DEACTIVATE)).toBe(true);
    expect(hasPermission(set, PERMISSIONS.ORDERS_RATE_READ)).toBe(true);
    expect(hasAllPermissions(set, [PERMISSIONS.ROLES_MANAGE, PERMISSIONS.AUDIT_READ])).toBe(true);
  });

  it('resolves scoped role permissions accurately and rejects missing permissions', () => {
    const set = resolveEffectivePermissions(
      [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.ORDERS_READ],
      true,
    );
    expect(hasPermission(set, PERMISSIONS.DASHBOARD_READ)).toBe(true);
    expect(hasPermission(set, PERMISSIONS.ORDERS_RATE_READ)).toBe(false);
    expect(hasPermission(set, PERMISSIONS.USERS_CREATE)).toBe(false);
    expect(hasAllPermissions(set, [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.USERS_CREATE])).toBe(
      false,
    );
  });

  it('exposes catalog groups and humanizes raw labels and permissions', () => {
    expect(PERMISSION_CATALOG.length).toBeGreaterThanOrEqual(4);
    expect(humanizeLabel('PM_SUPPLY')).toBe('PM Supply');
    expect(humanizeLabel('STAGE_PARALLEL_TOGGLE')).toBe('Stage Parallel Toggle');
    expect(humanizePermission(PERMISSIONS.WORKFLOW_MANAGE)).toBe('Manage Workflow');
    expect(humanizePermission('orders:rate:read')).toBe('Read Orders Rate');
    expect(humanizePermission('custom:unknown_action')).toBe('Unknown Action Custom');
    expect(humanizePermission('single')).toBe('Single');
    expect(humanizePermission('a:b:')).toBe('A B');
    expect(humanizePermission('*')).toBe('Full System Access');
  });
});
