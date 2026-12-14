import { z } from 'zod';

/**
 * Supports both module-level (`resource:action`) and field-level
 * (`resource:field:action`, e.g. `orders:rate:read`) permissions, plus `*`.
 */
export const PERMISSION_REGEX = /^(\*|[a-z][a-z0-9_]*(:[a-z][a-z0-9_]*){1,2})$/;

export const PermissionSchema = z
  .string()
  .regex(PERMISSION_REGEX, 'Invalid permission format (expected resource:action)');
export type Permission = z.infer<typeof PermissionSchema>;

export const PERMISSIONS = {
  DASHBOARD_READ: 'dashboard:read',
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DEACTIVATE: 'users:deactivate',
  USERS_PASSWORD_RESET: 'users:password_reset',
  ROLES_READ: 'roles:read',
  ROLES_MANAGE: 'roles:manage',
  WORKFLOW_READ: 'workflow:read',
  WORKFLOW_MANAGE: 'workflow:manage',
  AUDIT_READ: 'audit:read',
  ORDERS_READ: 'orders:read',
  ORDERS_CREATE: 'orders:create',
  ORDERS_UPDATE: 'orders:update',
  ORDERS_CANCEL: 'orders:cancel',
  ORDERS_RATE_READ: 'orders:rate:read',
  PIS_READ: 'pis:read',
  PIS_UPDATE: 'pis:update',
  ARTWORK_READ: 'artwork:read',
  ARTWORK_UPDATE: 'artwork:update',
  PM_SUPPLY_READ: 'pm_supply:read',
  PM_SUPPLY_UPDATE: 'pm_supply:update',
  PRODUCTION_READ: 'production:read',
  PRODUCTION_UPDATE: 'production:update',
  QC_READ: 'qc:read',
  QC_UPDATE: 'qc:update',
  QA_READ: 'qa:read',
  QA_UPDATE: 'qa:update',
  PACKING_READ: 'packing:read',
  PACKING_UPDATE: 'packing:update',
  DISPATCH_READ: 'dispatch:read',
  DISPATCH_UPDATE: 'dispatch:update',
  DAILY_REPORTS_READ: 'daily_reports:read',
  DAILY_REPORTS_CREATE: 'daily_reports:create',
  PRODUCT_MASTER_READ: 'product_master:read',
  PRODUCT_MASTER_MANAGE: 'product_master:manage',
  STANDARD_MASTER_READ: 'standard_master:read',
  STANDARD_MASTER_MANAGE: 'standard_master:manage',
} as const;

export type KnownPermission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_KNOWN_PERMISSIONS: readonly KnownPermission[] = Object.values(PERMISSIONS);

export interface PermissionCatalogItem {
  code: KnownPermission;
  resource: string;
  action: string;
  label: string;
}

export interface PermissionCatalogGroup {
  groupKey: string;
  groupLabel: string;
  items: readonly PermissionCatalogItem[];
}

