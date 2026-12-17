import {
  type AuthUserDto,
  type CreateStageInput,
  type DeleteStageResultDto,
  type ReorderStagesInput,
  type StageDefinitionDto,
  type ToggleStageParallelInput,
  type UpdateStageInput,
  applyParallelToggle,
  getProcessReadPermission,
  getProcessUpdatePermission,
  normalizeStageSequences,
  slugifyProcessKey,
  validateAndApplyReorder,
} from '@sanolet/contracts';
import { withTransaction } from '@/db/transaction';
import { AppError, isDuplicateKeyError } from '@/lib/errors';
import { invalidatePermissionCache } from '@/lib/permissionCache';
import { orderRepository } from '@/repositories/order.repository';
import { roleRepository } from '@/repositories/role.repository';
import { stageRepository, toStageDto } from '@/repositories/stage.repository';

export const stageService = {
  async listStages(): Promise<StageDefinitionDto[]> {
    const docs = await stageRepository.findAll();
    const orderCounts = await orderRepository.countByStageReferences(docs.map((d) => d.key));
    return docs.map((doc) => toStageDto(doc, orderCounts.get(doc.key) ?? 0));
  },

  async createStage(_actor: AuthUserDto, input: CreateStageInput): Promise<StageDefinitionDto[]> {
    const key = input.key ?? slugifyProcessKey(input.label);
    try {
      return await withTransaction(async (session) => {
        const duplicate = await stageRepository.findByKey(key, session);
        if (duplicate) {
          throw new AppError({
            status: 409,
            code: 'STAGE_KEY_EXISTS',
            message: `A process with key "${key}" already exists.`,
            fieldErrors: { label: ['Choose a unique process name or key.'] },
          });
        }

        const existingDocs = await stageRepository.findAll(session);
        const existingDtos = existingDocs.map((d) => toStageDto(d));
        const maxDisplayOrder = existingDtos.reduce(
          (max, item) => Math.max(max, item.displayOrder),
          0,
        );

        const created = await stageRepository.create(
          {
            key,
            label: input.label,
            description: input.description ?? '',
            sequence: maxDisplayOrder + 1,
            displayOrder: maxDisplayOrder + 1,
            isParallel: false,
            parallelGroupId: null,
            isSequenceLocked: input.isTerminal,
            isSystem: false,
            isTerminal: input.isTerminal,
            isActive: true,
            showInSidebar: input.showInSidebar,
            sidebarPath: `/orders?stage=${key}`,
            requiredPermission: getProcessReadPermission(key),
            colorToken: input.colorToken,
            targetDays: input.isTerminal ? null : (input.targetDays ?? null),
            fields: input.fields ?? [],
          },
          session,
        );

        const createdDto = toStageDto(created, 0);
        // Keep active non-terminal stages ahead of terminal ("Completes order") stages.
        const combined = [...existingDtos];
        if (!createdDto.isTerminal) {
          const firstTerminalIdx = combined.findIndex((s) => s.isActive && s.isTerminal);
          if (firstTerminalIdx >= 0) {
            combined.splice(firstTerminalIdx, 0, createdDto);
          } else {
            combined.push(createdDto);
          }
        } else {
          combined.push(createdDto);
        }

        const normalized = normalizeStageSequences(combined);
        await stageRepository.persistSequenceBatch(normalized, session);

        const refreshed = await stageRepository.findAll(session);
        const counts = await orderRepository.countByStageReferences(refreshed.map((d) => d.key));
        return refreshed.map((doc) => toStageDto(doc, counts.get(doc.key) ?? 0));
      });
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new AppError({
          status: 409,
          code: 'STAGE_KEY_EXISTS',
          message: `A process with key "${key}" already exists.`,
        });
      }
      throw err;
    }
  },

  async updateStage(
    _actor: AuthUserDto,
    stageId: string,
    input: UpdateStageInput,
  ): Promise<StageDefinitionDto[]> {
    const stages = await withTransaction(async (session) => {
      const existing = await stageRepository.findById(stageId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Process not found.' });
      }
      if (existing.__v !== input.version) {
        throw new AppError({
          status: 409,
          code: 'CONCURRENCY_CONFLICT',
          message: 'This process was updated by someone else. Refresh and retry.',
        });
      }

      const nextIsTerminal = input.isTerminal ?? existing.isTerminal;
      const nextIsActive = input.isActive ?? existing.isActive;
      const breakPairing = (!nextIsActive || nextIsTerminal) && existing.parallelGroupId !== null;

      const patch: Parameters<typeof stageRepository.updateWithVersion>[2] = {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.colorToken !== undefined ? { colorToken: input.colorToken } : {}),
        ...(input.isTerminal !== undefined ? { isTerminal: input.isTerminal } : {}),
        ...(input.showInSidebar !== undefined
          ? { showInSidebar: nextIsActive ? input.showInSidebar : false }
          : !nextIsActive
            ? { showInSidebar: false }
            : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.fields !== undefined ? { fields: input.fields } : {}),
        targetDays: nextIsTerminal
          ? null
          : input.targetDays !== undefined
            ? input.targetDays
            : existing.targetDays,
        ...(breakPairing
          ? { isParallel: false, parallelGroupId: null, isSequenceLocked: nextIsTerminal }
          : {}),
      };

      const updated = await stageRepository.updateWithVersion(
        stageId,
        input.version,
        patch,
        session,
      );
      if (!updated) {
        throw new AppError({
          status: 409,
          code: 'CONCURRENCY_CONFLICT',
          message: 'This process was updated by someone else. Refresh and retry.',
        });
      }

      const allDocs = await stageRepository.findAll(session);
      const dtos = allDocs
        .map((doc) => toStageDto(doc))
        .map((dto) => {
          if (breakPairing && dto.parallelGroupId === existing.parallelGroupId) {
            return {
              ...dto,
              isParallel: false,
              parallelGroupId: null,
              isSequenceLocked: dto.isTerminal,
            };
          }
          return dto;
        });
      const normalized = normalizeStageSequences(dtos);
      await stageRepository.persistSequenceBatch(normalized, session);

      const refreshed = await stageRepository.findAll(session);
      const counts = await orderRepository.countByStageReferences(refreshed.map((d) => d.key));
      return refreshed.map((doc) => toStageDto(doc, counts.get(doc.key) ?? 0));
    });

    invalidatePermissionCache();
    return stages;
  },

  async deleteStage(_actor: AuthUserDto, stageId: string): Promise<DeleteStageResultDto> {
    const result = await withTransaction(async (session) => {
      const existing = await stageRepository.findById(stageId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Process not found.' });
      }

      const refCount = await orderRepository.countReferencingStage(existing.key, session);
      if (refCount > 0) {
        throw new AppError({
          status: 409,
          code: 'STAGE_IN_USE',
          message: `Cannot delete "${existing.label}" because ${refCount} ${refCount === 1 ? 'order references' : 'orders reference'} it. Archive it instead.`,
        });
      }

      await stageRepository.deleteById(stageId, session);

      const remainingDocs = await stageRepository.findAll(session);
      const unlinked = remainingDocs
        .map((doc) => toStageDto(doc))
        .map((dto) => {
          if (existing.parallelGroupId && dto.parallelGroupId === existing.parallelGroupId) {
            return {
              ...dto,
              isParallel: false,
              parallelGroupId: null,
              isSequenceLocked: dto.isTerminal,
            };
          }
          return dto;
        });
      if (unlinked.length > 0) {
        await stageRepository.persistSequenceBatch(normalizeStageSequences(unlinked), session);
      }

      await roleRepository.removePermissions(
        [getProcessReadPermission(existing.key), getProcessUpdatePermission(existing.key)],
        session,
      );

      return { id: stageId, key: existing.key, deleted: true as const };
    });

    invalidatePermissionCache();
    return result;
  },

  async reorderStages(
    _actor: AuthUserDto,
    input: ReorderStagesInput,
  ): Promise<StageDefinitionDto[]> {
    return withTransaction(async (session) => {
      const currentDocs = await stageRepository.findAll(session);
      const currentDtos = currentDocs.map((d) => toStageDto(d));
      const result = validateAndApplyReorder(currentDtos, input.orderedIds);
      if (!result.ok) {
        throw new AppError({
          status: 409,
          code: result.code,
          message: result.message,
        });
      }

      await stageRepository.persistSequenceBatch(result.stages, session);

      const refreshed = await stageRepository.findAll(session);
      const counts = await orderRepository.countByStageReferences(refreshed.map((d) => d.key));
      return refreshed.map((doc) => toStageDto(doc, counts.get(doc.key) ?? 0));
    });
  },

  async toggleParallel(
    _actor: AuthUserDto,
    stageId: string,
    input: ToggleStageParallelInput,
  ): Promise<StageDefinitionDto[]> {
    return withTransaction(async (session) => {
      const currentDocs = await stageRepository.findAll(session);
      const currentDtos = currentDocs.map((d) => toStageDto(d));
      const result = applyParallelToggle(currentDtos, stageId, input.isParallel);
      if (!result.ok) {
        throw new AppError({
          status: result.code === 'NOT_FOUND' ? 404 : 409,
          code: result.code,
          message: result.message,
        });
      }

      await stageRepository.persistSequenceBatch(result.stages, session);

      const refreshed = await stageRepository.findAll(session);
      const counts = await orderRepository.countByStageReferences(refreshed.map((d) => d.key));
      return refreshed.map((doc) => toStageDto(doc, counts.get(doc.key) ?? 0));
    });
  },

  async updateTargetDays(
    _actor: AuthUserDto,
    stageId: string,
    targetDays: number,
  ): Promise<StageDefinitionDto[]> {
    return withTransaction(async (session) => {
      const existing = await stageRepository.findById(stageId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Process not found.' });
      }
      if (existing.isTerminal) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: 'Final stages do not track completion days.',
        });
      }

      await stageRepository.updateTargetDays(stageId, targetDays, session);

      const refreshed = await stageRepository.findAll(session);
      const counts = await orderRepository.countByStageReferences(refreshed.map((d) => d.key));
      return refreshed.map((doc) => toStageDto(doc, counts.get(doc.key) ?? 0));
    });
  },
};
