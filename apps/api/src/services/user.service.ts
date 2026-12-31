import {
  type AuthUserDto,
  type CreateUserRequest,
  type CreateUserResponseDto,
  type ResetPasswordResponseDto,
  type UpdateUserRequest,
  type UpdateUserStatusRequest,
  type UserDto,
  type UserListQuery,
  hasAllPermissions,
  SYSTEM_ROLE_KEYS,
} from '@sanolet/contracts';
import mongoose, { type FilterQuery } from 'mongoose';
import { withTransaction } from '@/db/transaction';
import { generateTemporaryPassword, hashPassword } from '@/lib/crypto';
import { AppError, isDuplicateKeyError, isVersionError } from '@/lib/errors';
import { buildPaginationMeta, escapeRegex } from '@/lib/queryHelpers';
import { resetLoginRateLimitByEmail } from '@/lib/rateLimiter';
import { type RoleDoc, roleRepository } from '@/repositories/role.repository';
import { sessionRepository } from '@/repositories/session.repository';
import { toUserDto, type UserDoc, userRepository } from '@/repositories/user.repository';

function assertNoPrivilegeEscalation(actorPermissions: ReadonlySet<string>, targetRole: RoleDoc) {
  if (actorPermissions.has('*')) return;
  if (!hasAllPermissions(actorPermissions, targetRole.permissions)) {
    throw new AppError({
      status: 403,
      code: 'PRIVILEGE_ESCALATION_FORBIDDEN',
      message: 'You cannot assign a role with permissions you do not hold.',
    });
  }
}

