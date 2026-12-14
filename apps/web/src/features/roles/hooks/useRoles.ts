import { type CreateRoleRequest, type UpdateRoleRequest } from '@rednex/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { auditQueryKeys } from '@/features/audit/hooks/useAuditLogs';
import { authQueryKeys } from '@/features/auth/hooks/useAuth';
import {
  createRole,
  fetchPermissionCatalog,
  fetchRoles,
  updateRole,
} from '../services/roles.service';

export const rolesQueryKeys = {
  all: ['roles'] as const,
  list: () => [...rolesQueryKeys.all, 'list'] as const,
  catalog: () => [...rolesQueryKeys.all, 'catalog'] as const,
};

export function useRoles(enabled = true) {
  return useQuery({
    queryKey: rolesQueryKeys.list(),
    queryFn: ({ signal }) => fetchRoles(signal),
    enabled,
    staleTime: 60 * 1000,
  });
}

export function usePermissionCatalog(enabled = true) {
  return useQuery({
    queryKey: rolesQueryKeys.catalog(),
    queryFn: ({ signal }) => fetchPermissionCatalog(signal),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRoleRequest) => createRole(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: rolesQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditQueryKeys.all });
    },
  });
}

export function useUpdateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, payload }: { roleId: string; payload: UpdateRoleRequest }) =>
      updateRole(roleId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: rolesQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
      void queryClient.invalidateQueries({ queryKey: auditQueryKeys.all });
    },
  });
}
