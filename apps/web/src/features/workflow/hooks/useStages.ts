import {
  type CreateStageInput,
  type StageDefinitionDto,
  type UpdateStageInput,
  applyParallelToggle,
  groupStagesByStep,
  type PipelineStepGroup,
  validateAndApplyReorder,
} from '@sanolet/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { dashboardQueryKeys } from '@/features/dashboard/hooks/useDashboardSummary';
import { rolesQueryKeys } from '@/features/roles/hooks/useRoles';
import {
  createStage,
  deleteStage,
  fetchStages,
  reorderStages,
  toggleStageParallel,
  updateStage,
  updateStageTargetDays,
} from '../services/stages.service';

export const stagesQueryKeys = {
  all: ['stages'] as const,
  list: () => [...stagesQueryKeys.all, 'list'] as const,
};

export function useStages(enabled = true) {
  const query = useQuery({
    queryKey: stagesQueryKeys.list(),
    queryFn: ({ signal }) => fetchStages(signal),
    enabled,
    staleTime: 60 * 1000,
  });

  // Memoize grouped step structure shared across Sidebar, Dashboard, and Process Builder.
  const stepGroups = useMemo<PipelineStepGroup[]>(
    () => groupStagesByStep(query.data ?? ([] as StageDefinitionDto[])),
    [query.data],
  );

  return {
    ...query,
    stages: query.data ?? [],
    stepGroups,
  };
}

export function useCreateStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateStageInput) => createStage(payload),
    onSuccess: (updatedStages) => {
      queryClient.setQueryData(stagesQueryKeys.list(), updatedStages);
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: rolesQueryKeys.catalog() });
    },
  });
}

export function useUpdateStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ stageId, payload }: { stageId: string; payload: UpdateStageInput }) =>
      updateStage(stageId, payload),
    onSuccess: (updatedStages) => {
      queryClient.setQueryData(stagesQueryKeys.list(), updatedStages);
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: rolesQueryKeys.catalog() });
    },
  });
}

export function useDeleteStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (stageId: string) => deleteStage(stageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: stagesQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: rolesQueryKeys.all });
    },
  });
}

export function useReorderStages() {
  const queryClient = useQueryClient();
  // Serialize rapid reorder API calls so earlier responses never overwrite newer clicks.
  const queueState = useMemo(
    () => ({
      seq: 0,
      chain: Promise.resolve(),
    }),
    [],
  );

  return useMutation({
    mutationFn: (orderedIds: string[]) => {
      const next = queueState.chain.then(() => reorderStages({ orderedIds }));
      queueState.chain = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    onMutate: (orderedIds) => {
      const reqSeq = ++queueState.seq;
      const previous = queryClient.getQueryData<StageDefinitionDto[]>(stagesQueryKeys.list());
      if (previous) {
        const preview = validateAndApplyReorder(previous, orderedIds);
        if (preview.ok) {
          queryClient.setQueryData(stagesQueryKeys.list(), preview.stages);
        }
      }
      void queryClient.cancelQueries({ queryKey: stagesQueryKeys.list() });
      return { previous, reqSeq };
    },
    onError: (_err, _orderedIds, context) => {
      if (context?.reqSeq === queueState.seq && context.previous) {
        queryClient.setQueryData(stagesQueryKeys.list(), context.previous);
      } else {
        void queryClient.invalidateQueries({ queryKey: stagesQueryKeys.list() });
      }
    },
    onSuccess: (updatedStages, _orderedIds, context) => {
      if (context?.reqSeq === queueState.seq) {
        queryClient.setQueryData(stagesQueryKeys.list(), updatedStages);
        void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      }
    },
  });
}

export function useToggleStageParallel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ stageId, isParallel }: { stageId: string; isParallel: boolean }) =>
      toggleStageParallel(stageId, { isParallel }),
    onMutate: async ({ stageId, isParallel }) => {
      await queryClient.cancelQueries({ queryKey: stagesQueryKeys.list() });
      const previous = queryClient.getQueryData<StageDefinitionDto[]>(stagesQueryKeys.list());
      if (previous) {
        const preview = applyParallelToggle(previous, stageId, isParallel);
        if (preview.ok) {
          queryClient.setQueryData(stagesQueryKeys.list(), preview.stages);
        }
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(stagesQueryKeys.list(), context.previous);
      }
    },
    onSuccess: (updatedStages) => {
      queryClient.setQueryData(stagesQueryKeys.list(), updatedStages);
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
    },
  });
}

export function useUpdateStageTargetDays() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ stageId, targetDays }: { stageId: string; targetDays: number }) =>
      updateStageTargetDays(stageId, { targetDays }),
    onSuccess: (updatedStages) => {
      queryClient.setQueryData(stagesQueryKeys.list(), updatedStages);
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
    },
  });
}
