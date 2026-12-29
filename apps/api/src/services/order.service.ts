import {
  type AddOrderCommentInput,
  type AuthUserDto,
  type CancelSalesOrderInput,
  type CreateSalesOrderInput,
  type NextOrderNumberDto,
  type NextOrderNumberQuery,
  type OrderBrandSnapshot,
  type OrderProcessStepDto,
  type OrderProcessStepInput,
  type OrdersListQuery,
  PERMISSIONS,
  type RecentOrderDto,
  type SalesOrderDetailDto,
  type StageStatusValue,
  type UpdateOrderProcessFlowInput,
  type UpdateOrderStageInput,
  type UpdateOrderStageSlaInput,
  type UpdateSalesOrderInput,
  buildDefaultOrderProcessFlow,
  calculateRequiredFoils,
  formatNextOrderNumber,
  generateOrderNumberPrefix,
  getProcessUpdatePermission,
  hasPermission,
  hasProcessReadAccess,
  hasTerminalBeforeNonTerminal,
  isBoxStripProductType,
  normalizeOrderProcessSteps,
  syncOrderExecutionState,
  validateDynamicStageData,
} from '@sanolet/contracts';
import mongoose, { type FilterQuery } from 'mongoose';
import { withTransaction } from '@/db/transaction';
import { AppError } from '@/lib/errors';
import { escapeRegex } from '@/lib/queryHelpers';
import {
  mapOrderDocToDetailDto,
  mapOrderDocToDto,
  type OrderDoc,
  orderRepository,
  resolveOrderProcessFlow,
  toOrderProcessStepDocs,
} from '@/repositories/order.repository';
import { productRepository, toProductBrandDto } from '@/repositories/product.repository';
import {
  type StageDefinitionDoc,
  stageRepository,
  toStageDto,
} from '@/repositories/stage.repository';

function hasGlobalOrderRead(actorPermissions: ReadonlySet<string>): boolean {
  return (
    hasPermission(actorPermissions, PERMISSIONS.ORDERS_READ) ||
    hasPermission(actorPermissions, PERMISSIONS.DASHBOARD_READ)
  );
}

function getPermittedStageKeys(
  actorPermissions: ReadonlySet<string>,
  stages: readonly StageDefinitionDoc[],
): string[] {
  return stages.filter((st) => hasProcessReadAccess(actorPermissions, st.key)).map((st) => st.key);
}

function canActorViewOrder(
  order: OrderDoc,
  stages: readonly StageDefinitionDoc[],
  actorPermissions: ReadonlySet<string>,
): boolean {
  if (hasGlobalOrderRead(actorPermissions)) return true;
  const flow = resolveOrderProcessFlow(order, stages);
  const candidateKeys = new Set<string>([
    ...flow.map((step) => step.stageKey),
    ...(order.activeStageKeys ?? []),
    ...(order.stageKey ? [order.stageKey] : []),
  ]);
  for (const key of candidateKeys) {
    if (
      key !== 'unassigned' &&
      key !== 'cancelled' &&
      hasProcessReadAccess(actorPermissions, key)
    ) {
      return true;
    }
  }
  return false;
}

function assertPlantAccess(actor: AuthUserDto, orderPlant: string, message: string): void {
  if (actor.plantScope !== 'All' && orderPlant !== actor.plantScope) {
    throw new AppError({ status: 403, code: 'FORBIDDEN', message });
  }
}

function hasNonEmptyStageData(data: Record<string, unknown> | undefined): boolean {
  if (!data) return false;
  return Object.values(data).some((val) => {
    if (val === undefined || val === null || val === '') return false;
    if (Array.isArray(val) && val.length === 0) return false;
    return true;
  });
}

