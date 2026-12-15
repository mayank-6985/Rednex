import {
  type AuthUserDto,
  type ReorderStagesInput,
  type StageDefinitionDto,
  type ToggleStageParallelInput,
  applyParallelToggle,
  validateAndApplyReorder,
} from '@rednex/contracts';
import mongoose from 'mongoose';
import { withTransaction } from '@/db/transaction';
import { AppError } from '@/lib/errors';
import { auditLogRepository } from '@/repositories/audit.repository';
import { stageRepository, toStageDto } from '@/repositories/stage.repository';

export const stageService = {
  async listStages(): Promise<StageDefinitionDto[]> {
    const docs = await stageRepository.findAll();
    return docs.map(toStageDto);
  },

  async reorderStages(
    actor: AuthUserDto,
    input: ReorderStagesInput,
  ): Promise<StageDefinitionDto[]> {
    return withTransaction(async (session) => {
      const currentDocs = await stageRepository.findAll(session);
      const currentDtos = currentDocs.map(toStageDto);
      const result = validateAndApplyReorder(currentDtos, input.orderedIds);
      if (!result.ok) {
        throw new AppError({
          status: 409,
          code: result.code,
          message: result.message,
        });
      }

      await stageRepository.persistSequenceBatch(result.stages, session);
      await auditLogRepository.append(
        {
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorName: actor.name,
          actorEmail: actor.email,
          targetResource: 'stage',
          targetId: 'pipeline',
          action: 'stage_reorder',
          summary: 'Updated order process sequence',
          before: { order: currentDtos.map((s) => s.key) },
          after: { order: result.stages.map((s) => s.key) },
        },
        session,
      );

      const refreshed = await stageRepository.findAll(session);
      return refreshed.map(toStageDto);
    });
  },

  async toggleParallel(
    actor: AuthUserDto,
    stageId: string,
    input: ToggleStageParallelInput,
  ): Promise<StageDefinitionDto[]> {
    return withTransaction(async (session) => {
      const currentDocs = await stageRepository.findAll(session);
      const currentDtos = currentDocs.map(toStageDto);
      const result = applyParallelToggle(currentDtos, stageId, input.isParallel);
      if (!result.ok) {
        throw new AppError({
          status: result.code === 'NOT_FOUND' ? 404 : 409,
          code: result.code,
          message: result.message,
        });
      }

      const target = result.stages.find((s) => s.id === stageId);
      await stageRepository.persistSequenceBatch(result.stages, session);
      await auditLogRepository.append(
        {
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorName: actor.name,
          actorEmail: actor.email,
          targetResource: 'stage',
          targetId: stageId,
          action: 'stage_parallel_toggle',
          summary: `${input.isParallel ? 'Enabled' : 'Disabled'} parallel pairing on ${target?.label ?? stageId}`,
          before: { isParallel: !input.isParallel },
          after: { isParallel: input.isParallel, parallelGroupId: target?.parallelGroupId ?? null },
        },
        session,
      );

      const refreshed = await stageRepository.findAll(session);
      return refreshed.map(toStageDto);
    });
  },

  async updateTargetDays(
    actor: AuthUserDto,
    stageId: string,
    targetDays: number,
  ): Promise<StageDefinitionDto[]> {
    return withTransaction(async (session) => {
      const existing = await stageRepository.findById(stageId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Stage not found.' });
      }
      if (existing.isTerminal) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Terminal stages do not track completion days.',
        });
      }

      await stageRepository.updateTargetDays(stageId, targetDays, session);
      await auditLogRepository.append(
        {
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorName: actor.name,
          actorEmail: actor.email,
          targetResource: 'stage',
          targetId: stageId,
          action: 'stage_target_days_update',
          summary: `Updated ${existing.label} completion days to ${targetDays}`,
          before: { targetDays: existing.targetDays ?? null },
          after: { targetDays },
        },
        session,
      );

      const refreshed = await stageRepository.findAll(session);
      return refreshed.map(toStageDto);
    });
  },
};