export const PERMISSION_CATALOG: readonly PermissionCatalogGroup[] = [
  {
    groupKey: 'core',
    groupLabel: 'Core & Workflow',
    items: [
      {
        code: PERMISSIONS.DASHBOARD_READ,
        resource: 'dashboard',
        action: 'read',
        label: 'View Dashboard',
      },
      {
        code: PERMISSIONS.WORKFLOW_READ,
        resource: 'workflow',
        action: 'read',
        label: 'View Process Sequence',
      },
      {
        code: PERMISSIONS.WORKFLOW_MANAGE,
        resource: 'workflow',
        action: 'manage',
        label: 'Reorder & Configure Parallel Steps',
      },
      {
        code: PERMISSIONS.AUDIT_READ,
        resource: 'audit',
        action: 'read',
        label: 'View Audit Trail',
      },
    ],
  },
  {
    groupKey: 'administration',
    groupLabel: 'Users & Roles',
    items: [
      { code: PERMISSIONS.USERS_READ, resource: 'users', action: 'read', label: 'View Users' },
      {
        code: PERMISSIONS.USERS_CREATE,
        resource: 'users',
        action: 'create',
        label: 'Create Users',
      },
      { code: PERMISSIONS.USERS_UPDATE, resource: 'users', action: 'update', label: 'Edit Users' },
      {
        code: PERMISSIONS.USERS_DEACTIVATE,
        resource: 'users',
        action: 'deactivate',
        label: 'Deactivate / Reactivate Users',
      },
      {
        code: PERMISSIONS.USERS_PASSWORD_RESET,
        resource: 'users',
        action: 'password_reset',
        label: 'Reset Passwords',
      },
      {
        code: PERMISSIONS.ROLES_READ,
        resource: 'roles',
        action: 'read',
        label: 'View Roles & Permissions',
      },
      {
        code: PERMISSIONS.ROLES_MANAGE,
        resource: 'roles',
        action: 'manage',
        label: 'Manage Roles & Permissions',
      },
    ],
  },
  {
    groupKey: 'orders',
    groupLabel: 'Sales Orders & Fields',
    items: [
      { code: PERMISSIONS.ORDERS_READ, resource: 'orders', action: 'read', label: 'View Orders' },
      {
        code: PERMISSIONS.ORDERS_CREATE,
        resource: 'orders',
        action: 'create',
        label: 'Create Orders',
      },
      {
        code: PERMISSIONS.ORDERS_UPDATE,
        resource: 'orders',
        action: 'update',
        label: 'Edit Orders',
      },
      {
        code: PERMISSIONS.ORDERS_CANCEL,
        resource: 'orders',
        action: 'cancel',
        label: 'Cancel Orders',
      },
      {
        code: PERMISSIONS.ORDERS_RATE_READ,
        resource: 'orders',
        action: 'rate:read',
        label: 'View Order Rate & Amount',
      },
    ],
  },
  {
    groupKey: 'pipeline',
    groupLabel: 'Order Process Stages',
    items: [
      { code: PERMISSIONS.PIS_READ, resource: 'pis', action: 'read', label: 'View PIS' },
      { code: PERMISSIONS.PIS_UPDATE, resource: 'pis', action: 'update', label: 'Update PIS' },
      {
        code: PERMISSIONS.ARTWORK_READ,
        resource: 'artwork',
        action: 'read',
        label: 'View Artwork',
      },
      {
        code: PERMISSIONS.ARTWORK_UPDATE,
        resource: 'artwork',
        action: 'update',
        label: 'Update Artwork',
      },
      {
        code: PERMISSIONS.PM_SUPPLY_READ,
        resource: 'pm_supply',
        action: 'read',
        label: 'View PM Supply',
      },
      {
        code: PERMISSIONS.PM_SUPPLY_UPDATE,
        resource: 'pm_supply',
        action: 'update',
        label: 'Update PM Supply',
      },
      {
        code: PERMISSIONS.PRODUCTION_READ,
        resource: 'production',
        action: 'read',
        label: 'View Production',
      },
      {
        code: PERMISSIONS.PRODUCTION_UPDATE,
        resource: 'production',
        action: 'update',
        label: 'Update Production',
      },
      { code: PERMISSIONS.QC_READ, resource: 'qc', action: 'read', label: 'View QC' },
      { code: PERMISSIONS.QC_UPDATE, resource: 'qc', action: 'update', label: 'Update QC' },
      { code: PERMISSIONS.QA_READ, resource: 'qa', action: 'read', label: 'View QA' },
      { code: PERMISSIONS.QA_UPDATE, resource: 'qa', action: 'update', label: 'Update QA' },
      {
        code: PERMISSIONS.PACKING_READ,
        resource: 'packing',
        action: 'read',
        label: 'View Packing',
      },
      {
        code: PERMISSIONS.PACKING_UPDATE,
        resource: 'packing',
        action: 'update',
        label: 'Update Packing',
      },
      {
        code: PERMISSIONS.DISPATCH_READ,
        resource: 'dispatch',
        action: 'read',
        label: 'View Dispatch',
      },
      {
        code: PERMISSIONS.DISPATCH_UPDATE,
        resource: 'dispatch',
        action: 'update',
        label: 'Update Dispatch',
      },
    ],
  },
  {
    groupKey: 'reporting_masters',
    groupLabel: 'Reporting & Masters',
    items: [
      {
        code: PERMISSIONS.DAILY_REPORTS_READ,
        resource: 'daily_reports',
        action: 'read',
        label: 'View Daily Reports',
      },
      {
        code: PERMISSIONS.DAILY_REPORTS_CREATE,
        resource: 'daily_reports',
        action: 'create',
        label: 'Submit Daily Reports',
      },
      {
        code: PERMISSIONS.PRODUCT_MASTER_READ,
        resource: 'product_master',
        action: 'read',
        label: 'View Product Master',
      },
      {
        code: PERMISSIONS.PRODUCT_MASTER_MANAGE,
        resource: 'product_master',
        action: 'manage',
        label: 'Manage Product Master',
      },
      {
        code: PERMISSIONS.STANDARD_MASTER_READ,
        resource: 'standard_master',
        action: 'read',
        label: 'View Standard Master',
      },
      {
        code: PERMISSIONS.STANDARD_MASTER_MANAGE,
        resource: 'standard_master',
        action: 'manage',
        label: 'Manage Standard Master',
      },
    ],
  },
];

export const SYSTEM_ROLE_KEYS = {
  ADMIN: 'admin',
  QA: 'qa',
  QC: 'qc',
  DESIGNER: 'designer',
  PPMC: 'ppmc',
  PRODUCTION: 'production',
  PACKING: 'packing',
  DISPATCH: 'dispatch',
  PURCHASE: 'purchase',
  DAILY_REPORTER_QA: 'daily_reporter_qa',
  DAILY_REPORTER_QC: 'daily_reporter_qc',
  DAILY_REPORTER_PRODUCTION: 'daily_reporter_production',
} as const;

const ACRONYMS = new Set([
  'pis',
  'pm',
  'qc',
  'qa',
  'ppmc',
  'rbac',
  'id',
  'api',
  'mrp',
  'bmr',
  'bpr',
]);

export function humanizeLabel(raw: string): string {
  return raw
    .trim()
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((token) => {
      const lower = token.toLowerCase();
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function humanizePermission(code: string): string {
  if (code === '*') return 'Full System Access';
  const parts = code.split(':');
  const resource = parts[0] ?? '';
  if (parts.length === 3) {
    const field = parts[1] ?? '';
    const action = parts[2] ?? '';
    return [action, resource, field].map(humanizeLabel).filter(Boolean).join(' ');
  }
  const action = parts[1] ?? '';
  return [action, resource].map(humanizeLabel).filter(Boolean).join(' ');
}

export function resolveEffectivePermissions(
  rolePermissions: readonly string[],
  isActive: boolean,
): ReadonlySet<string> {
  if (!isActive) return new Set<string>();
  const resolved = new Set<string>();
  for (const perm of rolePermissions) {
    if (perm === '*') {
      for (const known of ALL_KNOWN_PERMISSIONS) {
        resolved.add(known);
      }
      resolved.add('*');
    } else {
      resolved.add(perm);
    }
  }
  return resolved;
}

export function hasPermission(granted: ReadonlySet<string>, required: string): boolean {
  return granted.has('*') || granted.has(required);
}

export function hasAllPermissions(
  granted: ReadonlySet<string>,
  required: readonly string[],
): boolean {
  return required.every((perm) => hasPermission(granted, perm));
}