function buildHydratedOrderProcessFlow(params: {
  requestedSteps: readonly OrderProcessStepInput[];
  allStages: readonly StageDefinitionDoc[];
  existingFlow?: readonly OrderProcessStepDto[];
  existingStatuses?: Readonly<Record<string, StageStatusValue>>;
}): OrderProcessStepDto[] {
  const globalByKey = new Map(params.allStages.map((s) => [s.key, s]));
  const existingByKey = new Map((params.existingFlow ?? []).map((s) => [s.stageKey, s]));

  const rawSteps: OrderProcessStepDto[] = params.requestedSteps.map((req, index) => {
    const globalDoc = globalByKey.get(req.stageKey);
    const prevStep = existingByKey.get(req.stageKey);
    if (!globalDoc && !prevStep) {
      throw new AppError({
        status: 404,
        code: 'NOT_FOUND',
        message: `Process "${req.stageKey}" was not found.`,
      });
    }
    if (!prevStep && globalDoc && !globalDoc.isActive) {
      throw new AppError({
        status: 409,
        code: 'CONFLICT',
        message: `Archived process "${globalDoc.label}" cannot be added to an order.`,
      });
    }

    const isCompleted = params.existingStatuses?.[req.stageKey] === 'completed';
    if (isCompleted && prevStep) {
      return {
        ...prevStep,
        isParallel: prevStep.isTerminal ? false : req.isParallel,
        parallelGroupId: prevStep.isTerminal ? null : (req.parallelGroupId ?? null),
      };
    }

    const sourceDto = globalDoc ? toStageDto(globalDoc) : null;
    const isTerminal = sourceDto?.isTerminal ?? prevStep?.isTerminal ?? false;
    const targetDays = isTerminal
      ? null
      : req.targetDays !== undefined
        ? req.targetDays
        : (prevStep?.targetDays ?? sourceDto?.targetDays ?? null);

    return {
      stageKey: req.stageKey,
      label: sourceDto?.label ?? prevStep!.label,
      description: sourceDto?.description ?? prevStep!.description ?? '',
      sequence: index + 1,
      displayOrder: index + 1,
      isParallel: isTerminal ? false : req.isParallel,
      parallelGroupId: isTerminal ? null : (req.parallelGroupId ?? null),
      isTerminal,
      isActive: sourceDto ? sourceDto.isActive : (prevStep?.isActive ?? true),
      colorToken: sourceDto?.colorToken ?? prevStep!.colorToken,
      targetDays,
      fields: sourceDto?.fields ?? prevStep!.fields ?? [],
      startedAt: prevStep?.startedAt ?? null,
      completedAt: prevStep?.completedAt ?? null,
    };
  });

  const normalized = normalizeOrderProcessSteps(rawSteps);
  if (hasTerminalBeforeNonTerminal(normalized)) {
    throw new AppError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Final stages must be placed at the end of the process flow.',
    });
  }
  return normalized;
}

