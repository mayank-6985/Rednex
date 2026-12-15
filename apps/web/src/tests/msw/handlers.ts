import {
  type ApiErrorCode,
  ChangePasswordRequestSchema,
  CreateRoleRequestSchema,
  CreateUserRequestSchema,
  DashboardSummaryQuerySchema,
  LoginRequestSchema,
  PERMISSION_CATALOG,
  PERMISSIONS,
  ReorderStagesInputSchema,
  ToggleStageParallelInputSchema,
  UpdateRoleRequestSchema,
  UpdateUserRequestSchema,
  UpdateUserStatusRequestSchema,
  UserListQuerySchema,
  AuditLogListQuerySchema,
  applyParallelToggle,
  hasPermission,
  resolveEffectivePermissions,
  validateAndApplyReorder,
} from '@rednex/contracts';
import { http, HttpResponse } from 'msw';
import { getActiveUserRecord, mockState, toAuthUserDto, toUserDto } from './mockDb';

function fail(status: number, code: ApiErrorCode, message: string) {
  return HttpResponse.json({ success: false, error: { code, message } }, { status });
}

function requireAuth(permission?: string) {
  const actor = getActiveUserRecord();
  if (!actor) {
    return { error: fail(401, 'UNAUTHORIZED', 'Please sign in to continue.') };
  }
  if (permission) {
    const role = mockState.roles.find((r) => r.id === actor.roleId);
    const perms = resolveEffectivePermissions(role?.permissions ?? [], actor.status === 'active');
    if (!hasPermission(perms, permission)) {
      return {
        error: fail(403, 'FORBIDDEN', 'You do not have permission to perform this action.'),
      };
    }
  }
  return { actor };
}

function generateId(prefix: string): string {
  const hex = Math.floor(Date.now() * 1000 + Math.random() * 9999)
    .toString(16)
    .padStart(20, '0')
    .slice(0, 20);
  return `${prefix}${hex}`;
}

function recordAudit(params: {
  actor: { id: string; name: string; email: string };
  targetResource: 'user' | 'role' | 'stage';
  targetId: string;
  action:
    | 'create'
    | 'update'
    | 'status_change'
    | 'password_reset'
    | 'role_update'
    | 'stage_reorder'
    | 'stage_parallel_toggle';
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}) {
  mockState.auditLogs.unshift({
    id: generateId('65aa'),
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorEmail: params.actor.email,
    targetResource: params.targetResource,
    targetId: params.targetId,
    action: params.action,
    summary: params.summary,
    before: params.before,
    after: params.after,
    timestamp: new Date().toISOString(),
  });
}

