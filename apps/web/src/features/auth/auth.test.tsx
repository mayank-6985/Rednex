import { PERMISSIONS } from '@sanolet/contracts';
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Can, RequirePermission } from '@/shared/components/PermissionGate';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { resetMockState } from '@/tests/msw/mockDb';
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
});
