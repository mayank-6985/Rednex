import {
  type AuthUserDto,
  type ChangePasswordRequest,
  type LoginRequest,
  hasPermission,
} from '@rednex/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { configureApiClient } from '@/shared/api/apiClient';
import { changePassword, fetchMe, login, logout } from '../services/auth.service';

export const authQueryKeys = {
  all: ['auth'] as const,
  me: () => [...authQueryKeys.all, 'me'] as const,
};

interface AuthContextValue {
  user: AuthUserDto | null;
  permissionSet: ReadonlySet<string>;
  isLoading: boolean;
  isAuthenticated: boolean;
  can: (permission: string) => boolean;
  loginMutation: ReturnType<typeof useMutation<AuthUserDto, Error, LoginRequest>>;
  logoutMutation: ReturnType<typeof useMutation<void, Error, void>>;
  changePasswordMutation: ReturnType<
    typeof useMutation<{ message: string }, Error, ChangePasswordRequest>
  >;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const meQuery = useQuery({
    queryKey: authQueryKeys.me(),
    queryFn: ({ signal }) => fetchMe(signal),
    retry: false,
    staleTime: 60 * 1000,
    select: (session) => session.user,
  });

  // Wire global 401 handler to wipe cached sensitive data and redirect to /login.
  useEffect(() => {
    configureApiClient({
      onUnauthorized: () => {
        queryClient.clear();
        void navigate('/login', { replace: true });
      },
    });
    return () => configureApiClient({ onUnauthorized: undefined });
  }, [queryClient, navigate]);

  const loginMutation = useMutation({
    mutationFn: async (payload: LoginRequest) => {
      const session = await login(payload);
      return session.user;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(authQueryKeys.me(), { user, csrfToken: 'active' });
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await logout();
    },
    onSuccess: () => {
      queryClient.clear();
      void navigate('/login', { replace: true });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (payload: ChangePasswordRequest) => changePassword(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });

  const user = meQuery.data ?? null;

  // Build lookup Set once per permission array identity for O(1) checks in UI gates.
  const permissionSet = useMemo(
    () => new Set<string>(user?.permissions ?? []),
    [user?.permissions],
  );

  const can = useCallback(
    (permission: string) => hasPermission(permissionSet, permission),
    [permissionSet],
  );

  // Memoize provider value so unrelated parent renders don't re-render every consumer.
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      permissionSet,
      isLoading: meQuery.isLoading,
      isAuthenticated: Boolean(user),
      can,
      loginMutation,
      logoutMutation,
      changePasswordMutation,
    }),
    [
      user,
      permissionSet,
      meQuery.isLoading,
      can,
      loginMutation,
      logoutMutation,
      changePasswordMutation,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export function usePermission(permission: string): boolean {
  const { can } = useAuth();
  return can(permission);
}
