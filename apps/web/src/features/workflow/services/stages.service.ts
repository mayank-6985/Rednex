import {
  type StageDefinitionDto,
  StageDefinitionDtoSchema,
  type ToggleStageParallelInput,
  type ReorderStagesInput,
  type UpdateStageTargetDaysInput,
} from '@rednex/contracts';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';

const StagesListSchema = z.array(StageDefinitionDtoSchema);

export async function fetchStages(signal?: AbortSignal): Promise<StageDefinitionDto[]> {
  const res = await apiRequest('/api/stages', {
    schema: StagesListSchema,
    signal,
  });
  return res.data;
}

export async function reorderStages(payload: ReorderStagesInput): Promise<StageDefinitionDto[]> {
  const res = await apiRequest('/api/stages/reorder', {
    method: 'PATCH',
    body: payload,
    schema: StagesListSchema,
  });
  return res.data;
}

export async function toggleStageParallel(
  stageId: string,
  payload: ToggleStageParallelInput,
): Promise<StageDefinitionDto[]> {
  const res = await apiRequest(`/api/stages/${stageId}/parallel`, {
    method: 'PATCH',
    body: payload,
    schema: StagesListSchema,
  });
  return res.data;
}

export async function updateStageTargetDays(
  stageId: string,
  payload: UpdateStageTargetDaysInput,
): Promise<StageDefinitionDto[]> {
  const res = await apiRequest(`/api/stages/${stageId}/target-days`, {
    method: 'PATCH',
    body: payload,
    schema: StagesListSchema,
  });
  return res.data;
}
