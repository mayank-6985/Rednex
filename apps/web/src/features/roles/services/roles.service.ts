import {
  type CreateRoleRequest,
  type PermissionCatalogGroupDto,
  PermissionCatalogGroupDtoSchema,
  type RoleDto,
  RoleDtoSchema,
  type UpdateRoleRequest,
} from '@sanolet/contracts';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';

const RolesListSchema = z.array(RoleDtoSchema);
const CatalogSchema = z.array(PermissionCatalogGroupDtoSchema);

export async function fetchRoles(signal?: AbortSignal): Promise<RoleDto[]> {
  const res = await apiRequest('/api/roles', {
    schema: RolesListSchema,
    signal,
  });
  return res.data;
}

export async function fetchPermissionCatalog(
  signal?: AbortSignal,
): Promise<PermissionCatalogGroupDto[]> {
  const res = await apiRequest('/api/permissions', {
    schema: CatalogSchema,
    signal,
  });
  return res.data;
}

export async function createRole(payload: CreateRoleRequest): Promise<RoleDto> {
  const res = await apiRequest('/api/roles', {
    method: 'POST',
    body: payload,
    schema: RoleDtoSchema,
  });
  return res.data;
}

export async function updateRole(roleId: string, payload: UpdateRoleRequest): Promise<RoleDto> {
  const res = await apiRequest(`/api/roles/${roleId}`, {
    method: 'PATCH',
    body: payload,
    schema: RoleDtoSchema,
  });
  return res.data;
}
