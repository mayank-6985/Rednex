import {
  type AddOrderCommentInput,
  type AuthUserDto,
  type CancelSalesOrderInput,
  type CreateSalesOrderInput,
  type NextOrderNumberDto,
  type NextOrderNumberQuery,
  type OrderBrandSnapshot,
  type OrdersListQuery,
  PERMISSIONS,
  type RecentOrderDto,
  type SalesOrderDetailDto,
  type StageStatusValue,
  type UpdateOrderStageInput,
  type UpdateOrderStageSlaInput,
  type UpdateSalesOrderInput,
  calculateRequiredFoils,
  formatNextOrderNumber,
  generateOrderNumberPrefix,
  getProcessUpdatePermission,
  hasPermission,
  isBoxStripProductType,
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
} from '@/repositories/order.repository';
import { productRepository, toProductBrandDto } from '@/repositories/product.repository';
import { stageRepository, toStageDto } from '@/repositories/stage.repository';

function assertPlantAccess(actor: AuthUserDto, orderPlant: string, message: string): void {
  if (actor.plantScope !== 'All' && orderPlant !== actor.plantScope) {
    throw new AppError({ status: 403, code: 'FORBIDDEN', message });
  }
}

export const orderService = {
  async listOrders(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    query: OrdersListQuery,
  ): Promise<{ items: RecentOrderDto[]; total: number }> {
    const stages = await stageRepository.findAll();
    const canViewOrders =
      hasPermission(actorPermissions, PERMISSIONS.ORDERS_READ) ||
      hasPermission(actorPermissions, PERMISSIONS.DASHBOARD_READ) ||
      stages.some((st) => hasPermission(actorPermissions, st.requiredPermission));

    if (!canViewOrders) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to view orders.',
      });
    }

    const effectivePlant = actor.plantScope !== 'All' ? actor.plantScope : query.plant;
    const filter: FilterQuery<OrderDoc> = {};
    if (effectivePlant !== 'All') {
      filter.plant = effectivePlant;
    }

    const statusParam = query.status && query.status !== 'all' ? query.status.toLowerCase() : null;
    if (statusParam === 'cancelled') {
      filter.status = 'CANCELLED';
    } else if (statusParam === 'dispatched') {
      filter.status = 'DISPATCHED';
    } else if (statusParam === 'active') {
      filter.status = 'ACTIVE';
    } else if (statusParam) {
      filter.stageKey = statusParam;
    } else if (query.stage && query.stage !== 'all') {
      filter.stageKey = query.stage.toLowerCase();
    }

    if (query.fromDate || query.toDate) {
      const dateRange: Record<string, Date> = {};
      if (query.fromDate) dateRange.$gte = new Date(`${query.fromDate}T00:00:00.000Z`);
      if (query.toDate) dateRange.$lte = new Date(`${query.toDate}T23:59:59.999Z`);
      filter.orderDate = dateRange;
    }

    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ orderNo: pattern }, { party: pattern }, { brand: pattern }];
    }

    const orderDocs = await orderRepository.findByFilter(filter);
    const stageByKey = new Map(stages.map(toStageDto).map((st) => [st.key, st]));

    const filteredDtos = orderDocs
      .map((doc) => mapOrderDocToDto(doc, stageByKey.get(doc.stageKey)))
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
      const activeOrdered = stages
        .filter((s) => s.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder);
      const activeNonTerminal = activeOrdered.filter((s) => !s.isTerminal);
      const firstStage = activeNonTerminal[0] ?? activeOrdered[0];
      const initialStageKey = firstStage?.key ?? 'unassigned';
      const now = new Date();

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

      const stageStatuses: Record<string, StageStatusValue> = {};
      for (const st of activeOrdered) {
        stageStatuses[st.key] = st.key === initialStageKey ? 'in_progress' : 'upcoming';
      }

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
          status: 'ACTIVE',
          qaStatus: 'NOT_APPLICABLE',
          orderDate: new Date(`${input.orderDate}T00:00:00.000Z`),
          stageStartedAt: now,
          stageCompletionDays: firstStage?.targetDays ?? null,
          stageStatuses,
          stageData: {},
          history: [
            {
              _id: new mongoose.Types.ObjectId(),
              action: 'order_created',
              summary: `Created sales order ${orderNo} at ${firstStage?.label ?? initialStageKey}`,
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

      return mapOrderDocToDetailDto(created, firstStage, actorPermissions, stages);
    });
  },

  async getOrderById(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
  ): Promise<SalesOrderDetailDto> {
    const stages = await stageRepository.findAll();
    const canView =
      hasPermission(actorPermissions, PERMISSIONS.ORDERS_READ) ||
      hasPermission(actorPermissions, PERMISSIONS.DASHBOARD_READ) ||
      stages.some((st) => hasPermission(actorPermissions, st.requiredPermission));

    if (!canView) {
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
      const stageDoc = stages.find((s) => s.key === normalizedStageKey);
      if (!stageDoc) {
        throw new AppError({
          status: 404,
          code: 'NOT_FOUND',
          message: `Process "${normalizedStageKey}" was not found.`,
        });
      }
      if (!stageDoc.isActive) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: `Process "${stageDoc.label}" is archived and cannot be updated.`,
        });
      }

      const validation = validateDynamicStageData(stageDoc.fields ?? [], input.mode, input.data);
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

      const activeOrdered = stages
        .filter((s) => s.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder);
      const stageLabel = stageDoc.label;

      const now = new Date();
      const setFields: Record<string, unknown> = {
        [`stageData.${normalizedStageKey}`]: validation.data,
      };
      let nextStageKey = existing.stageKey;

      if (input.mode === 'complete') {
        setFields[`stageStatuses.${normalizedStageKey}`] = 'completed';

        if (stageDoc.isTerminal) {
          nextStageKey = stageDoc.key;
          setFields.status = 'DISPATCHED';
          setFields.stageKey = stageDoc.key;
          setFields.stageCompletionDays = null;
        } else if (existing.stageKey === normalizedStageKey || existing.stageKey === 'unassigned') {
          const currentIndex = activeOrdered.findIndex((s) => s.key === normalizedStageKey);
          const nextStage = currentIndex >= 0 ? activeOrdered[currentIndex + 1] : undefined;
          if (nextStage) {
            nextStageKey = nextStage.key;
            setFields.stageKey = nextStage.key;
            setFields.stageStartedAt = now;
            setFields.stageCompletionDays = nextStage.targetDays ?? null;
            setFields[`stageStatuses.${nextStage.key}`] = 'in_progress';
          }
        }
      } else {
        const currentStageStatus = existing.stageStatuses?.[normalizedStageKey];
        if (currentStageStatus !== 'completed') {
          setFields[`stageStatuses.${normalizedStageKey}`] = 'in_progress';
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

  async addComment(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    orderId: string,
    input: AddOrderCommentInput,
  ): Promise<SalesOrderDetailDto> {
    const stages = await stageRepository.findAll();
    const canComment =
      hasPermission(actorPermissions, PERMISSIONS.ORDERS_READ) ||
      hasPermission(actorPermissions, PERMISSIONS.DASHBOARD_READ) ||
      stages.some((st) => hasPermission(actorPermissions, st.requiredPermission));

    if (!canComment) {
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
      const updated = await orderRepository.updateStageSla(
        orderId,
        {
          stageCompletionDays: input.stageCompletionDays,
          stageStartedAt: nextStartedAt,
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
