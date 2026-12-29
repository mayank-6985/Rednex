import { PERMISSIONS } from '@sanolet/contracts';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { Can, RequirePermission } from '@/shared/components/PermissionGate';
import { clearAuthTokens } from '@/shared/api/apiClient';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { mockState, resetMockState, toAuthUserDto } from '@/tests/msw/mockDb';
import { server } from '@/tests/msw/server';
import { renderWithProviders } from '@/tests/renderWithProviders';

function Probe() {
  const { user } = useAuth();
  const canReadDashboard = usePermission(PERMISSIONS.DASHBOARD_READ);
  const canManageUsers = usePermission(PERMISSIONS.USERS_CREATE);

  return (
    <div>
      <span data-testid="user-name">{user?.name ?? 'none'}</span>
      <span data-testid="can-dash">{String(canReadDashboard)}</span>
      <span data-testid="can-users">{String(canManageUsers)}</span>
      <Can permission={PERMISSIONS.USERS_CREATE}>
        <button type="button">Create User Action</button>
      </Can>
      <RequirePermission permission={PERMISSIONS.ROLES_MANAGE}>
        <p>Roles Secret View</p>
      </RequirePermission>
    </div>
  );
}

describe('AuthProvider, usePermission, <Can>, and <RequirePermission>', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearAuthTokens();
    resetMockState();
  });

  it('grants admin permissions from /api/auth/me', async () => {
    renderWithProviders(<Probe />);

    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('Arvind Deshmukh');
    });
    expect(screen.getByTestId('can-dash')).toHaveTextContent('true');
    expect(screen.getByTestId('can-users')).toHaveTextContent('true');
    expect(screen.getByRole('button', { name: 'Create User Action' })).toBeInTheDocument();
    expect(screen.getByText('Roles Secret View')).toBeInTheDocument();
  });

  it('hides restricted UI for daily-reporter role without dashboard or role permissions', async () => {
    // Anjali Rao is Daily Reporter (QA)
    resetMockState('65d000000000000000000008');
    renderWithProviders(<Probe />);

    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('Anjali Rao');
    });
    expect(screen.getByTestId('can-dash')).toHaveTextContent('false');
    expect(screen.getByTestId('can-users')).toHaveTextContent('false');
    expect(screen.queryByRole('button', { name: 'Create User Action' })).not.toBeInTheDocument();
    expect(screen.queryByText('Roles Secret View')).not.toBeInTheDocument();
    expect(screen.getByText(/access restricted/i)).toBeInTheDocument();
  });

  it('supports logging out cleanly via auth service', async () => {
    const { logout } = await import('@/features/auth/services/auth.service');
    const res = await logout();
    expect(res.message).toBe('Signed out.');
  });

  it('stores cross-site sessionToken on login, preserves it across fetchMe, and clears it on logout or 401 fetchMe', async () => {
    const { fetchMe, login, logout } = await import('@/features/auth/services/auth.service');
    const admin = mockState.users[0]!;
    let meAuthHeader: string | null = null;

    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({
          success: true,
          data: {
            user: toAuthUserDto(admin),
            csrfToken: 'csrf-cross-1',
            sessionToken: 'opaque-cross-token-1',
          },
        }),
      ),
      http.get('/api/auth/me', ({ request }) => {
        meAuthHeader = request.headers.get('authorization');
        if (!meAuthHeader) {
          return HttpResponse.json(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'No session.' } },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: { user: toAuthUserDto(admin), csrfToken: 'csrf-cross-refreshed' },
        });
      }),
    );

    await login({ email: admin.email, password: admin.password });
    expect(window.sessionStorage.getItem('snl.sessionToken')).toBe('opaque-cross-token-1');

    // fetchMe on reload sends Bearer token and refreshes csrfToken without erasing sessionToken
    await fetchMe();
    expect(meAuthHeader).toBe('Bearer opaque-cross-token-1');
    expect(window.sessionStorage.getItem('snl.sessionToken')).toBe('opaque-cross-token-1');
    expect(window.sessionStorage.getItem('snl.csrfToken')).toBe('csrf-cross-refreshed');

    await logout();
    expect(window.sessionStorage.getItem('snl.sessionToken')).toBeNull();
    expect(window.sessionStorage.getItem('snl.csrfToken')).toBeNull();

    // If sessionStorage has an expired token on reload and fetchMe 401s, stale tokens are wiped
    const { setSessionToken } = await import('@/shared/api/apiClient');
    setSessionToken('stale-expired-tok');
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired.' } },
          { status: 401 },
        ),
      ),
    );
    await expect(fetchMe()).rejects.toMatchObject({ status: 401 });
    expect(window.sessionStorage.getItem('snl.sessionToken')).toBeNull();
  });
});
