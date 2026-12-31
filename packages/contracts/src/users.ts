import { z } from 'zod';
import {
  OBJECT_ID_REGEX,
  ObjectIdStringSchema,
  PaginationQuerySchema,
  PlantScopeSchema,
  SafeSearchStringSchema,
  SortOrderSchema,
} from './common.js';

const RoleSelectIdSchema = z
  .string()
  .min(1, 'Please select a role')
  .regex(OBJECT_ID_REGEX, 'Please select a valid role');

export const UserStatusSchema = z.enum(['active', 'inactive']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const UserSortBySchema = z.enum(['name', 'email', 'status', 'createdAt', 'updatedAt']);
export type UserSortBy = z.infer<typeof UserSortBySchema>;

export const UserListQuerySchema = PaginationQuerySchema.extend({
  search: SafeSearchStringSchema.optional(),
  roleId: z.string().trim().min(1).max(64).optional(),
  status: UserStatusSchema.optional(),
  sortBy: UserSortBySchema.default('createdAt'),
  sortOrder: SortOrderSchema,
}).strict();
export type UserListQuery = z.infer<typeof UserListQuerySchema>;

export const UserDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  roleId: z.string().min(1),
  roleKey: z.string().min(1),
  roleName: z.string().min(1),
  plantScope: PlantScopeSchema,
  status: UserStatusSchema,
  mustChangePassword: z.boolean(),
  version: z.number().int().min(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type UserDto = z.infer<typeof UserDtoSchema>;

export const CreateUserRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
    roleId: RoleSelectIdSchema,
    plantScope: PlantScopeSchema.default('All'),
  })
  .strict();
export type CreateUserRequest = z.infer<typeof CreateUserRequestSchema>;

export const CreateUserResponseDtoSchema = z.object({
  user: UserDtoSchema,
  temporaryPassword: z.string().min(7),
});
export type CreateUserResponseDto = z.infer<typeof CreateUserResponseDtoSchema>;

export const UpdateUserRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254).optional(),
    roleId: ObjectIdStringSchema.optional(),
    plantScope: PlantScopeSchema.optional(),
    version: z.number().int().min(0),
  })
  .strict();
export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;

export const UpdateUserStatusRequestSchema = z
  .object({
    status: UserStatusSchema,
  })
  .strict();
export type UpdateUserStatusRequest = z.infer<typeof UpdateUserStatusRequestSchema>;

export const ResetPasswordResponseDtoSchema = z.object({
  userId: z.string().min(1),
  temporaryPassword: z.string().min(7),
  mustChangePassword: z.literal(true),
});
export type ResetPasswordResponseDto = z.infer<typeof ResetPasswordResponseDtoSchema>;