export const userService = {
  async listUsers(query: UserListQuery) {
    const filter: FilterQuery<UserDoc> = {};
    if (query.status) filter.status = query.status;
    if (query.roleId && mongoose.isValidObjectId(query.roleId)) {
      filter.roleId = new mongoose.Types.ObjectId(query.roleId);
    } else if (query.roleId) {
      return { items: [] as UserDto[], meta: buildPaginationMeta(query.page, query.limit, 0) };
    }
    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const sortDir: 1 | -1 = query.sortOrder === 'asc' ? 1 : -1;
    const skip = (query.page - 1) * query.limit;

    const [{ items, total }, roles] = await Promise.all([
      userRepository.list({
        filter,
        sort: { [query.sortBy]: sortDir, _id: 1 },
        skip,
        limit: query.limit,
      }),
      roleRepository.findAll(),
    ]);
    const roleMap = new Map(roles.map((r) => [r._id.toHexString(), r]));

    return {
      items: items.map((doc) => toUserDto(doc, roleMap.get(doc.roleId.toHexString()))),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async getUserById(userId: string): Promise<UserDto> {
    const doc = await userRepository.findById(userId);
    if (!doc) {
      throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'User not found.' });
    }
    const role = await roleRepository.findById(doc.roleId);
    return toUserDto(doc, role);
  },

  async createUser(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    input: CreateUserRequest,
  ): Promise<CreateUserResponseDto> {
    const role = await roleRepository.findById(input.roleId);
    if (!role) {
      throw new AppError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Selected role does not exist.',
      });
    }
    assertNoPrivilegeEscalation(actorPermissions, role);

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    try {
      const created = await withTransaction(async (session) => {
        const doc = await userRepository.create(
          {
            name: input.name,
            email: input.email.trim().toLowerCase(),
            passwordHash,
            roleId: role._id,
            plantScope: input.plantScope,
            status: 'active',
            mustChangePassword: true,
          },
          session,
        );

        return doc;
      });

      return { user: toUserDto(created, role), temporaryPassword };
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new AppError({
          status: 409,
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'A user with this email address already exists.',
          fieldErrors: { email: ['Email address is already registered.'] },
        });
      }
      throw err;
    }
  },

  async updateUser(
    actor: AuthUserDto,
    actorPermissions: ReadonlySet<string>,
    userId: string,
    input: UpdateUserRequest,
  ): Promise<UserDto> {
    try {
      return await withTransaction(async (session) => {
        const doc = await userRepository.findByIdDocument(userId, session);
        if (!doc) {
          throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'User not found.' });
        }

        if (doc.__v !== input.version) {
          throw new AppError({
            status: 409,
            code: 'CONCURRENCY_CONFLICT',
            message: 'This user was modified by someone else. Refresh and retry.',
          });
        }

        const previousRole = await roleRepository.findById(doc.roleId, session);
        let nextRole = previousRole;

        if (input.roleId && input.roleId !== doc.roleId.toHexString()) {
          if (actor.id === doc._id.toHexString()) {
            throw new AppError({
              status: 409,
              code: 'SELF_DEMOTION_FORBIDDEN',
              message: 'You cannot change your own role.',
            });
          }

          nextRole = await roleRepository.findById(input.roleId, session);
          if (!nextRole) {
            throw new AppError({
              status: 404,
              code: 'NOT_FOUND',
              message: 'Selected role does not exist.',
            });
          }
          assertNoPrivilegeEscalation(actorPermissions, nextRole);

          if (previousRole?.key === SYSTEM_ROLE_KEYS.ADMIN && doc.status === 'active') {
            const otherAdmins = await userRepository.countActiveByRole(
              previousRole._id,
              doc._id.toHexString(),
              session,
            );
            if (otherAdmins === 0) {
              throw new AppError({
                status: 409,
                code: 'LAST_ADMIN_PROTECTED',
                message: 'At least one active Admin must remain in the system.',
              });
            }
          }
        }

        if (input.name !== undefined) doc.name = input.name;
        if (input.email !== undefined) doc.email = input.email.trim().toLowerCase();
        if (input.roleId !== undefined && nextRole) doc.roleId = nextRole._id;
        if (input.plantScope !== undefined) doc.plantScope = input.plantScope;
        await doc.save({ session });

        return toUserDto(doc.toObject<UserDoc>(), nextRole);
      });
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new AppError({
          status: 409,
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'A user with this email address already exists.',
          fieldErrors: { email: ['Email address is already registered.'] },
        });
      }
      if (isVersionError(err)) {
        throw new AppError({
          status: 409,
          code: 'CONCURRENCY_CONFLICT',
          message: 'This user was modified by someone else. Refresh and retry.',
        });
      }
      throw err;
    }
  },

  async updateStatus(
    actor: AuthUserDto,
    userId: string,
    input: UpdateUserStatusRequest,
  ): Promise<UserDto> {
    const result = await withTransaction(async (session) => {
      const target = await userRepository.findById(userId, session);
      if (!target) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'User not found.' });
      }

      if (actor.id === target._id.toHexString() && input.status === 'inactive') {
        throw new AppError({
          status: 409,
          code: 'SELF_DEACTIVATION_FORBIDDEN',
          message: 'You cannot deactivate your own active account.',
        });
      }

      const role = await roleRepository.findById(target.roleId, session);
      if (
        input.status === 'inactive' &&
        role?.key === SYSTEM_ROLE_KEYS.ADMIN &&
        target.status === 'active'
      ) {
        const otherAdmins = await userRepository.countActiveByRole(
          role._id,
          target._id.toHexString(),
          session,
        );
        if (otherAdmins === 0) {
          throw new AppError({
            status: 409,
            code: 'LAST_ADMIN_PROTECTED',
            message: 'At least one active Admin must remain in the system.',
          });
        }
      }

      const updated = await userRepository.updateStatus(target._id, input.status, session);
      if (input.status === 'inactive') {
        await sessionRepository.deleteAllForUser(target._id, session);
      } else {
        await userRepository.clearLoginFailures(target._id, session);
      }

      return { dto: toUserDto(updated!, role), email: target.email };
    });

    if (input.status === 'active') {
      resetLoginRateLimitByEmail(result.email);
    }
    return result.dto;
  },

  async resetPassword(_actor: AuthUserDto, userId: string): Promise<ResetPasswordResponseDto> {
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    const targetEmail = await withTransaction(async (session) => {
      const target = await userRepository.findById(userId, session);
      if (!target) {
        throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'User not found.' });
      }
      await userRepository.updatePassword(target._id, passwordHash, true, session);
      await sessionRepository.deleteAllForUser(target._id, session);
      return target.email;
    });

    resetLoginRateLimitByEmail(targetEmail);
    return { userId, temporaryPassword, mustChangePassword: true };
  },
};
