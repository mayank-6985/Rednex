import {
  type AuthUserDto,
  type OrdersListQuery,
  PERMISSIONS,
  type RecentOrderDto,
  type UpdateOrderStageSlaInput,
  hasPermission,
} from '@rednex/contracts';
import mongoose, { type FilterQuery } from 'mongoose';
import { withTransaction } from '@/db/transaction';
import { AppError } from '@/lib/errors';
import { escapeRegex } from '@/lib/queryHelpers';
import { auditLogRepository } from '@/repositories/audit.repository';
import { mapOrderDocToDto, type OrderDoc, orderRepository } from '@/repositories/order.repository';
import { stageRepository, toStageDto } from '@/repositories/stage.repository';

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
    if (query.stage && query.stage !== 'all') {
      filter.stageKey = query.stage;
    }
    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ orderNo: pattern }, { party: pattern }, { brand: pattern }];
    }

    const [stageDocs, orderDocs] = await Promise.all([
      Promise.resolve(stages),
      orderRepository.findByFilter(filter),
    ]);
    const stageByKey = new Map(stageDocs.map(toStageDto).map((st) => [st.key, st]));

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
      if (actor.plantScope !== 'All' && existing.plant !== actor.plantScope) {
        throw new AppError({
          status: 403,
          code: 'FORBIDDEN',
          message: 'You cannot modify orders outside your assigned plant.',
        });
      }

      const stageDocs = await stageRepository.findAll(session);
      const st = stageDocs.find((s) => s.key === existing.stageKey);
      const before = {
        stageCompletionDays: existing.stageCompletionDays ?? st?.targetDays ?? null,
        stageStartedAt: existing.stageStartedAt?.toISOString() ?? null,
      };

      const nextStartedAt = input.stageStartedAt ? new Date(input.stageStartedAt) : undefined;
      const updated = await orderRepository.updateStageSla(
        orderId,
        { stageCompletionDays: input.stageCompletionDays, stageStartedAt: nextStartedAt },
        session,
      );

      await auditLogRepository.append(
        {
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorName: actor.name,
          actorEmail: actor.email,
          targetResource: 'order',
          targetId: orderId,
          action: 'order_sla_update',
          summary: `Updated completion days for ${existing.orderNo} to ${input.stageCompletionDays} days`,
          before,
          after: {
            stageCompletionDays: input.stageCompletionDays,
            stageStartedAt: (nextStartedAt ?? existing.stageStartedAt).toISOString(),
          },
        },
        session,
      );

      return mapOrderDocToDto(updated ?? existing, st);
    });
  },
};
