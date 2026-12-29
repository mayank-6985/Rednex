import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  PERMISSION_CATALOG,
  PermissionSchema,
  buildFullPermissionCatalog,
  buildProcessPermissionGroup,
  getAccessibleProcessKeys,
  getProcessReadPermission,
  getProcessUpdatePermission,
  resolveEffectivePermissions,
  hasPermission,
  hasProcessReadAccess,
  hasProcessUpdateAccess,
  hasAllPermissions,
  humanizeLabel,
  humanizePermission,
} from './permissions';

describe('permissions contracts & RBAC resolution', () => {
  it('supports resource:action, field-level resource:field:action, and wildcard', () => {
    expect(PermissionSchema.parse('dashboard:read')).toBe('dashboard:read');
    expect(PermissionSchema.parse('orders:rate:read')).toBe('orders:rate:read');
    expect(PermissionSchema.parse('granulation:update')).toBe('granulation:update');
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

  it('expands wildcard permission for active users and matches dynamic process permissions', () => {
    const set = resolveEffectivePermissions(['*'], true);
    expect(hasPermission(set, PERMISSIONS.DASHBOARD_READ)).toBe(true);
    expect(hasPermission(set, PERMISSIONS.USERS_DEACTIVATE)).toBe(true);
    expect(hasPermission(set, PERMISSIONS.ORDERS_RATE_READ)).toBe(true);
    expect(hasPermission(set, getProcessReadPermission('custom_stage'))).toBe(true);
    expect(hasPermission(set, getProcessUpdatePermission('custom_stage'))).toBe(true);
    expect(hasAllPermissions(set, [PERMISSIONS.ROLES_MANAGE, PERMISSIONS.WORKFLOW_MANAGE])).toBe(
      true,
    );
  });

  it('resolves scoped role permissions accurately and rejects missing permissions', () => {
    const set = resolveEffectivePermissions(
      [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.ORDERS_READ, 'coating:read'],
      true,
    );
    expect(hasPermission(set, PERMISSIONS.DASHBOARD_READ)).toBe(true);
    expect(hasPermission(set, 'coating:read')).toBe(true);
    expect(hasPermission(set, 'coating:update')).toBe(false);
    expect(hasPermission(set, PERMISSIONS.ORDERS_RATE_READ)).toBe(false);
    expect(hasAllPermissions(set, [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.USERS_CREATE])).toBe(
      false,
    );
  });

  it('builds dynamic process permission groups from active stage definitions only', () => {
    expect(buildProcessPermissionGroup([])).toBeNull();
    expect(
      buildProcessPermissionGroup([{ key: 'old_step', label: 'Old Step', isActive: false }]),
    ).toBeNull();
    expect(buildFullPermissionCatalog([])).toHaveLength(PERMISSION_CATALOG.length);

    const dynamic = buildFullPermissionCatalog([
      { key: 'granulation', label: 'Granulation', isActive: true },
      { key: 'archived_step', label: 'Archived', isActive: false },
    ]);
    expect(dynamic).toHaveLength(PERMISSION_CATALOG.length + 1);
    const processGroup = dynamic.find((g) => g.groupKey === 'processes')!;
    expect(processGroup.items.map((i) => i.code)).toEqual([
      'granulation:read',
      'granulation:update',
    ]);
  });

  it('resolves process read access from either :read or :update permissions and cleans stale catalog entries', () => {
    const updateOnlySet = resolveEffectivePermissions(['granulation:update'], true);
    expect(hasProcessReadAccess(updateOnlySet, 'granulation')).toBe(true);
    expect(hasProcessUpdateAccess(updateOnlySet, 'granulation')).toBe(true);
    expect(hasProcessReadAccess(updateOnlySet, 'coating')).toBe(false);

    const accessible = getAccessibleProcessKeys(updateOnlySet, [
      { key: 'granulation', isActive: true },
      { key: 'archived_granulation', isActive: false },
      { key: 'coating', isActive: true },
    ]);
    expect(accessible).toEqual(['granulation']);

    const allCodes = PERMISSION_CATALOG.flatMap((g) => g.items.map((i) => i.code));
    expect(allCodes).not.toContain('audit:read');
    expect(allCodes).not.toContain('standard_master:read');
    expect(allCodes).not.toContain('standard_master:manage');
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