export const handlers = [
  http.get('/api/health', () =>
    HttpResponse.json({
      success: true,
      data: { status: 'ok', mongo: 'connected', timestamp: new Date().toISOString() },
    }),
  ),

  http.post('/api/auth/login', async ({ request }) => {
    const body = await request.json().catch(() => null);
    const parsed = LoginRequestSchema.safeParse(body);
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Enter a valid email and password.');

    const user = mockState.users.find((u) => u.email === parsed.data.email);
    if (!user || user.password !== parsed.data.password) {
      return fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    if (user.status !== 'active') {
      return fail(403, 'ACCOUNT_INACTIVE', 'Your account has been deactivated.');
    }
    mockState.activeUserId = user.id;
    return HttpResponse.json({
      success: true,
      data: { user: toAuthUserDto(user), csrfToken: mockState.csrfToken },
    });
  }),

  http.post('/api/auth/logout', () => {
    mockState.activeUserId = null;
    return HttpResponse.json({ success: true, data: { message: 'Signed out.' } });
  }),

  http.get('/api/auth/me', () => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    return HttpResponse.json({
      success: true,
      data: { user: toAuthUserDto(auth.actor), csrfToken: mockState.csrfToken },
    });
  }),

  http.post('/api/auth/change-password', async ({ request }) => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    const parsed = ChangePasswordRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return fail(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid password.');
    }
    if (auth.actor.password !== parsed.data.currentPassword) {
      return fail(400, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
    }
    auth.actor.password = parsed.data.newPassword;
    auth.actor.mustChangePassword = false;
    auth.actor.updatedAt = new Date().toISOString();
    return HttpResponse.json({ success: true, data: { message: 'Password updated.' } });
  }),

  http.get('/api/stages', () => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    const ordered = [...mockState.stages].sort((a, b) => a.displayOrder - b.displayOrder);
    return HttpResponse.json({ success: true, data: ordered });
  }),

  http.patch('/api/stages/reorder', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = ReorderStagesInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid stage reorder payload.');

    const beforeOrder = [...mockState.stages]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((s) => s.key);
    const result = validateAndApplyReorder(mockState.stages, parsed.data.orderedIds);
    if (!result.ok) return fail(409, result.code, result.message);

    mockState.stages = result.stages.map((s) => ({ ...s, version: s.version + 1 }));
    recordAudit({
      actor: auth.actor,
      targetResource: 'stage',
      targetId: 'pipeline',
      action: 'stage_reorder',
      summary: 'Updated order process sequence',
      before: { order: beforeOrder },
      after: { order: mockState.stages.map((s) => s.key) },
    });
    return HttpResponse.json({ success: true, data: mockState.stages });
  }),

  http.patch('/api/stages/:id/parallel', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = ToggleStageParallelInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid parallel toggle payload.');

    const stageId = String(params.id);
    const result = applyParallelToggle(mockState.stages, stageId, parsed.data.isParallel);
    if (!result.ok) {
      return fail(result.code === 'NOT_FOUND' ? 404 : 409, result.code, result.message);
    }

    const target = result.stages.find((s) => s.id === stageId);
    mockState.stages = result.stages.map((s) => ({ ...s, version: s.version + 1 }));
    recordAudit({
      actor: auth.actor,
      targetResource: 'stage',
      targetId: stageId,
      action: 'stage_parallel_toggle',
      summary: `${parsed.data.isParallel ? 'Enabled' : 'Disabled'} parallel pairing on ${target?.label ?? stageId}`,
      before: { isParallel: !parsed.data.isParallel },
      after: {
        isParallel: parsed.data.isParallel,
        parallelGroupId: target?.parallelGroupId ?? null,
      },
    });
    return HttpResponse.json({ success: true, data: mockState.stages });
  }),

  http.get('/api/dashboard/summary', ({ request }) => {
    const auth = requireAuth(PERMISSIONS.DASHBOARD_READ);
    if ('error' in auth) return auth.error;
    const url = new URL(request.url);
    const queryParsed = DashboardSummaryQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!queryParsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid dashboard filter.');

    const { plant, stage, search } = queryParsed.data;
    const effectivePlant = auth.actor.plantScope !== 'All' ? auth.actor.plantScope : plant;

    const scopedOrders = mockState.orders.filter(
      (order) => effectivePlant === 'All' || order.plant === effectivePlant,
    );
    const active = scopedOrders.filter((o) => o.status === 'ACTIVE').length;
    const dispatched = scopedOrders.filter((o) => o.status === 'DISPATCHED').length;
    const cancelled = scopedOrders.filter((o) => o.status === 'CANCELLED').length;

    const orderedStages = [...mockState.stages]
      .filter((s) => s.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const stageMap = new Map(orderedStages.map((s) => [s.key, s]));

    const counts = new Map<string, number>();
    for (const order of scopedOrders) {
      if (order.status !== 'CANCELLED') {
        counts.set(order.stageKey, (counts.get(order.stageKey) ?? 0) + 1);
      }
    }

    const searchLower = search?.toLowerCase() ?? '';
    const recentOrders = scopedOrders
      .filter((order) => {
        if (stage && order.stageKey !== stage) return false;
        if (!searchLower) return true;
        return (
          order.orderNo.toLowerCase().includes(searchLower) ||
          order.party.toLowerCase().includes(searchLower) ||
          order.brand.toLowerCase().includes(searchLower)
        );
      })
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate))
      .map((order) => {
        const st = stageMap.get(order.stageKey);
        const badges: Array<{
          label: string;
          tone: 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';
        }> = [];
        if (order.status === 'CANCELLED') {
          badges.push({ label: 'Cancelled', tone: 'danger' });
        } else if (order.status === 'DISPATCHED') {
          badges.push({ label: 'Dispatched', tone: 'success' });
        } else {
          badges.push({ label: st?.label ?? order.stageKey, tone: 'primary' });
        }
        if (order.qaStatus === 'PENDING' && order.status !== 'CANCELLED') {
          badges.push({ label: 'QA Pending', tone: 'warning' });
        }
        return {
          id: order.id,
          orderNo: order.orderNo,
          party: order.party,
          brand: order.brand,
          plant: order.plant,
          stageKey: order.stageKey,
          stageLabel: order.status === 'CANCELLED' ? 'Cancelled' : (st?.label ?? order.stageKey),
          stageColorToken: st?.colorToken ?? 'slate',
          status: order.status,
          qaStatus: order.qaStatus,
          orderDate: order.orderDate,
          badges,
        };
      });

    return HttpResponse.json({
      success: true,
      data: {
        kpis: { total: scopedOrders.length, active, dispatched, cancelled },
        stages: orderedStages,
        pipelineCounts: orderedStages.map((s) => ({ ...s, count: counts.get(s.key) ?? 0 })),
        recentOrders,
        generatedAt: new Date().toISOString(),
      },
    });
  }),

  http.get('/api/users', ({ request }) => {
    const auth = requireAuth(PERMISSIONS.USERS_READ);
    if ('error' in auth) return auth.error;
    const url = new URL(request.url);
    const parsed = UserListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid users filter.');

    const { page, limit, search, roleId, status, sortBy, sortOrder } = parsed.data;
    const term = search?.toLowerCase() ?? '';

    const filtered = mockState.users
      .filter((u) => {
        if (roleId && u.roleId !== roleId) return false;
        if (status && u.status !== status) return false;
        if (!term) return true;
        return u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term);
      })
      .sort((a, b) => {
        const av = a[sortBy];
        const bv = b[sortBy];
        const cmp = String(av).localeCompare(String(bv));
        return sortOrder === 'asc' ? cmp : -cmp;
      });

    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit).map(toUserDto);

    return HttpResponse.json({
      success: true,
      data: items,
      meta: { page, limit, total, totalPages },
    });
  }),

  http.get('/api/users/:id', ({ params }) => {
    const auth = requireAuth(PERMISSIONS.USERS_READ);
    if ('error' in auth) return auth.error;
    const user = mockState.users.find((u) => u.id === String(params.id));
    if (!user) return fail(404, 'NOT_FOUND', 'User not found.');
    return HttpResponse.json({ success: true, data: toUserDto(user) });
  }),

  http.post('/api/users', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.USERS_CREATE);
    if ('error' in auth) return auth.error;
    const parsed = CreateUserRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid user details.');
    if (mockState.users.some((u) => u.email === parsed.data.email)) {
      return fail(409, 'EMAIL_ALREADY_EXISTS', 'A user with this email already exists.');
    }
    const role = mockState.roles.find((r) => r.id === parsed.data.roleId);
    if (!role) return fail(404, 'NOT_FOUND', 'Selected role does not exist.');

    const temporaryPassword = `Tmp${Math.random().toString(36).slice(2, 8)}!9A`;
    const now = new Date().toISOString();
    const record = {
      id: generateId('65dd'),
      name: parsed.data.name,
      email: parsed.data.email,
      password: temporaryPassword,
      roleId: parsed.data.roleId,
      plantScope: parsed.data.plantScope,
      status: 'active' as const,
      mustChangePassword: true,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    mockState.users.unshift(record);
    recordAudit({
      actor: auth.actor,
      targetResource: 'user',
      targetId: record.id,
      action: 'create',
      summary: `Created user ${record.name}`,
      before: null,
      after: { name: record.name, email: record.email, roleId: record.roleId },
    });
    return HttpResponse.json(
      { success: true, data: { user: toUserDto(record), temporaryPassword } },
      { status: 201 },
    );
  }),

  http.patch('/api/users/:id', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.USERS_UPDATE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateUserRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid user update.');

    const user = mockState.users.find((u) => u.id === String(params.id));
    if (!user) return fail(404, 'NOT_FOUND', 'User not found.');
    if (user.version !== parsed.data.version) {
      return fail(
        409,
        'CONCURRENCY_CONFLICT',
        'This user was modified by someone else. Refresh and retry.',
      );
    }

    const adminRole = mockState.roles.find((r) => r.key === 'admin');
    if (parsed.data.roleId && parsed.data.roleId !== user.roleId) {
      if (user.id === auth.actor.id) {
        return fail(409, 'SELF_DEMOTION_FORBIDDEN', 'You cannot change your own role.');
      }
      if (adminRole && user.roleId === adminRole.id && user.status === 'active') {
        const otherAdmins = mockState.users.filter(
          (u) => u.roleId === adminRole.id && u.status === 'active' && u.id !== user.id,
        );
        if (otherAdmins.length === 0) {
          return fail(409, 'LAST_ADMIN_PROTECTED', 'At least one active Admin must remain.');
        }
      }
    }

    const before = { name: user.name, roleId: user.roleId, plantScope: user.plantScope };
    if (parsed.data.name !== undefined) user.name = parsed.data.name;
    if (parsed.data.roleId !== undefined) user.roleId = parsed.data.roleId;
    if (parsed.data.plantScope !== undefined) user.plantScope = parsed.data.plantScope;
    user.version += 1;
    user.updatedAt = new Date().toISOString();

    recordAudit({
      actor: auth.actor,
      targetResource: 'user',
      targetId: user.id,
      action: 'update',
      summary: `Updated user ${user.name}`,
      before,
      after: { name: user.name, roleId: user.roleId, plantScope: user.plantScope },
    });
    return HttpResponse.json({ success: true, data: toUserDto(user) });
  }),

  http.patch('/api/users/:id/status', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.USERS_DEACTIVATE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateUserStatusRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid status payload.');

    const user = mockState.users.find((u) => u.id === String(params.id));
    if (!user) return fail(404, 'NOT_FOUND', 'User not found.');
    if (user.id === auth.actor.id && parsed.data.status === 'inactive') {
      return fail(409, 'SELF_DEACTIVATION_FORBIDDEN', 'You cannot deactivate your own account.');
    }
    const adminRole = mockState.roles.find((r) => r.key === 'admin');
    if (
      parsed.data.status === 'inactive' &&
      adminRole &&
      user.roleId === adminRole.id &&
      user.status === 'active'
    ) {
      const otherAdmins = mockState.users.filter(
        (u) => u.roleId === adminRole.id && u.status === 'active' && u.id !== user.id,
      );
      if (otherAdmins.length === 0) {
        return fail(409, 'LAST_ADMIN_PROTECTED', 'At least one active Admin must remain.');
      }
    }

    const beforeStatus = user.status;
    user.status = parsed.data.status;
    user.version += 1;
    user.updatedAt = new Date().toISOString();
    recordAudit({
      actor: auth.actor,
      targetResource: 'user',
      targetId: user.id,
      action: 'status_change',
      summary: `${parsed.data.status === 'active' ? 'Reactivated' : 'Deactivated'} ${user.name}`,
      before: { status: beforeStatus },
      after: { status: user.status },
    });
    return HttpResponse.json({ success: true, data: toUserDto(user) });
  }),

  http.post('/api/users/:id/reset-password', ({ params }) => {
    const auth = requireAuth(PERMISSIONS.USERS_PASSWORD_RESET);
    if ('error' in auth) return auth.error;
    const user = mockState.users.find((u) => u.id === String(params.id));
    if (!user) return fail(404, 'NOT_FOUND', 'User not found.');

    const temporaryPassword = `Rst${Math.random().toString(36).slice(2, 8)}!7B`;
    user.password = temporaryPassword;
    user.mustChangePassword = true;
    user.version += 1;
    user.updatedAt = new Date().toISOString();
    recordAudit({
      actor: auth.actor,
      targetResource: 'user',
      targetId: user.id,
      action: 'password_reset',
      summary: `Reset password for ${user.name}`,
      before: null,
      after: { mustChangePassword: true },
    });
    return HttpResponse.json({
      success: true,
      data: { userId: user.id, temporaryPassword, mustChangePassword: true },
    });
  }),

  http.get('/api/roles', () => {
    const auth = requireAuth(PERMISSIONS.ROLES_READ);
    if ('error' in auth) return auth.error;
    const data = mockState.roles.map((r) => ({
      ...r,
      userCount: mockState.users.filter((u) => u.roleId === r.id).length,
    }));
    return HttpResponse.json({ success: true, data });
  }),

  http.post('/api/roles', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.ROLES_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = CreateRoleRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid role details.');

    const key = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    if (
      mockState.roles.some(
        (r) => r.key === key || r.name.toLowerCase() === parsed.data.name.toLowerCase(),
      )
    ) {
      return fail(409, 'ROLE_NAME_EXISTS', 'A role with this name already exists.');
    }
    const now = new Date().toISOString();
    const role = {
      id: generateId('65ff'),
      key,
      name: parsed.data.name,
      description: parsed.data.description,
      isSystem: false,
      permissions: Array.from(new Set(parsed.data.permissions)),
      createdAt: now,
      updatedAt: now,
    };
    mockState.roles.push(role);
    recordAudit({
      actor: auth.actor,
      targetResource: 'role',
      targetId: role.id,
      action: 'create',
      summary: `Created role ${role.name}`,
      before: null,
      after: { name: role.name, permissions: role.permissions },
    });
    return HttpResponse.json({ success: true, data: { ...role, userCount: 0 } }, { status: 201 });
  }),

  http.patch('/api/roles/:id', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.ROLES_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateRoleRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid role update.');

    const role = mockState.roles.find((r) => r.id === String(params.id));
    if (!role) return fail(404, 'NOT_FOUND', 'Role not found.');
    if (role.isSystem && role.key === 'admin') {
      return fail(409, 'SYSTEM_ROLE_PROTECTED', 'The Admin system role cannot be modified.');
    }

    const before = {
      name: role.name,
      description: role.description,
      permissions: [...role.permissions],
    };
    if (!role.isSystem && parsed.data.name !== undefined) role.name = parsed.data.name;
    if (parsed.data.description !== undefined) role.description = parsed.data.description;
    role.permissions = Array.from(new Set(parsed.data.permissions));
    role.updatedAt = new Date().toISOString();
    recordAudit({
      actor: auth.actor,
      targetResource: 'role',
      targetId: role.id,
      action: 'role_update',
      summary: `Updated permissions for ${role.name}`,
      before,
      after: { name: role.name, description: role.description, permissions: role.permissions },
    });
    return HttpResponse.json({
      success: true,
      data: { ...role, userCount: mockState.users.filter((u) => u.roleId === role.id).length },
    });
  }),

  http.get('/api/permissions', () => {
    const auth = requireAuth(PERMISSIONS.ROLES_READ);
    if ('error' in auth) return auth.error;
    return HttpResponse.json({ success: true, data: PERMISSION_CATALOG });
  }),

  http.get('/api/audit-logs', ({ request }) => {
    const auth = requireAuth(PERMISSIONS.AUDIT_READ);
    if ('error' in auth) return auth.error;
    const url = new URL(request.url);
    const parsed = AuditLogListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid audit query.');

    const { page, limit, targetResource, targetId } = parsed.data;
    const filtered = mockState.auditLogs.filter((entry) => {
      if (targetResource && entry.targetResource !== targetResource) return false;
      if (targetId && entry.targetId !== targetId) return false;
      return true;
    });
    const total = filtered.length;
    const start = (page - 1) * limit;
    return HttpResponse.json({
      success: true,
      data: filtered.slice(start, start + limit),
      meta: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
    });
  }),
];
