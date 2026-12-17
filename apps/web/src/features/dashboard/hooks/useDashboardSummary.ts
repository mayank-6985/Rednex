import {
  type DashboardSummaryDto,
  groupStagesByStep,
  type PipelineStageCountDto,
  type PlantFilter,
  PlantFilterSchema,
} from '@sanolet/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { PERMISSIONS } from '@sanolet/contracts';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { fetchDashboardSummary } from '../services/dashboard.service';

export const dashboardQueryKeys = {
  all: ['dashboard'] as const,
  summary: (params: { plant: PlantFilter; stage?: string; search?: string }) =>
    [...dashboardQueryKeys.all, 'summary', params] as const,
};

export interface PipelineStepViewModel {
  stepNumber: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  stages: PipelineStageCountDto[];
}

export function useDashboardSummary() {
  const { user, isLoading: authLoading } = useAuth();
  const canReadDashboard = usePermission(PERMISSIONS.DASHBOARD_READ);
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebouncedValue(searchInput, 200);

  const plantLocked = Boolean(user && user.plantScope !== 'All');
  const parsedPlant = PlantFilterSchema.safeParse(searchParams.get('plant') ?? 'All');
  const effectivePlant: PlantFilter = plantLocked
    ? user!.plantScope
    : parsedPlant.success
      ? parsedPlant.data
      : 'All';

  const activeStage = searchParams.get('stage') ?? undefined;
  const trimmedSearch = debouncedSearch.trim() || undefined;

  // Keep ?q= synchronized with debounced search so page refreshes preserve the filter.
  useEffect(() => {
    const currentQ = searchParams.get('q') ?? undefined;
    if (currentQ === trimmedSearch) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (trimmedSearch) next.set('q', trimmedSearch);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [trimmedSearch, searchParams, setSearchParams]);

  const queryParams = useMemo(
    () => ({
      plant: effectivePlant,
      stage: activeStage,
      search: trimmedSearch,
    }),
    [effectivePlant, activeStage, trimmedSearch],
  );

  const query = useQuery<DashboardSummaryDto>({
    queryKey: dashboardQueryKeys.summary(queryParams),
    queryFn: ({ signal }) => fetchDashboardSummary(queryParams, signal),
    enabled: !authLoading && canReadDashboard,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });

  // Memoize pipeline step view-model so parallel pairs render grouped with live counts.
  const pipelineSteps = useMemo<PipelineStepViewModel[]>(() => {
    const data = query.data;
    if (!data) return [];
    const countsByKey = new Map(data.pipelineCounts.map((item) => [item.key, item]));
    return groupStagesByStep(data.stages).map((group) => ({
      stepNumber: group.stepNumber,
      isParallel: group.isParallel,
      parallelGroupId: group.parallelGroupId,
      stages: group.stages.map(
        (stage) =>
          countsByKey.get(stage.key) ?? {
            ...stage,
            count: 0,
            pendingCount: 0,
            overdueCount: 0,
            dueSoonCount: 0,
          },
      ),
    }));
  }, [query.data]);

  const setPlant = useCallback(
    (nextPlant: PlantFilter) => {
      if (plantLocked) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextPlant === 'All') next.delete('plant');
          else next.set('plant', nextPlant);
          return next;
        },
        { replace: true },
      );
    },
    [plantLocked, setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchInput('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('stage');
        next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  return {
    ...query,
    authLoading,
    canReadDashboard,
    plantLocked,
    effectivePlant,
    setPlant,
    activeStage,
    searchInput,
    setSearchInput,
    clearFilters,
    pipelineSteps,
  };
}

export interface StageOverdueSummary {
  pendingCount: number;
  overdueCount: number;
  dueSoonCount: number;
}

const EMPTY_STAGE_OVERDUE_MAP = new Map<string, StageOverdueSummary>();

export function useStageOverdueMap(): Map<string, StageOverdueSummary> {
  const { user, isLoading: authLoading } = useAuth();
  const canReadDashboard = usePermission(PERMISSIONS.DASHBOARD_READ);
  const plant: PlantFilter = user && user.plantScope !== 'All' ? user.plantScope : 'All';

  const params = useMemo(() => ({ plant }), [plant]);

  const query = useQuery<DashboardSummaryDto, Error, Map<string, StageOverdueSummary>>({
    queryKey: dashboardQueryKeys.summary(params),
    queryFn: ({ signal }) => fetchDashboardSummary(params, signal),
    enabled: !authLoading && canReadDashboard,
    staleTime: 30 * 1000,
    select: (summary) => {
      const map = new Map<string, StageOverdueSummary>();
      for (const item of summary.pipelineCounts) {
        map.set(item.key, {
          pendingCount: item.pendingCount,
          overdueCount: item.overdueCount,
          dueSoonCount: item.dueSoonCount,
        });
      }
      return map;
    },
  });

  return query.data ?? EMPTY_STAGE_OVERDUE_MAP;
}
