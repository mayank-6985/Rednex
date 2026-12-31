import {
  AddOrderCommentInputSchema,
  type ApiErrorCode,
  CancelSalesOrderInputSchema,
  ChangePasswordRequestSchema,
  CreateRoleRequestSchema,
  CreateSalesOrderInputSchema,
  CreateStageInputSchema,
  CreateUserRequestSchema,
  DashboardSummaryQuerySchema,
  LoginRequestSchema,
  NextOrderNumberQuerySchema,
  type OrderBrandSnapshot,
  type OrderProcessStepDto,
  type OrderProcessStepInput,
  OrdersListQuerySchema,
  PERMISSIONS,
  ReorderStagesInputSchema,
  type StageStatusValue,
  ToggleStageParallelInputSchema,
  UpdateOrderProcessFlowInputSchema,
  UpdateOrderStageInputSchema,
  UpdateOrderStageSlaInputSchema,
  UpdateRoleRequestSchema,
  UpdateSalesOrderInputSchema,
  UpdateStageInputSchema,
  UpdateStageTargetDaysInputSchema,
  UpdateUserRequestSchema,
  UpdateUserStatusRequestSchema,
  UserListQuerySchema,
  applyParallelToggle,
  buildDefaultOrderProcessFlow,
  buildFullPermissionCatalog,
  calculateRequiredFoils,
  computeStageSlaStatus,
  formatNextOrderNumber,
  formatOrderQtyDisplay,
  generateOrderNumberPrefix,
  getProcessReadPermission,
  getProcessUpdatePermission,
  hasPermission,
  hasProcessReadAccess,
  hasTerminalBeforeNonTerminal,
  isBoxStripProductType,
  normalizeOrderProcessSteps,
  normalizeStageSequences,
  resolveEffectivePermissions,
  slugifyProcessKey,
  syncOrderExecutionState,
  CreateProductBrandInputSchema,
  ProductListQuerySchema,
  UpdateProductBrandInputSchema,
  UpdateProductStatusInputSchema,
  validateAndApplyReorder,
  validateDynamicStageData,
} from '@sanolet/contracts';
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

