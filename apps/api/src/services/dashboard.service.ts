import {
  type AuthUserDto,
  type DashboardSummaryDto,
  type DashboardSummaryQuery,
  type OrderBadgeDto,
} from '@rednex/contracts';
import type { FilterQuery } from 'mongoose';
import { escapeRegex } from '@/lib/queryHelpers';
import { type OrderDoc, orderRepository } from '@/repositories/order.repository';
import { stageRepository, toStageDto } from '@/repositories/stage.repository';

export const dashboardService = {
  async getSummary(actor: AuthUserDto, query: DashboardSummaryQuery): Promise<DashboardSummaryDto> {
    const effectivePlant = actor.plantScope !== 'All' ? actor.plantScope : query.plant;

    const baseMatch: FilterQuery<OrderDoc> = {};
    if (effectivePlant !== 'All') {
      baseMatch.plant = effectivePlant;
    }

    const recentMatch: FilterQuery<OrderDoc> = {};
    if (query.stage) {
      recentMatch.stageKey = query.stage;
    }
    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      recentMatch.$or = [{ orderNo: pattern }, { party: pattern }, { brand: pattern }];
    }

    const [stageDocs, facet] = await Promise.all([
      stageRepository.findAllActive(),
      orderRepository.aggregateDashboardSummary(baseMatch, recentMatch, 25),
    ]);

    const stages = stageDocs.map(toStageDto);
    const stageByKey = new Map(stages.map((s) => [s.key, s]));
    const countsByKey = new Map(facet.stageCounts.map((entry) => [entry._id, entry.count]));
    const kpiRow = facet.kpis[0] ?? { total: 0, active: 0, dispatched: 0, cancelled: 0 };

    const recentOrders = facet.recentOrders.map((order) => {
      const stage = stageByKey.get(order.stageKey);
      const badges: OrderBadgeDto[] = [];
      if (order.status === 'CANCELLED') {
        badges.push({ label: 'Cancelled', tone: 'danger' });
      } else if (order.status === 'DISPATCHED') {
        badges.push({ label: 'Dispatched', tone: 'success' });
      } else {
        badges.push({ label: stage?.label ?? order.stageKey, tone: 'primary' });
      }
      if (order.qaStatus === 'PENDING' && order.status !== 'CANCELLED') {
        badges.push({ label: 'QA Pending', tone: 'warning' });
      }

      return {
        id: order._id.toHexString(),
        orderNo: order.orderNo,
        party: order.party,
        brand: order.brand,
        plant: order.plant,
        stageKey: order.stageKey,
        stageLabel: order.status === 'CANCELLED' ? 'Cancelled' : (stage?.label ?? order.stageKey),
        stageColorToken: stage?.colorToken ?? 'slate',
        status: order.status,
        qaStatus: order.qaStatus,
        orderDate: order.orderDate.toISOString().slice(0, 10),
        badges,
      };
    });

    return {
      kpis: {
        total: kpiRow.total,
        active: kpiRow.active,
        dispatched: kpiRow.dispatched,
        cancelled: kpiRow.cancelled,
      },
      stages,
      pipelineCounts: stages.map((stage) => ({
        ...stage,
        count: countsByKey.get(stage.key) ?? 0,
      })),
      recentOrders,
      generatedAt: new Date().toISOString(),
    };
  },
};
