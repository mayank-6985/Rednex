import {
  type CreateUserRequest,
  type CreateUserResponseDto,
  CreateUserResponseDtoSchema,
  type PaginationMeta,
  type ResetPasswordResponseDto,
  ResetPasswordResponseDtoSchema,
  type UpdateUserRequest,
  type UpdateUserStatusRequest,
  type UserDto,
  UserDtoSchema,
  type UserListQuery,
} from '@sanolet/contracts';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';

const UserListSchema = z.array(UserDtoSchema);

export interface UserListResult {
  items: UserDto[];
  meta: PaginationMeta;
}

export async function fetchUsers(
  query: UserListQuery,
  signal?: AbortSignal,
): Promise<UserListResult> {
  const res = await apiRequest('/api/users', {
    query: {
      page: query.page,
      limit: query.limit,
      search: query.search,
      roleId: query.roleId,
      status: query.status,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    },
    schema: UserListSchema,
    signal,
  });
  return {
    items: res.data,
    meta: res.meta ?? {
      page: query.page,
      limit: query.limit,
      total: res.data.length,
      totalPages: res.data.length === 0 ? 0 : 1,
    },
  };
}

export async function fetchUser(userId: string, signal?: AbortSignal): Promise<UserDto> {
  const res = await apiRequest(`/api/users/${userId}`, {
    schema: UserDtoSchema,
    signal,
  });
  return res.data;
}

export async function createUser(payload: CreateUserRequest): Promise<CreateUserResponseDto> {
  const res = await apiRequest('/api/users', {
    method: 'POST',
    body: payload,
    schema: CreateUserResponseDtoSchema,
  });
  return res.data;
}

export async function updateUser(userId: string, payload: UpdateUserRequest): Promise<UserDto> {
  const res = await apiRequest(`/api/users/${userId}`, {
    method: 'PATCH',
    body: payload,
    schema: UserDtoSchema,
  });
  return res.data;
}

export async function updateUserStatus(
  userId: string,
  payload: UpdateUserStatusRequest,
): Promise<UserDto> {
  const res = await apiRequest(`/api/users/${userId}/status`, {
    method: 'PATCH',
    body: payload,
    schema: UserDtoSchema,
  });
  return res.data;
}

export async function resetUserPassword(userId: string): Promise<ResetPasswordResponseDto> {
  const res = await apiRequest(`/api/users/${userId}/reset-password`, {
    method: 'POST',
    schema: ResetPasswordResponseDtoSchema,
  });
  return res.data;
}