function resolveMockOrderProcessFlow(
  order: (typeof mockState.orders)[number],
): OrderProcessStepDto[] {
  if (order.processFlow && order.processFlow.length > 0) {
    return order.processFlow;
  }
  if (order.stageKey === 'unassigned') {
    return [];
  }
  const activeOrdered = [...mockState.stages]
    .filter((s) => s.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  return buildDefaultOrderProcessFlow(activeOrdered);
}

function getActiveMockOrderStageKeys(order: (typeof mockState.orders)[number]): string[] {
  if (order.activeStageKeys && order.activeStageKeys.length > 0) {
    return order.activeStageKeys;
  }
  if (
    order.status === 'ACTIVE' &&
    order.stageKey &&
    order.stageKey !== 'unassigned' &&
    order.stageKey !== 'cancelled'
  ) {
    return [order.stageKey];
  }
  return [];
}

function hydrateMockOrderProcessFlow(
  inputs: OrderProcessStepInput[],
  existingFlow?: readonly OrderProcessStepDto[],
): { ok: true; steps: OrderProcessStepDto[] } | { ok: false; response: ReturnType<typeof fail> } {
  const existingMap = new Map((existingFlow ?? []).map((step) => [step.stageKey, step]));
  const rawSteps: OrderProcessStepDto[] = [];
  for (const item of inputs) {
    const key = item.stageKey.trim().toLowerCase();
    const stageDef = mockState.stages.find((s) => s.key === key);
    const prev = existingMap.get(key);
    if (!stageDef && !prev) {
      return { ok: false, response: fail(404, 'NOT_FOUND', `Process "${key}" was not found.`) };
    }
    if (stageDef && !stageDef.isActive && !prev) {
      return {
        ok: false,
        response: fail(
          400,
          'VALIDATION_ERROR',
          `Archived process "${stageDef.label}" cannot be added.`,
        ),
      };
    }
    const isTerminal = stageDef?.isTerminal ?? prev?.isTerminal ?? false;
    rawSteps.push({
      stageKey: key,
      label: stageDef?.label ?? prev?.label ?? key,
      description: stageDef?.description ?? prev?.description ?? '',
      sequence: rawSteps.length + 1,
      displayOrder: rawSteps.length + 1,
      isParallel: Boolean(item.isParallel),
      parallelGroupId: item.isParallel ? (item.parallelGroupId ?? null) : null,
      isTerminal,
      isActive: stageDef?.isActive ?? prev?.isActive ?? true,
      colorToken: stageDef?.colorToken ?? prev?.colorToken ?? 'sky',
      targetDays: isTerminal
        ? null
        : item.targetDays !== undefined
          ? item.targetDays
          : (prev?.targetDays ?? stageDef?.targetDays ?? null),
      fields: stageDef?.fields ?? prev?.fields ?? [],
      startedAt: prev?.startedAt ?? null,
      completedAt: prev?.completedAt ?? null,
    });
  }
  const normalized = normalizeOrderProcessSteps(rawSteps);
  if (hasTerminalBeforeNonTerminal(normalized)) {
    return {
      ok: false,
      response: fail(
        409,
        'INVALID_STAGE_SEQUENCE',
        'Terminal dispatch steps must remain at the end of the order process flow.',
      ),
    };
  }
  return { ok: true, steps: normalized };
}

function mapMockOrderDto(
  order: (typeof mockState.orders)[number],
  st?: (typeof mockState.stages)[number],
) {
  const processFlow = resolveMockOrderProcessFlow(order);
  const flowMap = new Map(processFlow.map((step) => [step.stageKey, step]));
  const activeKeys = getActiveMockOrderStageKeys(order);
  const primaryFlowStep =
    flowMap.get(order.stageKey) ?? (activeKeys[0] ? flowMap.get(activeKeys[0]) : undefined);

  const badges: Array<{
    label: string;
    tone: 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';
  }> = [];
  if (order.status === 'CANCELLED') {
    badges.push({ label: 'Cancelled', tone: 'danger' });
  } else if (order.status === 'DISPATCHED') {
    badges.push({ label: 'Dispatched', tone: 'success' });
  } else if (activeKeys.length > 0) {
    for (const key of activeKeys) {
      const label =
        flowMap.get(key)?.label ?? mockState.stages.find((s) => s.key === key)?.label ?? key;
      badges.push({ label, tone: 'primary' });
    }
  } else {
    badges.push({ label: primaryFlowStep?.label ?? st?.label ?? order.stageKey, tone: 'primary' });
  }
  if (order.qaStatus === 'PENDING' && order.status !== 'CANCELLED') {
    badges.push({ label: 'QA Pending', tone: 'warning' });
  }

  const effectiveDays =
    order.stageCompletionDays ?? primaryFlowStep?.targetDays ?? st?.targetDays ?? null;
  const sla = computeStageSlaStatus(order.stageStartedAt, effectiveDays, order.status);
  const qtyDisplay =
    order.qtyNos && order.qtyNos > 0
      ? formatOrderQtyDisplay({
          productType: order.productType ?? null,
          qtyBox: order.qtyBox ?? null,
          qtyStrip: order.qtyStrip ?? null,
          qtyNos: order.qtyNos,
        })
      : undefined;

  const resolvedStageLabel =
    order.status === 'CANCELLED'
      ? 'Cancelled'
      : activeKeys.length > 1
        ? activeKeys
            .map(
              (k) => flowMap.get(k)?.label ?? mockState.stages.find((s) => s.key === k)?.label ?? k,
            )
            .join(' + ')
        : (primaryFlowStep?.label ?? st?.label ?? order.stageKey);

  return {
    id: order.id,
    orderNo: order.orderNo,
    party: order.party,
    brand: order.brand,
    plant: order.plant,
    productType: order.productType,
    qtyBox: order.qtyBox ?? null,
    qtyStrip: order.qtyStrip ?? null,
    qtyNos: order.qtyNos ?? null,
    qtyDisplay,
    stageKey: order.stageKey,
    activeStageKeys: activeKeys,
    processStepCount: processFlow.length > 0 ? processFlow.length : undefined,
    stageLabel: resolvedStageLabel,
    stageColorToken: primaryFlowStep?.colorToken ?? st?.colorToken ?? 'slate',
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

function getActorPermissions(actor: (typeof mockState.users)[number]): ReadonlySet<string> {
  const role = mockState.roles.find((r) => r.id === actor.roleId);
  return resolveEffectivePermissions(role?.permissions ?? [], actor.status === 'active');
}

function mapMockOrderDetailDto(
  order: (typeof mockState.orders)[number],
  st: (typeof mockState.stages)[number] | undefined,
  perms: ReadonlySet<string>,
) {
  const base = mapMockOrderDto(order, st);
  const canViewRates = hasPermission(perms, PERMISSIONS.ORDERS_RATE_READ);
  const accessibleStageKeys: string[] = [];
  const editableStageKeys: string[] = [];
  const stageData: Record<string, Record<string, unknown>> = {};
  const stageStatuses: Record<string, StageStatusValue> = {};

  const processFlow = resolveMockOrderProcessFlow(order);
  const activeStageSet = new Set(getActiveMockOrderStageKeys(order));
  const stageKeys =
    processFlow.length > 0
      ? processFlow.map((s) => s.stageKey)
      : Array.from(
          new Set([
            ...Object.keys(order.stageData ?? {}),
            ...Object.keys(order.stageStatuses ?? {}),
          ]),
        );

  for (const key of stageKeys) {
    const canRead = hasPermission(perms, getProcessReadPermission(key));
    const canUpdate = hasPermission(perms, getProcessUpdatePermission(key));
    if (canRead || canUpdate) {
      accessibleStageKeys.push(key);
      stageData[key] = order.stageData?.[key] ?? {};
    }
    if (canUpdate) editableStageKeys.push(key);

    const existing = order.stageStatuses?.[key];
    if (existing) {
      stageStatuses[key] = existing;
    } else if (order.status === 'DISPATCHED') {
      stageStatuses[key] = 'completed';
    } else if ((order.stageKey === key || activeStageSet.has(key)) && order.status === 'ACTIVE') {
      stageStatuses[key] = 'in_progress';
    } else {
      stageStatuses[key] = 'upcoming';
    }
  }

  const createdAt = order.createdAt ?? `${order.orderDate}T09:00:00.000Z`;
  return {
    ...base,
    productId: order.productId ?? null,
    brandSnapshot: order.brandSnapshot ?? null,
    printedFoilKg: order.printedFoilKg ?? null,
    baseFoilKg: order.baseFoilKg ?? null,
    shelfLifeMonths: order.shelfLifeMonths ?? order.brandSnapshot?.shelfLifeMonths ?? null,
    mfgCode: order.mfgCode ?? null,
    mrp: order.mrp ?? order.brandSnapshot?.mrp ?? null,
    rate: canViewRates ? (order.rate ?? null) : null,
    amount: canViewRates ? (order.amount ?? null) : null,
    remarks: order.remarks ?? null,
    cancelReason: order.cancelReason ?? null,
    version: order.version ?? 0,
    canViewRates,
    processFlow,
    accessibleStageKeys,
    editableStageKeys,
    stageStatuses,
    stageData,
    history: [...(order.history ?? [])].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    comments: [...(order.comments ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    createdAt,
    updatedAt: order.updatedAt ?? createdAt,
  };
}

function nextMockSequence(prefix: string): number {
  let maxSeq = 0;
  for (const order of mockState.orders) {
    if (order.orderNo.startsWith(prefix)) {
      const n = Number.parseInt(order.orderNo.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq + 1;
}

function countMockOrderRefsForStage(stageKey: string): number {
  const key = stageKey.trim().toLowerCase();
  return mockState.orders.filter((order) => {
    if (order.stageKey === key) return true;
    if (order.activeStageKeys?.includes(key)) return true;
    if (order.processFlow?.some((step) => step.stageKey === key)) return true;
    const status = order.stageStatuses?.[key];
    if (status === 'in_progress' || status === 'completed') return true;
    const data = order.stageData?.[key];
    return Boolean(data && Object.keys(data).length > 0);
  }).length;
}

function getStagesWithCounts() {
  return [...mockState.stages]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((stage) => ({
      ...stage,
      orderCount: countMockOrderRefsForStage(stage.key),
    }));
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
    return HttpResponse.json({ success: true, data: getStagesWithCounts() });
  }),

  http.post('/api/stages', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = CreateStageInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return fail(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid process definition.',
      );
    }
    const key = parsed.data.key ?? slugifyProcessKey(parsed.data.label);
    if (mockState.stages.some((s) => s.key === key)) {
      return fail(409, 'STAGE_KEY_EXISTS', `A process with key "${key}" already exists.`);
    }
    const created = {
      id: generateId('65e1'),
      key,
      label: parsed.data.label,
      description: parsed.data.description,
      sequence: mockState.stages.length + 1,
      displayOrder: mockState.stages.length + 1,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: parsed.data.isTerminal,
      isSystem: false,
      isTerminal: parsed.data.isTerminal,
      isActive: true,
      showInSidebar: parsed.data.showInSidebar,
      sidebarPath: `/orders?stage=${key}`,
      requiredPermission: getProcessReadPermission(key),
      colorToken: parsed.data.colorToken,
      targetDays: parsed.data.isTerminal ? null : parsed.data.targetDays,
      fields: parsed.data.fields,
      version: 0,
    };
    const combined = [...mockState.stages].sort((a, b) => a.displayOrder - b.displayOrder);
    if (!created.isTerminal) {
      const termIdx = combined.findIndex((s) => s.isActive && s.isTerminal);
      if (termIdx >= 0) combined.splice(termIdx, 0, created);
      else combined.push(created);
    } else {
      combined.push(created);
    }
    mockState.stages = normalizeStageSequences(combined);
    return HttpResponse.json({ success: true, data: getStagesWithCounts() }, { status: 201 });
  }),

  http.patch('/api/stages/reorder', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = ReorderStagesInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid stage reorder payload.');

    const result = validateAndApplyReorder(mockState.stages, parsed.data.orderedIds);
    if (!result.ok) return fail(409, result.code, result.message);

    mockState.stages = result.stages.map((s) => ({ ...s, version: s.version + 1 }));
    return HttpResponse.json({ success: true, data: getStagesWithCounts() });
  }),

  http.patch('/api/stages/:id', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateStageInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return fail(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid process update.',
      );
    }
    const existing = mockState.stages.find((s) => s.id === String(params.id));
    if (!existing) return fail(404, 'NOT_FOUND', 'Process not found.');
    if (existing.version !== parsed.data.version) {
      return fail(409, 'CONCURRENCY_CONFLICT', 'Process was modified. Refresh and retry.');
    }
    const nextIsTerminal = parsed.data.isTerminal ?? existing.isTerminal;
    const nextIsActive = parsed.data.isActive ?? existing.isActive;
    const breakPairing = (!nextIsActive || nextIsTerminal) && existing.parallelGroupId !== null;
    const wasArchived = !existing.isActive;

    existing.label = parsed.data.label ?? existing.label;
    existing.description = parsed.data.description ?? existing.description;
    existing.colorToken = parsed.data.colorToken ?? existing.colorToken;
    existing.isTerminal = nextIsTerminal;
    existing.isActive = nextIsActive;
    existing.showInSidebar = nextIsActive
      ? (parsed.data.showInSidebar ?? existing.showInSidebar)
      : false;
    existing.targetDays = nextIsTerminal
      ? null
      : parsed.data.targetDays !== undefined
        ? parsed.data.targetDays
        : existing.targetDays;
    existing.fields = parsed.data.fields ?? existing.fields;
    existing.version += 1;

    if (breakPairing) {
      existing.isParallel = false;
      existing.parallelGroupId = null;
      existing.isSequenceLocked = nextIsTerminal;
    }

    let ordered = [...mockState.stages].sort((a, b) => a.displayOrder - b.displayOrder);
    if (wasArchived && nextIsActive && !nextIsTerminal) {
      const without = ordered.filter((s) => s.id !== existing.id);
      const termIdx = without.findIndex((s) => s.isActive && s.isTerminal);
      if (termIdx >= 0) {
        without.splice(termIdx, 0, existing);
        ordered = without;
      }
    }
    mockState.stages = normalizeStageSequences(ordered);
    return HttpResponse.json({ success: true, data: getStagesWithCounts() });
  }),

  http.delete('/api/stages/:id', ({ params }) => {
    const auth = requireAuth(PERMISSIONS.WORKFLOW_MANAGE);
    if ('error' in auth) return auth.error;
    const existing = mockState.stages.find((s) => s.id === String(params.id));
    if (!existing) return fail(404, 'NOT_FOUND', 'Process not found.');
    const refCount = countMockOrderRefsForStage(existing.key);
    if (refCount > 0) {
      return fail(
        409,
        'STAGE_IN_USE',
        `Cannot delete "${existing.label}" because ${refCount} ${refCount === 1 ? 'order references' : 'orders reference'} it. Archive it instead.`,
      );
    }
    mockState.stages = normalizeStageSequences(
      mockState.stages
        .filter((s) => s.id !== existing.id)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    );
    const removeSet = new Set([
      getProcessReadPermission(existing.key),
      getProcessUpdatePermission(existing.key),
    ]);
    for (const role of mockState.roles) {
      role.permissions = role.permissions.filter((p) => !removeSet.has(p));
    }
    return HttpResponse.json({
      success: true,
      data: { id: existing.id, key: existing.key, deleted: true as const },
    });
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

    mockState.stages = result.stages.map((s) => ({ ...s, version: s.version + 1 }));
    return HttpResponse.json({ success: true, data: getStagesWithCounts() });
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
      if (order.status === 'CANCELLED') continue;
      if (order.status === 'DISPATCHED') {
        counts.set(order.stageKey, (counts.get(order.stageKey) ?? 0) + 1);
      } else {
        for (const activeKey of getActiveMockOrderStageKeys(order)) {
          counts.set(activeKey, (counts.get(activeKey) ?? 0) + 1);
        }
      }
    }

    const searchLower = search?.toLowerCase() ?? '';
    const recentOrders = scopedOrders
      .filter((order) => {
        if (stage) {
          const activeKeys = getActiveMockOrderStageKeys(order);
          if (order.stageKey !== stage && !activeKeys.includes(stage)) return false;
        }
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
      if (dto.slaState === 'overdue') overdueTotal += 1;
      else if (dto.slaState === 'due_soon') dueSoonTotal += 1;
      for (const activeKey of getActiveMockOrderStageKeys(order)) {
        const bucket = stageSlaBuckets.get(activeKey) ?? {
          pendingCount: 0,
          overdueCount: 0,
          dueSoonCount: 0,
        };
        bucket.pendingCount += 1;
        if (dto.slaState === 'overdue') bucket.overdueCount += 1;
        else if (dto.slaState === 'due_soon') bucket.dueSoonCount += 1;
        stageSlaBuckets.set(activeKey, bucket);
      }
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

    if (parsed.data.name !== undefined) user.name = parsed.data.name;
    if (parsed.data.email !== undefined) {
      const normalizedEmail = parsed.data.email.trim().toLowerCase();
      if (mockState.users.some((u) => u.id !== user.id && u.email === normalizedEmail)) {
        return fail(409, 'EMAIL_ALREADY_EXISTS', 'A user with this email address already exists.');
      }
      user.email = normalizedEmail;
    }
    if (parsed.data.roleId !== undefined) user.roleId = parsed.data.roleId;
    if (parsed.data.plantScope !== undefined) user.plantScope = parsed.data.plantScope;
    user.version += 1;
    user.updatedAt = new Date().toISOString();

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

    user.status = parsed.data.status;
    user.version += 1;
    user.updatedAt = new Date().toISOString();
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

    if (!role.isSystem && parsed.data.name !== undefined) role.name = parsed.data.name;
    if (parsed.data.description !== undefined) role.description = parsed.data.description;
    role.permissions = Array.from(new Set(parsed.data.permissions));
    role.updatedAt = new Date().toISOString();
    return HttpResponse.json({
      success: true,
      data: { ...role, userCount: mockState.users.filter((u) => u.roleId === role.id).length },
    });
  }),

  http.get('/api/permissions', () => {
    const auth = requireAuth(PERMISSIONS.ROLES_READ);
    if ('error' in auth) return auth.error;
    return HttpResponse.json({
      success: true,
      data: buildFullPermissionCatalog(mockState.stages),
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
    if (!stage) return fail(404, 'NOT_FOUND', 'Process not found.');
    if (stage.isTerminal) {
      return fail(409, 'SYSTEM_ROLE_PROTECTED', 'Final stages do not track completion days.');
    }

    stage.targetDays = parsed.data.targetDays;
    stage.version += 1;
    return HttpResponse.json({ success: true, data: getStagesWithCounts() });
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
    const globalRead =
      hasPermission(perms, PERMISSIONS.ORDERS_READ) ||
      hasPermission(perms, PERMISSIONS.DASHBOARD_READ);
    const permittedKeys = globalRead
      ? []
      : mockState.stages.filter((s) => hasProcessReadAccess(perms, s.key)).map((s) => s.key);
    if (!globalRead && permittedKeys.length === 0) {
      return fail(403, 'FORBIDDEN', 'You do not have permission to view orders.');
    }

    const url = new URL(request.url);
    const parsed = OrdersListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid orders query.');

    const { page, limit, plant, stage, status, sla, fromDate, toDate, search } = parsed.data;
    const stageMap = new Map(mockState.stages.map((s) => [s.key, s]));
    const searchLower = search?.toLowerCase();
    const statusLower = status && status !== 'all' ? status.toLowerCase() : null;

    if (!globalRead) {
      const requestedStage =
        statusLower && !['cancelled', 'dispatched', 'active'].includes(statusLower)
          ? statusLower
          : !statusLower && stage && stage !== 'all'
            ? stage.toLowerCase()
            : null;
      if (requestedStage && !permittedKeys.includes(requestedStage)) {
        return fail(
          403,
          'FORBIDDEN',
          `You do not have permission to view orders in the ${requestedStage} process.`,
        );
      }
    }

    const mapped = mockState.orders
      .filter((order) => {
        if (!globalRead) {
          const flowKeys = resolveMockOrderProcessFlow(order).map((s) => s.stageKey);
          const candidateKeys = new Set([
            ...flowKeys,
            ...getActiveMockOrderStageKeys(order),
            order.stageKey,
          ]);
          if (!permittedKeys.some((k) => candidateKeys.has(k))) return false;
        }
        if (plant !== 'All' && order.plant !== plant) return false;
        if (plant === 'All' && actorUser && actorUser.plantScope !== 'All') {
          if (order.plant !== actorUser.plantScope) return false;
        }
        if (statusLower === 'cancelled' && order.status !== 'CANCELLED') return false;
        else if (statusLower === 'dispatched' && order.status !== 'DISPATCHED') return false;
        else if (statusLower === 'active' && order.status !== 'ACTIVE') return false;
        else if (
          statusLower &&
          !['cancelled', 'dispatched', 'active'].includes(statusLower) &&
          order.stageKey !== statusLower &&
          !getActiveMockOrderStageKeys(order).includes(statusLower)
        ) {
          return false;
        } else if (
          !statusLower &&
          stage &&
          stage !== 'all' &&
          order.stageKey !== stage &&
          !getActiveMockOrderStageKeys(order).includes(stage)
        ) {
          return false;
        }
        if (fromDate && order.orderDate < fromDate) return false;
        if (toDate && order.orderDate > toDate) return false;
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

  http.get('/api/orders/next-number', ({ request }) => {
    const auth = requireAuth(PERMISSIONS.ORDERS_CREATE);
    if ('error' in auth) return auth.error;
    const url = new URL(request.url);
    const parsed = NextOrderNumberQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid order number query.');
    const dateStr = parsed.data.orderDate ?? new Date().toISOString().slice(0, 10);
    const prefix = generateOrderNumberPrefix(parsed.data.plant, parsed.data.productType, dateStr);
    const sequence = nextMockSequence(prefix);
    return HttpResponse.json({
      success: true,
      data: { prefix, nextOrderNo: formatNextOrderNumber(prefix, sequence), sequence },
    });
  }),

  http.post('/api/orders', async ({ request }) => {
    const auth = requireAuth(PERMISSIONS.ORDERS_CREATE);
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const parsed = CreateSalesOrderInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return fail(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid order.');
    }
    const input = parsed.data;
    const canWriteRates = hasPermission(perms, PERMISSIONS.ORDERS_RATE_READ);
    if (input.rate !== undefined && input.rate !== null && !canWriteRates) {
      return fail(403, 'FORBIDDEN', 'You do not have permission to set order rates.');
    }
    const product = mockState.products.find(
      (p) => p.id === input.productId && p.status === 'active',
    );
    if (!product || product.plant !== input.plant || product.productType !== input.productType) {
      return fail(400, 'VALIDATION_ERROR', 'Selected brand does not match plant and product type.');
    }
    const activeStages = [...mockState.stages]
      .filter((s) => s.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    let resolvedFlow: OrderProcessStepDto[];
    if (input.processFlow !== undefined) {
      const hydrated = hydrateMockOrderProcessFlow(input.processFlow);
      if (!hydrated.ok) return hydrated.response;
      resolvedFlow = hydrated.steps;
    } else {
      resolvedFlow = buildDefaultOrderProcessFlow(activeStages);
    }
    const prefix = generateOrderNumberPrefix(input.plant, input.productType, input.orderDate);
    const orderNo = formatNextOrderNumber(prefix, nextMockSequence(prefix));
    const foils = isBoxStripProductType(input.productType)
      ? calculateRequiredFoils(input.qtyNos, product.packingMaster)
      : { printedFoilKg: null, baseFoilKg: null };
    const rate = canWriteRates ? (input.rate ?? null) : null;
    const amount = rate !== null ? Math.round(rate * input.qtyNos * 100) / 100 : null;
    const now = new Date().toISOString();
    const initialStatuses: Record<string, StageStatusValue> = {};
    for (const step of resolvedFlow) {
      initialStatuses[step.stageKey] = 'upcoming';
    }
    const synced = syncOrderExecutionState({
      processFlow: resolvedFlow,
      stageStatuses: initialStatuses,
      orderStatus: 'ACTIVE',
      nowIso: now,
    });
    const firstStage = mockState.stages.find((s) => s.key === synced.stageKey);
    const brandSnapshot: OrderBrandSnapshot = {
      productId: product.id,
      plant: product.plant,
      productType: product.productType,
      brandName: product.brandName,
      genericName: product.genericName,
      packageStyle: product.packageStyle,
      packingMaster: product.packingMaster,
      tabletShapeMaster: product.tabletShapeMaster,
      capsuleSize: product.capsuleSize,
      capsuleColor: product.capsuleColor,
      capsuleRemark: product.capsuleRemark,
      bottleSpec: product.bottleSpec,
      drySyrupCapSpec: product.drySyrupCapSpec,
      sealingCapSpec: product.sealingCapSpec,
      measuringCapSpec: product.measuringCapSpec,
      lotionCapSpec: product.lotionCapSpec,
      labelSpec: product.labelSpec,
      externalSpec: product.externalSpec,
      manufacturer: product.manufacturer,
      hasLicenceNo: product.hasLicenceNo,
      hasNeutralCode: product.hasNeutralCode,
      market: product.market,
      mrp: product.mrp,
      shelfLifeMonths: product.shelfLifeMonths,
      packagingOptions: product.packagingOptions,
    };
    const record = {
      id: generateId('65c0'),
      orderNo,
      party: input.partyName.trim(),
      brand: product.brandName
        ? `${product.brandName} (${product.genericName})`
        : product.genericName,
      plant: input.plant,
      productType: input.productType,
      productId: product.id,
      brandSnapshot,
      qtyBox: isBoxStripProductType(input.productType) ? (input.qtyBox ?? null) : null,
      qtyStrip: isBoxStripProductType(input.productType) ? (input.qtyStrip ?? null) : null,
      qtyNos: input.qtyNos,
      printedFoilKg: foils.printedFoilKg,
      baseFoilKg: foils.baseFoilKg,
      shelfLifeMonths: input.shelfLifeMonths,
      mfgCode: null,
      mrp: product.mrp,
      rate,
      amount,
      remarks: input.remarks?.trim() || null,
      cancelReason: null,
      stageKey: synced.stageKey,
      activeStageKeys: synced.activeStageKeys,
      processFlow: synced.processFlow,
      status: 'ACTIVE' as const,
      qaStatus: 'PENDING' as const,
      orderDate: input.orderDate,
      stageStartedAt: synced.stageStartedAt,
      stageCompletionDays: synced.stageCompletionDays,
      stageStatuses: synced.stageStatuses,
      stageData: {},
      history: [
        {
          id: generateId('65h0'),
          action: 'order_created' as const,
          summary: `Created sales order ${orderNo} at ${firstStage?.label ?? synced.stageKey}`,
          actorName: auth.actor.name,
          actorEmail: auth.actor.email,
          stageKey: synced.stageKey,
          timestamp: now,
        },
      ],
      comments: [],
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    mockState.orders.unshift(record);
    return HttpResponse.json(
      { success: true, data: mapMockOrderDetailDto(record, firstStage, perms) },
      { status: 201 },
    );
  }),

  http.get('/api/orders/:id', ({ params }) => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const globalRead =
      hasPermission(perms, PERMISSIONS.ORDERS_READ) ||
      hasPermission(perms, PERMISSIONS.DASHBOARD_READ);
    const canView = globalRead || mockState.stages.some((s) => hasProcessReadAccess(perms, s.key));
    if (!canView) return fail(403, 'FORBIDDEN', 'You do not have permission to view this order.');
    const order = mockState.orders.find((o) => o.id === String(params.id));
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    if (auth.actor.plantScope !== 'All' && order.plant !== auth.actor.plantScope) {
      return fail(403, 'FORBIDDEN', 'You cannot view orders outside your assigned plant.');
    }
    if (!globalRead) {
      const flowKeys = new Set([
        ...resolveMockOrderProcessFlow(order).map((s) => s.stageKey),
        ...getActiveMockOrderStageKeys(order),
        order.stageKey,
      ]);
      const hasAny = Array.from(flowKeys).some((k) => hasProcessReadAccess(perms, k));
      if (!hasAny) {
        return fail(403, 'FORBIDDEN', 'You do not have permission to view this order.');
      }
    }
    const st = mockState.stages.find((s) => s.key === order.stageKey);
    return HttpResponse.json({ success: true, data: mapMockOrderDetailDto(order, st, perms) });
  }),

  http.patch('/api/orders/:id', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.ORDERS_UPDATE);
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const parsed = UpdateSalesOrderInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid order update.');
    const order = mockState.orders.find((o) => o.id === String(params.id));
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    if (order.status === 'CANCELLED')
      return fail(409, 'CONFLICT', 'Cancelled orders cannot be edited.');
    if ((order.version ?? 0) !== parsed.data.version) {
      return fail(409, 'CONFLICT', 'Order was updated by another user. Refresh and retry.');
    }
    if (parsed.data.rate !== undefined && !hasPermission(perms, PERMISSIONS.ORDERS_RATE_READ)) {
      return fail(403, 'FORBIDDEN', 'You do not have permission to edit order rates.');
    }
    const nextQtyNos = parsed.data.qtyNos ?? order.qtyNos ?? null;
    const nextRate = parsed.data.rate !== undefined ? parsed.data.rate : (order.rate ?? null);
    if (parsed.data.orderDate !== undefined) order.orderDate = parsed.data.orderDate;
    if (parsed.data.partyName !== undefined) order.party = parsed.data.partyName.trim();
    if (parsed.data.qtyBox !== undefined) order.qtyBox = parsed.data.qtyBox;
    if (parsed.data.qtyStrip !== undefined) order.qtyStrip = parsed.data.qtyStrip;
    if (parsed.data.qtyNos !== undefined) {
      order.qtyNos = parsed.data.qtyNos;
      if (isBoxStripProductType(order.productType)) {
        const foils = calculateRequiredFoils(
          parsed.data.qtyNos,
          order.brandSnapshot?.packingMaster,
        );
        order.printedFoilKg = foils.printedFoilKg;
        order.baseFoilKg = foils.baseFoilKg;
      }
    }
    if (parsed.data.shelfLifeMonths !== undefined)
      order.shelfLifeMonths = parsed.data.shelfLifeMonths;
    if (parsed.data.mfgCode !== undefined) order.mfgCode = parsed.data.mfgCode || null;
    if (parsed.data.mrp !== undefined) order.mrp = parsed.data.mrp || null;
    if (parsed.data.remarks !== undefined) order.remarks = parsed.data.remarks || null;
    order.rate = nextRate;
    order.amount =
      nextRate !== null && nextQtyNos !== null
        ? Math.round(nextRate * nextQtyNos * 100) / 100
        : null;
    order.version = (order.version ?? 0) + 1;
    order.updatedAt = new Date().toISOString();
    order.history = [
      ...(order.history ?? []),
      {
        id: generateId('65h0'),
        action: 'order_updated',
        summary: `Updated general information for ${order.orderNo}`,
        actorName: auth.actor.name,
        actorEmail: auth.actor.email,
        stageKey: order.stageKey,
        timestamp: order.updatedAt,
      },
    ];
    const st = mockState.stages.find((s) => s.key === order.stageKey);
    return HttpResponse.json({ success: true, data: mapMockOrderDetailDto(order, st, perms) });
  }),

  http.post('/api/orders/:id/cancel', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.ORDERS_CANCEL);
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const parsed = CancelSalesOrderInputSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid cancellation request.');
    const order = mockState.orders.find((o) => o.id === String(params.id));
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    if (order.status !== 'ACTIVE') {
      return fail(409, 'CONFLICT', 'Only active orders can be cancelled.');
    }
    const now = new Date().toISOString();
    order.status = 'CANCELLED';
    order.stageKey = 'cancelled';
    order.cancelReason = parsed.data.reason?.trim() || null;
    order.stageCompletionDays = null;
    order.version = (order.version ?? 0) + 1;
    order.updatedAt = now;
    order.history = [
      ...(order.history ?? []),
      {
        id: generateId('65h0'),
        action: 'order_cancelled',
        summary: order.cancelReason
          ? `Cancelled order ${order.orderNo}: ${order.cancelReason}`
          : `Cancelled order ${order.orderNo}`,
        actorName: auth.actor.name,
        actorEmail: auth.actor.email,
        stageKey: 'cancelled',
        timestamp: now,
      },
    ];
    return HttpResponse.json({
      success: true,
      data: mapMockOrderDetailDto(order, undefined, perms),
    });
  }),

  http.patch('/api/orders/:id/stages/:stageKey', async ({ params, request }) => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const stageKey = String(params.stageKey).trim().toLowerCase();
    const updatePerm = getProcessUpdatePermission(stageKey);
    if (!hasPermission(perms, updatePerm)) {
      return fail(
        403,
        'FORBIDDEN',
        `You do not have permission to update the ${stageKey} process.`,
      );
    }
    const order = mockState.orders.find((o) => o.id === String(params.id));
    const stageDoc = mockState.stages.find((s) => s.key === stageKey);
    const processFlow = order ? resolveMockOrderProcessFlow(order) : [];
    const flowStep = processFlow.find((s) => s.stageKey === stageKey);
    if (!flowStep && !stageDoc) {
      return fail(404, 'NOT_FOUND', `Process "${stageKey}" was not found.`);
    }
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    if (auth.actor.plantScope !== 'All' && order.plant !== auth.actor.plantScope) {
      return fail(403, 'FORBIDDEN', 'You cannot modify orders outside your assigned plant.');
    }
    if (order.status !== 'ACTIVE') {
      return fail(409, 'CONFLICT', 'Completed or cancelled orders cannot be modified.');
    }
    if (!flowStep) {
      return fail(
        409,
        'CONFLICT',
        `Process "${stageDoc?.label ?? stageKey}" is not part of this order's workflow.`,
      );
    }
    const body = UpdateOrderStageInputSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail(400, 'VALIDATION_ERROR', 'Invalid stage payload.');
    const fieldsToValidate =
      flowStep.fields.length > 0 ? flowStep.fields : (stageDoc?.fields ?? []);
    const stageValid = validateDynamicStageData(fieldsToValidate, body.data.mode, body.data.data);
    if (!stageValid.success) {
      return fail(
        400,
        'VALIDATION_ERROR',
        stageValid.error.issues[0]?.message ?? 'Invalid stage fields.',
      );
    }

    const now = new Date().toISOString();
    order.stageData = { ...(order.stageData ?? {}), [stageKey]: stageValid.data };
    const nextStatuses: Record<string, StageStatusValue> = { ...(order.stageStatuses ?? {}) };
    if (body.data.mode === 'complete') {
      nextStatuses[stageKey] = 'completed';
    } else if (nextStatuses[stageKey] !== 'completed') {
      nextStatuses[stageKey] = 'in_progress';
    }
    const nextOrderStatus =
      body.data.mode === 'complete' && flowStep.isTerminal ? 'DISPATCHED' : order.status;
    const synced = syncOrderExecutionState({
      processFlow,
      stageStatuses: nextStatuses,
      orderStatus: nextOrderStatus,
      nowIso: now,
    });
    order.stageStatuses = synced.stageStatuses;
    order.processFlow = synced.processFlow;
    order.stageKey = synced.stageKey;
    order.activeStageKeys = synced.activeStageKeys;
    order.status = nextOrderStatus;
    order.stageStartedAt = synced.stageStartedAt;
    order.stageCompletionDays = synced.stageCompletionDays;
    order.version = (order.version ?? 0) + 1;
    order.updatedAt = now;
    order.history = [
      ...(order.history ?? []),
      {
        id: generateId('65h0'),
        action: body.data.mode === 'complete' ? 'stage_completed' : 'stage_draft_saved',
        summary:
          body.data.mode === 'complete'
            ? `Completed ${flowStep.label} stage for ${order.orderNo}`
            : `Saved ${flowStep.label} draft for ${order.orderNo}`,
        actorName: auth.actor.name,
        actorEmail: auth.actor.email,
        stageKey,
        timestamp: now,
      },
    ];
    const finalStage = mockState.stages.find((s) => s.key === order.stageKey);
    return HttpResponse.json({
      success: true,
      data: mapMockOrderDetailDto(order, finalStage, perms),
    });
  }),

  http.patch('/api/orders/:id/process-flow', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.ORDERS_UPDATE);
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const parsed = UpdateOrderProcessFlowInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return fail(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid process flow configuration.',
      );
    }

    const order = mockState.orders.find((o) => o.id === String(params.id));
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    if (auth.actor.plantScope !== 'All' && order.plant !== auth.actor.plantScope) {
      return fail(403, 'FORBIDDEN', 'You cannot modify orders outside your assigned plant.');
    }
    if (order.status !== 'ACTIVE') {
      return fail(409, 'CONFLICT', 'Only active orders can customize their process flow.');
    }
    if ((order.version ?? 0) !== parsed.data.version) {
      return fail(
        409,
        'CONCURRENCY_CONFLICT',
        'Order was updated by another user. Refresh and retry.',
      );
    }

    const currentFlow = resolveMockOrderProcessFlow(order);
    const currentStatuses = order.stageStatuses ?? {};
    const nextKeys = new Set(parsed.data.processFlow.map((s) => s.stageKey.trim().toLowerCase()));

    for (const step of currentFlow) {
      if (nextKeys.has(step.stageKey)) continue;
      if (currentStatuses[step.stageKey] === 'completed') {
        return fail(
          409,
          'CONFLICT',
          `Completed process "${step.label}" cannot be removed from this order.`,
        );
      }
      const saved = order.stageData?.[step.stageKey];
      if (saved && Object.keys(saved).length > 0) {
        return fail(
          409,
          'CONFLICT',
          `Process "${step.label}" already has saved data and cannot be removed.`,
        );
      }
    }

    const hydrated = hydrateMockOrderProcessFlow(parsed.data.processFlow, currentFlow);
    if (!hydrated.ok) return hydrated.response;
    const nextFlow = hydrated.steps;

    const existingCompleted = currentFlow.filter(
      (s) => currentStatuses[s.stageKey] === 'completed',
    );
    const nextCompleted = nextFlow.filter((s) => currentStatuses[s.stageKey] === 'completed');
    if (
      existingCompleted.length !== nextCompleted.length ||
      !existingCompleted.every((step, i) => nextCompleted[i]?.stageKey === step.stageKey)
    ) {
      return fail(409, 'INVALID_STAGE_SEQUENCE', 'Completed process steps cannot be reordered.');
    }
    for (let i = 0; i < existingCompleted.length; i += 1) {
      const before = existingCompleted[i]!;
      const after = nextCompleted[i]!;
      const wasGroupStart =
        i === 0 || existingCompleted[i - 1]!.parallelGroupId !== before.parallelGroupId;
      const isGroupStart =
        i === 0 || nextCompleted[i - 1]!.parallelGroupId !== after.parallelGroupId;
      if (
        before.isParallel !== after.isParallel ||
        (before.isParallel && wasGroupStart !== isGroupStart)
      ) {
        return fail(
          409,
          'INVALID_STAGE_SEQUENCE',
          'Parallel pairing of completed steps cannot be changed.',
        );
      }
    }

    const preservedStatuses: Record<string, StageStatusValue> = {};
    for (const step of nextFlow) {
      preservedStatuses[step.stageKey] =
        currentStatuses[step.stageKey] === 'completed' ? 'completed' : 'upcoming';
    }
    const now = new Date().toISOString();
    const synced = syncOrderExecutionState({
      processFlow: nextFlow,
      stageStatuses: preservedStatuses,
      orderStatus: order.status,
      nowIso: now,
    });

    order.processFlow = synced.processFlow;
    order.stageStatuses = synced.stageStatuses;
    order.stageKey = synced.stageKey;
    order.activeStageKeys = synced.activeStageKeys;
    order.stageStartedAt = synced.stageStartedAt;
    order.stageCompletionDays = synced.stageCompletionDays;
    order.version = (order.version ?? 0) + 1;
    order.updatedAt = now;
    order.history = [
      ...(order.history ?? []),
      {
        id: generateId('65h0'),
        action: 'process_flow_updated',
        summary: `Updated process flow (${synced.processFlow.length} steps) for ${order.orderNo}`,
        actorName: auth.actor.name,
        actorEmail: auth.actor.email,
        stageKey: synced.stageKey,
        timestamp: now,
      },
    ];
    const finalStage = mockState.stages.find((s) => s.key === order.stageKey);
    return HttpResponse.json({
      success: true,
      data: mapMockOrderDetailDto(order, finalStage, perms),
    });
  }),

  http.post('/api/orders/:id/comments', async ({ params, request }) => {
    const auth = requireAuth();
    if ('error' in auth) return auth.error;
    const perms = getActorPermissions(auth.actor);
    const parsed = AddOrderCommentInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Comment cannot be empty.');
    const order = mockState.orders.find((o) => o.id === String(params.id));
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found.');
    const now = new Date().toISOString();
    order.comments = [
      ...(order.comments ?? []),
      {
        id: generateId('65cm'),
        body: parsed.data.body.trim(),
        authorId: auth.actor.id,
        authorName: auth.actor.name,
        authorEmail: auth.actor.email,
        createdAt: now,
      },
    ];
    order.history = [
      ...(order.history ?? []),
      {
        id: generateId('65h0'),
        action: 'comment_added',
        summary: `${auth.actor.name} added a comment`,
        actorName: auth.actor.name,
        actorEmail: auth.actor.email,
        stageKey: order.stageKey,
        timestamp: now,
      },
    ];
    const st = mockState.stages.find((s) => s.key === order.stageKey);
    return HttpResponse.json(
      { success: true, data: mapMockOrderDetailDto(order, st, perms) },
      { status: 201 },
    );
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
    order.stageCompletionDays = parsed.data.stageCompletionDays;
    if (parsed.data.stageStartedAt) {
      order.stageStartedAt = parsed.data.stageStartedAt;
    }
    if (order.processFlow && order.processFlow.length > 0) {
      order.processFlow = order.processFlow.map((step) =>
        step.stageKey === order.stageKey ||
        getActiveMockOrderStageKeys(order).includes(step.stageKey)
          ? { ...step, targetDays: parsed.data.stageCompletionDays }
          : step,
      );
    }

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
    return HttpResponse.json({ success: true, data: existing });
  }),

  http.patch('/api/products/:id/status', async ({ params, request }) => {
    const auth = requireAuth(PERMISSIONS.PRODUCT_MASTER_MANAGE);
    if ('error' in auth) return auth.error;
    const parsed = UpdateProductStatusInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, 'VALIDATION_ERROR', 'Invalid product status.');

    const existing = mockState.products.find((p) => p.id === String(params.id));
    if (!existing) return fail(404, 'NOT_FOUND', 'Product brand not found.');

    existing.status = parsed.data.status;
    existing.version += 1;
    existing.updatedAt = new Date().toISOString();
    return HttpResponse.json({ success: true, data: existing });
  }),
];
