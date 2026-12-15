import {
  type ApiErrorCode,
  ChangePasswordRequestSchema,
  CreateRoleRequestSchema,
  CreateUserRequestSchema,
  DashboardSummaryQuerySchema,
  LoginRequestSchema,
  OrdersListQuerySchema,
  PERMISSION_CATALOG,
  PERMISSIONS,
  ReorderStagesInputSchema,
  ToggleStageParallelInputSchema,
  UpdateOrderStageSlaInputSchema,
  UpdateRoleRequestSchema,
  UpdateStageTargetDaysInputSchema,
  UpdateUserRequestSchema,
  UpdateUserStatusRequestSchema,
  UserListQuerySchema,
  AuditLogListQuerySchema,
  applyParallelToggle,
  computeStageSlaStatus,
  hasPermission,
  resolveEffectivePermissions,
  CreateProductBrandInputSchema,
  ProductListQuerySchema,
  UpdateProductBrandInputSchema,
  UpdateProductStatusInputSchema,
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

function mapMockOrderDto(
  order: (typeof mockState.orders)[number],
  st?: (typeof mockState.stages)[number],
) {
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

  const effectiveDays = order.stageCompletionDays ?? st?.targetDays ?? null;
  const sla = computeStageSlaStatus(order.stageStartedAt, effectiveDays, order.status);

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
    stageStartedAt: order.stageStartedAt,
    stageCompletionDays: effectiveDays,
    stageDueAt: sla.dueAt,
    slaState: sla.state,
    daysRemaining: sla.daysRemaining,
    overdueDays: sla.overdueDays,
    slaLabel: sla.badgeLabel,
    badges,
  };
}

