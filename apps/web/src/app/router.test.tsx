import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { AppRouter } from './router';
import { mockState, resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

describe('AppRouter guards', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('redirects unauthenticated users to /login', async () => {
    resetMockState(null);
    renderWithProviders(<AppRouter />, { route: '/' });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sanolet/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });

  it('redirects users flagged mustChangePassword to /change-password', async () => {
    mockState.users[0]!.mustChangePassword = true;
    renderWithProviders(<AppRouter />, { route: '/' });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /change your password/i })).toBeInTheDocument();
    });
  });

  it('renders authenticated Dashboard route inside AppShell', async () => {
    renderWithProviders(<AppRouter />, { route: '/' });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^dashboard$/i })).toBeInTheDocument();
    });
  });

  it('mounts root App component cleanly', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^dashboard$/i })).toBeInTheDocument();
    });
  });

  it('routes a process-only user without dashboard:read directly to their permitted process queue', async () => {
    resetMockState('65d000000000000000000003');
    mockState.roles.push({
      id: '65f000000000000000000088',
      key: 'qc_landing',
      name: 'QC Only',
      description: 'Scoped to QC process',
      isSystem: false,
      permissions: ['qc:update'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const qcUser = mockState.users.find((u) => u.id === '65d000000000000000000003')!;
    qcUser.roleId = '65f000000000000000000088';

    renderWithProviders(<AppRouter />, { route: '/' });
    expect(await screen.findByRole('heading', { name: /qc orders/i })).toBeInTheDocument();
  });

  it('renders a helpful role scope landing view for Daily Reporter without dashboard:read', async () => {
    resetMockState('65d000000000000000000008');
    renderWithProviders(<AppRouter />, { route: '/' });
    expect(
      await screen.findByRole('heading', { name: /welcome, anjali rao/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/granted role scope/i)).toBeInTheDocument();
  });
});
