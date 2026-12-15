import {
  type AuthUserDto,
  type CreateRoleRequest,
  type RoleDto,
  type UpdateRoleRequest,
  hasAllPermissions,
  SYSTEM_ROLE_KEYS,
} from '@rednex/contracts';
import mongoose from 'mongoose';
import { withTransaction } from '@/db/transaction';
import { AppError, isDuplicateKeyError } from '@/lib/errors';
import { invalidatePermissionCache } from '@/lib/permissionCache';
import { auditLogRepository } from '@/repositories/audit.repository';
import { roleRepository, toRoleDto } from '@/repositories/role.repository';
import { userRepository } from '@/repositories/user.repository';

export const roleService = {
  async listRoles(): Promise<RoleDto[]> {
    const [roles, counts] = await Promise.all([
      roleRepository.findAll(),
      userRepository.countByRoleGroups(),
    ]);
    const countMap = new Map(counts.map((item) => [item._id.toHexString(), item.count]));
    return roles.map((role) => toRoleDto(role, countMap.get(role._id.toHexString()) ?? 0));
  },

  async createRole(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    input: CreateRoleRequest,
  ): Promise<RoleDto> {
    if (!actorPermissions.has('*') && !hasAllPermissions(actorPermissions, input.permissions)) {
      throw new AppError({
        status: 403,
        code: 'PRIVILEGE_ESCALATION_FORBIDDEN',
        message: 'You cannot grant permissions that you do not possess.',
      });
    }

    const key = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const uniquePermissions = Array.from(new Set(input.permissions));

    try {
      const created = await withTransaction(async (session) => {
        const doc = await roleRepository.create(
          {
            key,
            name: input.name,
            description: input.description,
            isSystem: false,
            permissions: uniquePermissions,
          },
          session,
        );
        await auditLogRepository.append(
          {
            actorId: new mongoose.Types.ObjectId(actor.id),
            actorName: actor.name,
            actorEmail: actor.email,
            targetResource: 'role',
            targetId: doc._id.toHexString(),
            action: 'create',
            summary: `Created role ${doc.name}`,
            before: null,
            after: { name: doc.name, permissions: doc.permissions },
          },
          session,
        );
        return doc;
      });
      return toRoleDto(created, 0);
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new AppError({
          status: 409,
          code: 'ROLE_NAME_EXISTS',
          message: 'A role with this name already exists.',
        });
      }
      throw err;
    }
  },

  async updateRole(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    roleId: string,
    input: UpdateRoleRequest,
  ): Promise<RoleDto> {
    if (!actorPermissions.has('*') && !hasAllPermissions(actorPermissions, input.permissions)) {
      throw new AppError({
        status: 403,
        code: 'PRIVILEGE_ESCALATION_FORBIDDEN',
        message: 'You cannot grant permissions that you do not possess.',
      });
    }

    const updated = await withTransaction(async (session) => {
      const existing = await roleRepository.findById(roleId, session);
      if (!existing) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'Role not found.' });
      }
      if (existing.isSystem && existing.key === SYSTEM_ROLE_KEYS.ADMIN) {
        throw new AppError({
          status: 409,
          code: 'SYSTEM_ROLE_PROTECTED',
          message: 'The Admin system role cannot be restricted or modified.',
        });
      }

      const patch = {
        name: existing.isSystem ? existing.name : (input.name ?? existing.name),
        description: input.description ?? existing.description,
        permissions: Array.from(new Set(input.permissions)),
      };

      const nextDoc = await roleRepository.updateById(roleId, patch, session);
      await auditLogRepository.append(
        {
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorName: actor.name,
          actorEmail: actor.email,
          targetResource: 'role',
          targetId: roleId,
          action: 'role_update',
          summary: `Updated permissions for ${existing.name}`,
          before: {
            name: existing.name,
            description: existing.description,
            permissions: existing.permissions,
          },
          after: patch,
        },
        session,
      );
      return nextDoc!;
    });

    invalidatePermissionCache(roleId);
    return toRoleDto(updated);
  },
};