function recordAudit(params: {
  actor: { id: string; name: string; email: string };
  targetResource: 'user' | 'role' | 'stage' | 'order' | 'product';
  targetId: string;
  action:
    | 'create'
    | 'update'
    | 'status_change'
    | 'password_reset'
    | 'role_update'
    | 'stage_reorder'
    | 'stage_parallel_toggle'
    | 'stage_target_days_update'
    | 'order_sla_update';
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
      .map((order) => mapMockOrderDto(order, stageMap.get(order.stageKey)));

    let overdueTotal = 0;
    let dueSoonTotal = 0;
    const stageSlaBuckets = new Map<
      string,
      { pendingCount: number; overdueCount: number; dueSoonCount: number }
    >();

    for (const order of scopedOrders) {
      if (order.status !== 'ACTIVE') continue;
      const dto = mapMockOrderDto(order, stageMap.get(order.stageKey));
      const bucket = stageSlaBuckets.get(order.stageKey) ?? {
        pendingCount: 0,
        overdueCount: 0,
        dueSoonCount: 0,
      };
      bucket.pendingCount += 1;
      if (dto.slaState === 'overdue') {
        bucket.overdueCount += 1;
        overdueTotal += 1;
      } else if (dto.slaState === 'due_soon') {
        bucket.dueSoonCount += 1;
        dueSoonTotal += 1;
      }
      stageSlaBuckets.set(order.stageKey, bucket);
    }

    return HttpResponse.json({
      success: true,
      data: {
        kpis: {
          total: scopedOrders.length,
          active,
          dispatched,
          cancelled,
          overdue: overdueTotal,
          dueSoon: dueSoonTotal,
        },
        stages: orderedStages,
        pipelineCounts: orderedStages.map((s) => {
          const bucket = stageSlaBuckets.get(s.key) ?? {
            pendingCount: 0,
            overdueCount: 0,
            dueSoonCount: 0,
          };
          return {
            ...s,
            count: counts.get(s.key) ?? 0,
            pendingCount: bucket.pendingCount,
            overdueCount: bucket.overdueCount,
            dueSoonCount: bucket.dueSoonCount,
          };
        }),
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

  http.patch('/api/stages/:id/target-days', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateStageTargetDaysInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid completion days.');

    const stage = mockState.stages.find((s) => s.id === String(params.id));
    if (!stage) return fail(404, 'NOT_FOUND', 'Stage not found.');
    if (stage.isTerminal) {
      return fail(409, 'SYSTEM_ROLE_PROTECTED', 'Terminal stages do not track completion days.');
    }

    const before = { targetDays: stage.targetDays };
    stage.targetDays = parsed.data.targetDays;
    stage.version += 1;
    recordAudit({
      actor: auth.actor,
      targetResource: 'stage',
      targetId: stage.id,
      action: 'stage_target_days_update',
      summary: `Updated ${stage.label} completion days to ${parsed.data.targetDays}`,
      before,
      after: { targetDays: stage.targetDays },
    });

    const sortedStages = [...mockState.stages].sort((a, b) => a.displayOrder - b.displayOrder);
    return HttpResponse.json({ success: true, data: sortedStages });
  }),

  http.get('/api/orders', ({ request }) => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    const actorUser = auth.actor;
    const actorRole = mockState.roles.find((r) => r.id === actorUser.roleId);
    const perms = resolveEffectivePermissions(
      actorRole?.permissions ?? [],
      actorUser.status === 'active',
    );
    const canViewOrders =
      hasPermission(perms, PERMISSIONS.ORDERS_READ) ||
      hasPermission(perms, PERMISSIONS.DASHBOARD_READ) ||
      mockState.stages.some((s) => hasPermission(perms, s.requiredPermission));
    if (!canViewOrders) {
      return fail(403, 'FORBIDDEN', 'You do not have permission to view orders.');
    }

    const url = new URL(request.url);
    const parsed = OrdersListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid orders query.');

    const { page, limit, plant, stage, sla, search } = parsed.data;
    const stageMap = new Map(mockState.stages.map((s) => [s.key, s]));
    const searchLower = search?.toLowerCase();

    const mapped = mockState.orders
      .filter((order) => {
        if (plant !== 'All' && order.plant !== plant) return false;
        if (plant === 'All' && actorUser && actorUser.plantScope !== 'All') {
          if (order.plant !== actorUser.plantScope) return false;
        }
        if (stage && stage !== 'all' && order.stageKey !== stage) return false;
        if (
          searchLower &&
          !order.orderNo.toLowerCase().includes(searchLower) &&
          !order.party.toLowerCase().includes(searchLower) &&
          !order.brand.toLowerCase().includes(searchLower)
        ) {
          return false;
        }
        return true;
      })
      .map((order) => mapMockOrderDto(order, stageMap.get(order.stageKey)))
      .filter((dto) => {
        if (sla === 'overdue') return dto.slaState === 'overdue';
        if (sla === 'due_soon') return dto.slaState === 'due_soon';
        return true;
      })
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate));

    const total = mapped.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    return HttpResponse.json({
      success: true,
      data: mapped.slice(start, start + limit),
      meta: { page, limit, total, totalPages },
    });
  }),

  http.patch('/api/orders/:id/stage-sla', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateOrderStageSlaInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid completion days.');

    const order = mockState.orders.find((o) => o.id === String(params.id));
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    if (order.status !== 'ACTIVE') {
      return fail(409, 'CONFLICT', 'Only active orders track stage completion days.');
    }

    const st = mockState.stages.find((s) => s.key === order.stageKey);
    const before = {
      stageCompletionDays: order.stageCompletionDays ?? st?.targetDays ?? null,
      stageStartedAt: order.stageStartedAt,
    };
    order.stageCompletionDays = parsed.data.stageCompletionDays;
    if (parsed.data.stageStartedAt) {
      order.stageStartedAt = parsed.data.stageStartedAt;
    }
    recordAudit({
      actor: auth.actor,
      targetResource: 'order',
      targetId: order.id,
      action: 'order_sla_update',
      summary: `Updated completion days for ${order.orderNo} to ${parsed.data.stageCompletionDays} days`,
      before,
      after: {
        stageCompletionDays: order.stageCompletionDays,
        stageStartedAt: order.stageStartedAt,
      },
    });

    return HttpResponse.json({
      success: true,
      data: mapMockOrderDto(order, st),
    });
  }),

  http.get('/api/products/lookups', () => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_READ);
    if ('error' in auth) return auth.error;
    return HttpResponse.json({
      success: true,
      data: {
        packings: mockState.packings,
        tabletShapes: mockState.tabletShapes,
        manufacturers: mockState.manufacturers,
      },
    });
  }),

  http.get('/api/products', ({ request }) => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_READ);
    if ('error' in auth) return auth.error;
    const url = new URL(request.url);
    const parsed = ProductListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid product query.');

    const { page, limit, search, plant, productType, market, status } = parsed.data;
    const searchLower = search?.toLowerCase();
    const filtered = mockState.products
      .filter((p) => {
        if (plant !== 'All' && p.plant !== plant) return false;
        if (
          plant === 'All' &&
          auth.actor.plantScope !== 'All' &&
          p.plant !== auth.actor.plantScope
        ) {
          return false;
        }
        if (productType && p.productType !== productType) return false;
        if (market && p.market !== market) return false;
        if (status && p.status !== status) return false;
        if (!searchLower) return true;
        return (
          (p.brandName ?? '').toLowerCase().includes(searchLower) ||
          p.genericName.toLowerCase().includes(searchLower) ||
          p.packageStyle.toLowerCase().includes(searchLower)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    return HttpResponse.json({
      success: true,
      data: filtered.slice(start, start + limit),
      meta: { page, limit, total, totalPages },
    });
  }),

  http.get('/api/products/:id', ({ params }) => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_READ);
    if ('error' in auth) return auth.error;
    const product = mockState.products.find((p) => p.id === String(params.id));
    if (!product) return fail(404, 'NOT_FOUND', 'Product brand not found.');
    return HttpResponse.json({ success: true, data: product });
  }),

  http.post('/api/products', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = CreateProductBrandInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid product specification.');

    const input = parsed.data;
    const manufacturer = mockState.manufacturers.find((m) => m.id === input.manufacturerId);
    if (!manufacturer) return fail(404, 'NOT_FOUND', 'Selected manufacturer not found.');
    const packingMaster = input.packingMasterId
      ? (mockState.packings.find((pk) => pk.id === input.packingMasterId) ?? null)
      : null;
    if (input.packingMasterId && !packingMaster) {
      return fail(404, 'NOT_FOUND', 'Selected packing specification not found.');
    }
    const tabletShapeMaster = input.tabletShapeMasterId
      ? (mockState.tabletShapes.find((ts) => ts.id === input.tabletShapeMasterId) ?? null)
      : null;
    if (input.tabletShapeMasterId && !tabletShapeMaster) {
      return fail(404, 'NOT_FOUND', 'Selected tablet shape not found.');
    }

    const now = new Date().toISOString();
    const created = {
      id: generateId('65b3'),
      plant: input.plant,
      productType: input.productType,
      isBrandNameAvailable: input.isBrandNameAvailable,
      brandName: input.isBrandNameAvailable ? (input.brandName ?? null) : null,
      genericName: input.genericName,
      packageStyle: input.packageStyle,
      packingMaster,
      tabletShapeMaster,
      capsuleSize: input.capsuleSize ?? null,
      capsuleColor: input.capsuleColor ?? null,
      capsuleRemark: input.capsuleRemark ?? null,
      bottleSpec: input.bottleSpec ?? null,
      drySyrupCapSpec: input.drySyrupCapSpec ?? null,
      sealingCapSpec: input.sealingCapSpec ?? null,
      measuringCapSpec: input.measuringCapSpec ?? null,
      lotionCapSpec: input.lotionCapSpec ?? null,
      labelSpec: input.labelSpec ?? null,
      externalSpec: input.externalSpec ?? null,
      manufacturer,
      hasLicenceNo: input.hasLicenceNo,
      hasNeutralCode: input.hasNeutralCode,
      market: input.market,
      mrp: input.market === 'Domestic' ? (input.mrp?.trim() ?? null) : null,
      shelfLifeMonths: input.shelfLifeMonths,
      packagingOptions: {
        ...input.packagingOptions,
        monoBoxQty:
          input.productType === 'Capsule' && input.packagingOptions.monoBox
            ? input.packagingOptions.monoBoxQty
            : undefined,
        batches: input.packagingOptions.hasBatchNo ? input.packagingOptions.batches : [],
      },
      status: 'active' as const,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    mockState.products.unshift(created);
    recordAudit({
      actor: auth.actor,
      targetResource: 'product',
      targetId: created.id,
      action: 'create',
      summary: `Created product ${created.brandName ?? created.genericName}`,
      before: null,
      after: {
        plant: created.plant,
        productType: created.productType,
        brandName: created.brandName,
      },
    });
    return HttpResponse.json({ success: true, data: created }, { status: 201 });
  }),

  http.patch('/api/products/:id', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateProductBrandInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid product update.');

    const existing = mockState.products.find((p) => p.id === String(params.id));
    if (!existing) return fail(404, 'NOT_FOUND', 'Product brand not found.');
    if (existing.version !== parsed.data.version) {
      return fail(409, 'CONCURRENCY_CONFLICT', 'Product was modified by another user. Refresh.');
    }

    const input = parsed.data;
    const manufacturer = mockState.manufacturers.find((m) => m.id === input.manufacturerId);
    if (!manufacturer) return fail(404, 'NOT_FOUND', 'Selected manufacturer not found.');
    const packingMaster = input.packingMasterId
      ? (mockState.packings.find((pk) => pk.id === input.packingMasterId) ?? null)
      : null;
    if (input.packingMasterId && !packingMaster) {
      return fail(404, 'NOT_FOUND', 'Selected packing specification not found.');
    }
    const tabletShapeMaster = input.tabletShapeMasterId
      ? (mockState.tabletShapes.find((ts) => ts.id === input.tabletShapeMasterId) ?? null)
      : null;
    if (input.tabletShapeMasterId && !tabletShapeMaster) {
      return fail(404, 'NOT_FOUND', 'Selected tablet shape not found.');
    }

    const before = {
      plant: existing.plant,
      productType: existing.productType,
      brandName: existing.brandName,
    };
    Object.assign(existing, {
      plant: input.plant,
      productType: input.productType,
      isBrandNameAvailable: input.isBrandNameAvailable,
      brandName: input.isBrandNameAvailable ? (input.brandName ?? null) : null,
      genericName: input.genericName,
      packageStyle: input.packageStyle,
      packingMaster,
      tabletShapeMaster,
      capsuleSize: input.capsuleSize ?? null,
      capsuleColor: input.capsuleColor ?? null,
      capsuleRemark: input.capsuleRemark ?? null,
      bottleSpec: input.bottleSpec ?? null,
      drySyrupCapSpec: input.drySyrupCapSpec ?? null,
      sealingCapSpec: input.sealingCapSpec ?? null,
      measuringCapSpec: input.measuringCapSpec ?? null,
      lotionCapSpec: input.lotionCapSpec ?? null,
      labelSpec: input.labelSpec ?? null,
      externalSpec: input.externalSpec ?? null,
      manufacturer,
      hasLicenceNo: input.hasLicenceNo,
      hasNeutralCode: input.hasNeutralCode,
      market: input.market,
      mrp: input.market === 'Domestic' ? (input.mrp?.trim() ?? null) : null,
      shelfLifeMonths: input.shelfLifeMonths,
      packagingOptions: {
        ...input.packagingOptions,
        monoBoxQty:
          input.productType === 'Capsule' && input.packagingOptions.monoBox
            ? input.packagingOptions.monoBoxQty
            : undefined,
        batches: input.packagingOptions.hasBatchNo ? input.packagingOptions.batches : [],
      },
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    });
    recordAudit({
      actor: auth.actor,
      targetResource: 'product',
      targetId: existing.id,
      action: 'update',
      summary: `Updated product ${existing.brandName ?? existing.genericName}`,
      before,
      after: {
        plant: existing.plant,
        productType: existing.productType,
        brandName: existing.brandName,
      },
    });
    return HttpResponse.json({ success: true, data: existing });
  }),

  http.patch('/api/products/:id/status', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateProductStatusInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid product status.');

    const existing = mockState.products.find((p) => p.id === String(params.id));
    if (!existing) return fail(404, 'NOT_FOUND', 'Product brand not found.');

    const beforeStatus = existing.status;
    existing.status = parsed.data.status;
    existing.version += 1;
    existing.updatedAt = new Date().toISOString();
    recordAudit({
      actor: auth.actor,
      targetResource: 'product',
      targetId: existing.id,
      action: 'status_change',
      summary: `${parsed.data.status === 'active' ? 'Activated' : 'Deactivated'} ${existing.brandName ?? existing.genericName}`,
      before: { status: beforeStatus },
      after: { status: existing.status },
    });
    return HttpResponse.json({ success: true, data: existing });
  }),
];
