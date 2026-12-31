import {
  type AuthSessionDto,
  type CreateUserRequest,
  type SortOrder,
  type UpdateUserRequest,
  type UserListQuery,
  type UserSortBy,
  type UserStatus,
  UserSortBySchema,
  UserStatusSchema,
  SortOrderSchema,
} from '@sanolet/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { authQueryKeys } from '@/features/auth/hooks/useAuth';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import {
  createUser,
  fetchUsers,
  resetUserPassword,
  updateUser,
  updateUserStatus,
  type UserListResult,
} from '../services/users.service';

export const usersQueryKeys = {
  all: ['users'] as const,
  list: (query: UserListQuery) => [...usersQueryKeys.all, 'list', query] as const,
};

export function useUsersFilterParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebouncedValue(searchInput, 250);

  const pageRaw = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  const limitRaw = Number.parseInt(searchParams.get('limit') ?? '10', 10);
  const limit = Number.isFinite(limitRaw) && limitRaw >= 1 && limitRaw <= 100 ? limitRaw : 10;

  const roleId = searchParams.get('roleId') || undefined;
  const parsedStatus = UserStatusSchema.safeParse(searchParams.get('status'));
  const status: UserStatus | undefined = parsedStatus.success ? parsedStatus.data : undefined;

  const parsedSortBy = UserSortBySchema.safeParse(searchParams.get('sortBy'));
  const sortBy: UserSortBy = parsedSortBy.success ? parsedSortBy.data : 'createdAt';

  const parsedSortOrder = SortOrderSchema.safeParse(searchParams.get('sortOrder'));
  const sortOrder: SortOrder = parsedSortOrder.success ? parsedSortOrder.data : 'desc';

  const updateParams = useCallback(
    (patch: Record<string, string | number | undefined>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === '') next.delete(k);
            else next.set(k, String(v));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Sync debounced search string into URL and reset page to 1 when search changes.
  useEffect(() => {
    const trimmed = debouncedSearch.trim() || undefined;
    const current = searchParams.get('search') || undefined;
    if (current === trimmed) return;
    updateParams({ search: trimmed, page: 1 });
  }, [debouncedSearch, searchParams, updateParams]);

  const query = useMemo<UserListQuery>(
    () => ({
      page,
      limit,
      search: searchParams.get('search') || undefined,
      roleId,
      status,
      sortBy,
      sortOrder,
    }),
    [page, limit, searchParams, roleId, status, sortBy, sortOrder],
  );

  return {
    query,
    searchInput,
    setSearchInput,
    setPage: (p: number) => updateParams({ page: p }),
    setRoleId: (id: string) => updateParams({ roleId: id || undefined, page: 1 }),
    setStatus: (s: string) => updateParams({ status: s || undefined, page: 1 }),
    toggleSort: (col: UserSortBy) =>
      updateParams({
        sortBy: col,
        sortOrder: sortBy === col && sortOrder === 'asc' ? 'desc' : 'asc',
        page: 1,
      }),
    resetFilters: () => {
      setSearchInput('');
      updateParams({ search: undefined, roleId: undefined, status: undefined, page: 1 });
    },
  };
}

export function useUsers(query: UserListQuery, enabled = true) {
  return useQuery({
    queryKey: usersQueryKeys.list(query),
    queryFn: ({ signal }) => fetchUsers(query, signal),
    enabled,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateUserRequest) => createUser(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: usersQueryKeys.all });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: UpdateUserRequest }) =>
      updateUser(userId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData<AuthSessionDto>(authQueryKeys.me(), (prev) => {
        if (!prev || prev.user.id !== updated.id) return prev;
        return {
          ...prev,
          user: {
            ...prev.user,
            name: updated.name,
            email: updated.email,
            roleId: updated.roleId,
            roleKey: updated.roleKey,
            roleName: updated.roleName,
            plantScope: updated.plantScope,
            status: updated.status,
          },
        };
      });
      void queryClient.invalidateQueries({ queryKey: usersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });
}

export function useToggleUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: UserStatus }) =>
      updateUserStatus(userId, { status }),
    onMutate: async ({ userId, status }) => {
      await queryClient.cancelQueries({ queryKey: usersQueryKeys.all });
      const snapshots = queryClient.getQueriesData<UserListResult>({
        queryKey: usersQueryKeys.all,
      });
      queryClient.setQueriesData<UserListResult>({ queryKey: usersQueryKeys.all }, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((u) => (u.id === userId ? { ...u, status } : u)),
        };
      });
      return { snapshots };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: usersQueryKeys.all });
    },
  });
}

export function useResetUserPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => resetUserPassword(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: usersQueryKeys.all });
    },
  });
}
