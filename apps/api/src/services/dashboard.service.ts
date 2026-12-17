import {
  type AuthUserDto,
  type DashboardSummaryDto,
  type DashboardSummaryQuery,
  computeStageSlaStatus,
} from '@sanolet/contracts';
import type { FilterQuery } from 'mongoose';
import { escapeRegex } from '@/lib/queryHelpers';
import { mapOrderDocToDto, type OrderDoc, orderRepository } from '@/repositories/order.repository';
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

    let overdueTotal = 0;
    let dueSoonTotal = 0;
    const slaBuckets = new Map<
      string,
      { pendingCount: number; overdueCount: number; dueSoonCount: number }
    >();

    for (const row of facet.activeSlaRows) {
      const st = stageByKey.get(row.stageKey);
      const effectiveDays = row.stageCompletionDays ?? st?.targetDays ?? null;
      const sla = computeStageSlaStatus(row.stageStartedAt, effectiveDays, 'ACTIVE');
      const bucket = slaBuckets.get(row.stageKey) ?? {
        pendingCount: 0,
        overdueCount: 0,
        dueSoonCount: 0,
      };
      bucket.pendingCount += 1;
      if (sla.state === 'overdue') {
        bucket.overdueCount += 1;
        overdueTotal += 1;
      } else if (sla.state === 'due_soon') {
        bucket.dueSoonCount += 1;
        dueSoonTotal += 1;
      }
      slaBuckets.set(row.stageKey, bucket);
    }

    const recentOrders = facet.recentOrders.map((order) =>
      mapOrderDocToDto(order, stageByKey.get(order.stageKey)),
    );

    return {
      kpis: {
        total: kpiRow.total,
        active: kpiRow.active,
        dispatched: kpiRow.dispatched,
        cancelled: kpiRow.cancelled,
        overdue: overdueTotal,
        dueSoon: dueSoonTotal,
      },
      stages,
      pipelineCounts: stages.map((stage) => {
        const bucket = slaBuckets.get(stage.key) ?? {
          pendingCount: 0,
          overdueCount: 0,
          dueSoonCount: 0,
        };
        return {
          ...stage,
          count: countsByKey.get(stage.key) ?? 0,
          pendingCount: bucket.pendingCount,
          overdueCount: bucket.overdueCount,
          dueSoonCount: bucket.dueSoonCount,
        };
      }),
      recentOrders,
      generatedAt: new Date().toISOString(),
    };
  },
};
