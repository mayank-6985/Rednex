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
      expect(screen.getByRole('heading', { name: /rednex pharma/i })).toBeInTheDocument();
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
});