export const orderService = {
  async listOrders(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    query: OrdersListQuery,
  ): Promise<{ items: RecentOrderDto[]; total: number }> {
    const stages = await stageRepository.findAll();
    const globalRead = hasGlobalOrderRead(actorPermissions);
    const permittedStageKeys = globalRead ? [] : getPermittedStageKeys(actorPermissions, stages);

    if (!globalRead && permittedStageKeys.length === 0) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to view orders.',
      });
    }

    const effectivePlant = actor.plantScope !== 'All' ? actor.plantScope : query.plant;
    const andClauses: FilterQuery<OrderDoc>[] = [];
    if (effectivePlant !== 'All') {
      andClauses.push({ plant: effectivePlant });
    }

    const statusParam = query.status && query.status !== 'all' ? query.status.toLowerCase() : null;
    if (!globalRead) {
      const requestedStage =
        statusParam && !['cancelled', 'dispatched', 'active'].includes(statusParam)
          ? statusParam
          : !statusParam && query.stage && query.stage !== 'all'
            ? query.stage.toLowerCase()
            : null;
      if (requestedStage && !permittedStageKeys.includes(requestedStage)) {
        throw new AppError({
          status: 403,
          code: 'FORBIDDEN',
          message: `You do not have permission to view orders in the ${requestedStage} process.`,
        });
      }
      andClauses.push({
        $or: [
          { stageKey: { $in: permittedStageKeys } },
          { activeStageKeys: { $in: permittedStageKeys } },
          { 'processFlow.stageKey': { $in: permittedStageKeys } },
        ],
      });
    }

    if (statusParam === 'cancelled') {
      andClauses.push({ status: 'CANCELLED' });
    } else if (statusParam === 'dispatched') {
      andClauses.push({ status: 'DISPATCHED' });
    } else if (statusParam === 'active') {
      andClauses.push({ status: 'ACTIVE' });
    } else if (statusParam) {
      andClauses.push({ $or: [{ stageKey: statusParam }, { activeStageKeys: statusParam }] });
    } else if (query.stage && query.stage !== 'all') {
      const targetStage = query.stage.toLowerCase();
      andClauses.push({ $or: [{ stageKey: targetStage }, { activeStageKeys: targetStage }] });
    }

    if (query.fromDate || query.toDate) {
      const dateRange: Record<string, Date> = {};
      if (query.fromDate) dateRange.$gte = new Date(`${query.fromDate}T00:00:00.000Z`);
      if (query.toDate) dateRange.$lte = new Date(`${query.toDate}T23:59:59.999Z`);
      andClauses.push({ orderDate: dateRange });
    }

    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      andClauses.push({ $or: [{ orderNo: pattern }, { party: pattern }, { brand: pattern }] });
    }

    const filter: FilterQuery<OrderDoc> =
      andClauses.length === 1 ? andClauses[0]! : andClauses.length > 1 ? { $and: andClauses } : {};

    const orderDocs = await orderRepository.findByFilter(filter);
    const stageByKey = new Map(stages.map(toStageDto).map((st) => [st.key, st]));

    const filteredDtos = orderDocs
      .map((doc) => mapOrderDocToDto(doc, stageByKey))
      .filter((dto) => {
        if (query.sla === 'overdue') return dto.slaState === 'overdue';
        if (query.sla === 'due_soon') return dto.slaState === 'due_soon';
        return true;
      });

    const total = filteredDtos.length;
    const start = (query.page - 1) * query.limit;
    return {
      items: filteredDtos.slice(start, start + query.limit),
      total,
    };
  },

  async getNextOrderNumber(query: NextOrderNumberQuery): Promise<NextOrderNumberDto> {
    const dateStr = query.orderDate ?? new Date().toISOString().slice(0, 10);
    const prefix = generateOrderNumberPrefix(query.plant, query.productType, dateStr);
    const maxSeq = await orderRepository.findMaxOrderSequenceForPrefix(prefix);
    const sequence = maxSeq + 1;
    return {
      prefix,
      nextOrderNo: formatNextOrderNumber(prefix, sequence),
      sequence,
    };
  },

  async createOrder(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    input: CreateSalesOrderInput,
  ): Promise<SalesOrderDetailDto> {
    assertPlantAccess(actor, input.plant, 'You cannot create orders outside your assigned plant.');

    const canWriteRates = hasPermission(actorPermissions, PERMISSIONS.ORDERS_RATE_READ);
    if (input.rate !== undefined && input.rate !== null && !canWriteRates) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to set order rates.',
      });
    }

    return withTransaction(async (session) => {
      const product = await productRepository.findById(input.productId, session);
      if (!product || product.status !== 'active') {
        throw new AppError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Selected brand was not found or is inactive.',
        });
      }
      if (product.plant !== input.plant || product.productType !== input.productType) {
        throw new AppError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Selected brand does not match the chosen plant and product type.',
        });
      }

      const masters = await productRepository.findMastersForIds({
        packingMasterId: product.packingMasterId,
        tabletShapeMasterId: product.tabletShapeMasterId,
        manufacturerId: product.manufacturerId,
      });
      if (!masters.manufacturer) {
        throw new AppError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Selected brand manufacturer record is missing.',
        });
      }

      const productDto = toProductBrandDto(product, {
        packing: masters.packing,
        tabletShape: masters.tabletShape,
        manufacturer: masters.manufacturer,
      });

      const brandSnapshot: OrderBrandSnapshot = {
        productId: productDto.id,
        plant: productDto.plant,
        productType: productDto.productType,
        brandName: productDto.brandName,
        genericName: productDto.genericName,
        packageStyle: productDto.packageStyle,
        packingMaster: productDto.packingMaster,
        tabletShapeMaster: productDto.tabletShapeMaster,
        capsuleSize: productDto.capsuleSize,
        capsuleColor: productDto.capsuleColor,
        capsuleRemark: productDto.capsuleRemark,
        bottleSpec: productDto.bottleSpec,
        drySyrupCapSpec: productDto.drySyrupCapSpec,
        sealingCapSpec: productDto.sealingCapSpec,
        measuringCapSpec: productDto.measuringCapSpec,
        lotionCapSpec: productDto.lotionCapSpec,
        labelSpec: productDto.labelSpec,
        externalSpec: productDto.externalSpec,
        manufacturer: productDto.manufacturer,
        hasLicenceNo: productDto.hasLicenceNo,
        hasNeutralCode: productDto.hasNeutralCode,
        market: productDto.market,
        mrp: productDto.mrp,
        shelfLifeMonths: productDto.shelfLifeMonths,
        packagingOptions: productDto.packagingOptions,
      };

      const stages = await stageRepository.findAll(session);
      const activeGlobalStages = stages.filter((s) => s.isActive);
      const now = new Date();
      const nowIso = now.toISOString();

      let candidateFlow: OrderProcessStepDto[];
      if (input.processFlow !== undefined) {
        if (input.processFlow.length === 0 && activeGlobalStages.length > 0) {
          throw new AppError({
            status: 400,
            code: 'VALIDATION_ERROR',
            message: 'Select at least one process for this order.',
          });
        }
        candidateFlow = buildHydratedOrderProcessFlow({
          requestedSteps: input.processFlow,
          allStages: stages,
        });
      } else {
        candidateFlow = buildDefaultOrderProcessFlow(activeGlobalStages.map(toStageDto));
      }

      const synced = syncOrderExecutionState({
        processFlow: candidateFlow,
        stageStatuses: {},
        orderStatus: 'ACTIVE',
        nowIso,
      });
      const initialStageKey = synced.stageKey;
      const firstLabels = synced.activeStageKeys
        .map((k) => synced.processFlow.find((s) => s.stageKey === k)?.label ?? k)
        .join(' & ');

      const prefix = generateOrderNumberPrefix(input.plant, input.productType, input.orderDate);
      const nextSeq = (await orderRepository.findMaxOrderSequenceForPrefix(prefix, session)) + 1;
      const orderNo = formatNextOrderNumber(prefix, nextSeq);

      const foils = isBoxStripProductType(input.productType)
        ? calculateRequiredFoils(input.qtyNos, productDto.packingMaster)
        : { printedFoilKg: null, baseFoilKg: null };

      const normalizedRate = canWriteRates ? (input.rate ?? null) : null;
      const amount =
        normalizedRate !== null ? Math.round(normalizedRate * input.qtyNos * 100) / 100 : null;

      const displayBrand = productDto.brandName
        ? `${productDto.brandName} (${productDto.genericName})`
        : productDto.genericName;

      const created = await orderRepository.create(
        {
          orderNo,
          party: input.partyName.trim(),
          brand: displayBrand,
          plant: input.plant,
          productType: input.productType,
          productId: new mongoose.Types.ObjectId(productDto.id),
          brandSnapshot,
          qtyBox: isBoxStripProductType(input.productType) ? (input.qtyBox ?? null) : null,
          qtyStrip: isBoxStripProductType(input.productType) ? (input.qtyStrip ?? null) : null,
          qtyNos: input.qtyNos,
          printedFoilKg: foils.printedFoilKg,
          baseFoilKg: foils.baseFoilKg,
          shelfLifeMonths: input.shelfLifeMonths,
          mfgCode: null,
          mrp: productDto.mrp,
          rate: normalizedRate,
          amount,
          remarks: input.remarks?.trim() || null,
          cancelReason: null,
          stageKey: initialStageKey,
          activeStageKeys: synced.activeStageKeys,
          status: 'ACTIVE',
          qaStatus: 'NOT_APPLICABLE',
          orderDate: new Date(`${input.orderDate}T00:00:00.000Z`),
          stageStartedAt: new Date(synced.stageStartedAt),
          stageCompletionDays: synced.stageCompletionDays,
          processFlow: toOrderProcessStepDocs(synced.processFlow),
          stageStatuses: synced.stageStatuses,
          stageData: {},
          history: [
            {
              _id: new mongoose.Types.ObjectId(),
              action: 'order_created',
              summary: `Created sales order ${orderNo} at ${firstLabels || initialStageKey}`,
              actorName: actor.name,
              actorEmail: actor.email,
              stageKey: initialStageKey,
              timestamp: now,
            },
          ],
          comments: [],
          version: 0,
        },
        session,
      );

      const firstGlobal = stages.find((s) => s.key === initialStageKey);
      return mapOrderDocToDetailDto(created, firstGlobal, actorPermissions, stages);
    });
  },

  async getOrderById(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
  ): Promise<SalesOrderDetailDto> {
    const stages = await stageRepository.findAll();
    const globalRead = hasGlobalOrderRead(actorPermissions);
    if (!globalRead && getPermittedStageKeys(actorPermissions, stages).length === 0) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to view this order.',
      });
    }

    const existing = await orderRepository.findById(orderId);
    if (!existing) {
      throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
    }
    assertPlantAccess(actor, existing.plant, 'You cannot view orders outside your assigned plant.');
    if (!canActorViewOrder(existing, stages, actorPermissions)) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to view this order.',
      });
    }

    const stage = stages.find((s) => s.key === existing.stageKey);
    return mapOrderDocToDetailDto(existing, stage, actorPermissions, stages);
  },

  async updateOrder(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
    input: UpdateSalesOrderInput,
  ): Promise<SalesOrderDetailDto> {
    const canWriteRates = hasPermission(actorPermissions, PERMISSIONS.ORDERS_RATE_READ);
    if (input.rate !== undefined && !canWriteRates) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to edit order rates.',
      });
    }

    return withTransaction(async (session) => {
      const existing = await orderRepository.findById(orderId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
      }
      assertPlantAccess(
        actor,
        existing.plant,
        'You cannot modify orders outside your assigned plant.',
      );
      if (existing.status === 'CANCELLED') {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Cancelled orders cannot be edited.',
        });
      }

      const nextQtyNos = input.qtyNos ?? existing.qtyNos ?? null;
      const nextRate = input.rate !== undefined ? input.rate : (existing.rate ?? null);
      const nextAmount =
        nextRate !== null && nextQtyNos !== null
          ? Math.round(nextRate * nextQtyNos * 100) / 100
          : null;

      const setFields: Record<string, unknown> = {};
      if (input.orderDate !== undefined) {
        setFields.orderDate = new Date(`${input.orderDate}T00:00:00.000Z`);
      }
      if (input.partyName !== undefined) setFields.party = input.partyName.trim();
      if (input.qtyBox !== undefined) setFields.qtyBox = input.qtyBox;
      if (input.qtyStrip !== undefined) setFields.qtyStrip = input.qtyStrip;
      if (input.qtyNos !== undefined) {
        setFields.qtyNos = input.qtyNos;
        if (isBoxStripProductType(existing.productType)) {
          const foils = calculateRequiredFoils(input.qtyNos, existing.brandSnapshot?.packingMaster);
          setFields.printedFoilKg = foils.printedFoilKg;
          setFields.baseFoilKg = foils.baseFoilKg;
        }
      }
      if (input.shelfLifeMonths !== undefined) setFields.shelfLifeMonths = input.shelfLifeMonths;
      if (input.mfgCode !== undefined) setFields.mfgCode = input.mfgCode || null;
      if (input.mrp !== undefined) setFields.mrp = input.mrp || null;
      if (input.remarks !== undefined) setFields.remarks = input.remarks || null;
      if (input.rate !== undefined || input.qtyNos !== undefined) {
        setFields.rate = nextRate;
        setFields.amount = nextAmount;
      }

      const now = new Date();
      const updated = await orderRepository.updateWithVersion(
        orderId,
        input.version,
        setFields,
        {
          action: 'order_updated',
          summary: `Updated general information for ${existing.orderNo}`,
          actorName: actor.name,
          actorEmail: actor.email,
          stageKey: existing.stageKey,
          timestamp: now,
        },
        session,
      );
      if (!updated) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'This order was updated by another user. Refresh and try again.',
        });
      }

      const stages = await stageRepository.findAll(session);
      const stage = stages.find((s) => s.key === updated.stageKey);
      return mapOrderDocToDetailDto(updated, stage, actorPermissions, stages);
    });
  },

  async cancelOrder(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
    input: CancelSalesOrderInput,
  ): Promise<SalesOrderDetailDto> {
    return withTransaction(async (session) => {
      const existing = await orderRepository.findById(orderId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
      }
      assertPlantAccess(
        actor,
        existing.plant,
        'You cannot cancel orders outside your assigned plant.',
      );
      if (existing.status !== 'ACTIVE') {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Only active orders can be cancelled.',
        });
      }

      const reason = input.reason?.trim() || null;
      const now = new Date();
      const updated = await orderRepository.updateStageState(
        orderId,
        {
          status: 'CANCELLED',
          stageKey: 'cancelled',
          activeStageKeys: [],
          cancelReason: reason,
          stageCompletionDays: null,
        },
        {
          action: 'order_cancelled',
          summary: reason
            ? `Cancelled order ${existing.orderNo}: ${reason}`
            : `Cancelled order ${existing.orderNo}`,
          actorName: actor.name,
          actorEmail: actor.email,
          stageKey: 'cancelled',
          timestamp: now,
        },
        session,
      );

      const stages = await stageRepository.findAll(session);
      const stage = stages.find((s) => s.key === 'cancelled');
      return mapOrderDocToDetailDto(updated ?? existing, stage, actorPermissions, stages);
    });
  },

  async updateOrderStage(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
    stageKey: string,
    input: UpdateOrderStageInput,
  ): Promise<SalesOrderDetailDto> {
    const normalizedStageKey = stageKey.trim().toLowerCase();
    const requiredPermission = getProcessUpdatePermission(normalizedStageKey);
    if (!hasPermission(actorPermissions, requiredPermission)) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: `You do not have permission to update the ${normalizedStageKey} process.`,
      });
    }

    return withTransaction(async (session) => {
      const existing = await orderRepository.findById(orderId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
      }
      assertPlantAccess(
        actor,
        existing.plant,
        'You cannot modify orders outside your assigned plant.',
      );
      if (existing.status !== 'ACTIVE') {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Completed or cancelled orders cannot be modified.',
        });
      }

      const stages = await stageRepository.findAll(session);
      const effectiveFlow = resolveOrderProcessFlow(existing, stages);
      const flowStep = effectiveFlow.find((s) => s.stageKey === normalizedStageKey);
      const globalStageDoc = stages.find((s) => s.key === normalizedStageKey);

      if (globalStageDoc && !globalStageDoc.isActive) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: `Process "${globalStageDoc.label}" is archived and cannot be updated.`,
        });
      }

      if (effectiveFlow.length > 0 && !flowStep) {
        if (globalStageDoc) {
          throw new AppError({
            status: 409,
            code: 'INVALID_STAGE_SEQUENCE',
            message: `Process "${globalStageDoc.label}" is not part of this order's process flow.`,
          });
        }
        throw new AppError({
          status: 404,
          code: 'NOT_FOUND',
          message: `Process "${normalizedStageKey}" was not found.`,
        });
      }

      if (effectiveFlow.length === 0 && !globalStageDoc) {
        throw new AppError({
          status: 404,
          code: 'NOT_FOUND',
          message: `Process "${normalizedStageKey}" was not found.`,
        });
      }

      const fields = flowStep?.fields ?? globalStageDoc?.fields ?? [];
      const stageLabel = flowStep?.label ?? globalStageDoc?.label ?? normalizedStageKey;
      const isTerminalStep = flowStep?.isTerminal ?? globalStageDoc?.isTerminal ?? false;

      const validation = validateDynamicStageData(fields, input.mode, input.data);
      if (!validation.success) {
        const fieldErrors: Record<string, string[]> = {};
        for (const issue of validation.error.issues) {
          const key = issue.path.join('.') || 'data';
          fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
        }
        throw new AppError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: validation.error.issues[0]?.message ?? 'Invalid process data.',
          fieldErrors,
        });
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const setFields: Record<string, unknown> = {
        [`stageData.${normalizedStageKey}`]: validation.data,
      };
      let nextStageKey = existing.stageKey;

      if (input.mode === 'complete') {
        const nextStatuses: Record<string, StageStatusValue> = {
          ...(existing.stageStatuses ?? {}),
          [normalizedStageKey]: 'completed',
        };
        const updatedFlow = effectiveFlow.map((step) =>
          step.stageKey === normalizedStageKey ? { ...step, completedAt: nowIso } : step,
        );
        const nextOrderStatus = isTerminalStep ? 'DISPATCHED' : 'ACTIVE';
        const synced = syncOrderExecutionState({
          processFlow: updatedFlow,
          stageStatuses: nextStatuses,
          orderStatus: nextOrderStatus,
          nowIso,
        });
        nextStageKey = synced.stageKey;
        setFields.status = nextOrderStatus;
        setFields.stageStatuses = synced.stageStatuses;
        setFields.processFlow = toOrderProcessStepDocs(synced.processFlow);
        setFields.activeStageKeys = synced.activeStageKeys;
        setFields.stageKey = synced.stageKey;
        setFields.stageStartedAt = new Date(synced.stageStartedAt);
        setFields.stageCompletionDays = synced.stageCompletionDays;
      } else {
        const currentStageStatus = existing.stageStatuses?.[normalizedStageKey];
        if (currentStageStatus !== 'completed') {
          setFields[`stageStatuses.${normalizedStageKey}`] = 'in_progress';
        }
        if (
          (!existing.processFlow || existing.processFlow.length === 0) &&
          effectiveFlow.length > 0
        ) {
          setFields.processFlow = toOrderProcessStepDocs(effectiveFlow);
        }
      }

      const actionLabel =
        input.mode === 'complete'
          ? `Completed ${stageLabel} stage for ${existing.orderNo}`
          : `Saved ${stageLabel} draft for ${existing.orderNo}`;

      const updated = await orderRepository.updateStageState(
        orderId,
        setFields,
        {
          action: input.mode === 'complete' ? 'stage_completed' : 'stage_draft_saved',
          summary: actionLabel,
          actorName: actor.name,
          actorEmail: actor.email,
          stageKey: normalizedStageKey,
          timestamp: now,
        },
        session,
      );

      const finalStage = stages.find((s) => s.key === (updated?.stageKey ?? nextStageKey));
      return mapOrderDocToDetailDto(updated ?? existing, finalStage, actorPermissions, stages);
    });
  },

  async updateOrderProcessFlow(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
    input: UpdateOrderProcessFlowInput,
  ): Promise<SalesOrderDetailDto> {
    return withTransaction(async (session) => {
      const existing = await orderRepository.findById(orderId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
      }
      assertPlantAccess(
        actor,
        existing.plant,
        'You cannot modify orders outside your assigned plant.',
      );
      if (existing.status !== 'ACTIVE') {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Completed or cancelled orders cannot modify their process flow.',
        });
      }
      if ((existing.version ?? 0) !== input.version) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'This order was updated by another user. Refresh and retry.',
        });
      }

      const allStages = await stageRepository.findAll(session);
      const existingFlow = resolveOrderProcessFlow(existing, allStages);
      const existingStatuses = existing.stageStatuses ?? {};
      const existingData = existing.stageData ?? {};
      const requestedKeySet = new Set(input.processFlow.map((s) => s.stageKey));

      for (const prevStep of existingFlow) {
        if (
          existingStatuses[prevStep.stageKey] === 'completed' &&
          !requestedKeySet.has(prevStep.stageKey)
        ) {
          throw new AppError({
            status: 409,
            code: 'INVALID_STAGE_SEQUENCE',
            message: `Completed process "${prevStep.label}" cannot be removed from this order.`,
          });
        }
        if (
          !requestedKeySet.has(prevStep.stageKey) &&
          hasNonEmptyStageData(existingData[prevStep.stageKey])
        ) {
          throw new AppError({
            status: 409,
            code: 'INVALID_STAGE_SEQUENCE',
            message: `Process "${prevStep.label}" already has saved data and cannot be removed.`,
          });
        }
      }

      const hydrated = buildHydratedOrderProcessFlow({
        requestedSteps: input.processFlow,
        allStages,
        existingFlow,
        existingStatuses,
      });

      const firstIncompleteStep = hydrated.find(
        (s) => existingStatuses[s.stageKey] !== 'completed',
      );
      const existingByKey = new Map(existingFlow.map((s) => [s.stageKey, s]));
      if (firstIncompleteStep) {
        for (const step of hydrated) {
          if (
            existingStatuses[step.stageKey] === 'completed' &&
            step.sequence > firstIncompleteStep.sequence
          ) {
            throw new AppError({
              status: 409,
              code: 'INVALID_STAGE_SEQUENCE',
              message: `Completed process "${step.label}" must remain ahead of incomplete steps.`,
            });
          }
          if (existingStatuses[step.stageKey] === 'completed') {
            const old = existingByKey.get(step.stageKey);
            if (old && old.sequence === step.sequence) {
              // Check if paired with a step that wasn't completed when it wasn't previously paired
              const partnerIncomplete = hydrated.some(
                (other) =>
                  other.sequence === step.sequence &&
                  existingStatuses[other.stageKey] !== 'completed' &&
                  (!old.parallelGroupId ||
                    old.parallelGroupId !== existingByKey.get(other.stageKey)?.parallelGroupId),
              );
              if (partnerIncomplete) {
                throw new AppError({
                  status: 409,
                  code: 'INVALID_STAGE_SEQUENCE',
                  message: `Completed process "${step.label}" cannot be paired with an incomplete process.`,
                });
              }
            }
          }
        }
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const synced = syncOrderExecutionState({
        processFlow: hydrated,
        stageStatuses: existingStatuses,
        orderStatus: 'ACTIVE',
        nowIso,
      });

      const updated = await orderRepository.updateWithVersion(
        orderId,
        input.version,
        {
          processFlow: toOrderProcessStepDocs(synced.processFlow),
          stageStatuses: synced.stageStatuses,
          activeStageKeys: synced.activeStageKeys,
          stageKey: synced.stageKey,
          stageStartedAt: new Date(synced.stageStartedAt),
          stageCompletionDays: synced.stageCompletionDays,
        },
        {
          action: 'process_flow_updated',
          summary: `Updated process flow (${synced.processFlow.length} ${synced.processFlow.length === 1 ? 'process' : 'processes'}) for ${existing.orderNo}`,
          actorName: actor.name,
          actorEmail: actor.email,
          stageKey: synced.stageKey,
          timestamp: now,
        },
        session,
      );

      if (!updated) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'This order was updated by another user. Refresh and retry.',
        });
      }

      const primaryStage = allStages.find((s) => s.key === updated.stageKey);
      return mapOrderDocToDetailDto(updated, primaryStage, actorPermissions, allStages);
    });
  },

  async addComment(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
    input: AddOrderCommentInput,
  ): Promise<SalesOrderDetailDto> {
    const stages = await stageRepository.findAll();
    const globalRead = hasGlobalOrderRead(actorPermissions);
    if (!globalRead && getPermittedStageKeys(actorPermissions, stages).length === 0) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to comment on orders.',
      });
    }

    return withTransaction(async (session) => {
      const existing = await orderRepository.findById(orderId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
      }
      assertPlantAccess(
        actor,
        existing.plant,
        'You cannot comment on orders outside your assigned plant.',
      );
      if (!canActorViewOrder(existing, stages, actorPermissions)) {
        throw new AppError({
          status: 403,
          code: 'FORBIDDEN',
          message: 'You do not have permission to comment on this order.',
        });
      }

      const now = new Date();
      const updated = await orderRepository.appendComment(
        orderId,
        {
          body: input.body.trim(),
          authorId: new mongoose.Types.ObjectId(actor.id),
          authorName: actor.name,
          authorEmail: actor.email,
          createdAt: now,
        },
        {
          action: 'comment_added',
          summary: `${actor.name} added a comment`,
          actorName: actor.name,
          actorEmail: actor.email,
          stageKey: existing.stageKey,
          timestamp: now,
        },
        session,
      );

      const stage = stages.find((s) => s.key === (updated?.stageKey ?? existing.stageKey));
      return mapOrderDocToDetailDto(updated ?? existing, stage, actorPermissions, stages);
    });
  },

  async updateOrderStageSla(
    actor: AuthUserDto,
    orderId: string,
    input: UpdateOrderStageSlaInput,
  ): Promise<RecentOrderDto> {
    return withTransaction(async (session) => {
      const existing = await orderRepository.findById(orderId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Order not found.' });
      }
      if (existing.status !== 'ACTIVE') {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Only active orders track stage completion days.',
        });
      }
      assertPlantAccess(
        actor,
        existing.plant,
        'You cannot modify orders outside your assigned plant.',
      );

      const stageDocs = await stageRepository.findAll(session);
      const st = stageDocs.find((s) => s.key === existing.stageKey);

      const nextStartedAt = input.stageStartedAt ? new Date(input.stageStartedAt) : undefined;
      const nextFlowDocs =
        existing.processFlow && existing.processFlow.length > 0
          ? existing.processFlow.map((step) =>
              step.stageKey === existing.stageKey && !step.isTerminal
                ? {
                    ...step,
                    targetDays: input.stageCompletionDays,
                    ...(nextStartedAt ? { startedAt: nextStartedAt } : {}),
                  }
                : step,
            )
          : undefined;

      const updated = await orderRepository.updateStageSla(
        orderId,
        {
          stageCompletionDays: input.stageCompletionDays,
          stageStartedAt: nextStartedAt,
          processFlow: nextFlowDocs,
          historyEntry: {
            action: 'order_sla_updated',
            summary: `Updated completion days to ${input.stageCompletionDays} days`,
            actorName: actor.name,
            actorEmail: actor.email,
            stageKey: existing.stageKey,
            timestamp: new Date(),
          },
        },
        session,
      );

      return mapOrderDocToDto(updated ?? existing, st);
    });
  },
};
