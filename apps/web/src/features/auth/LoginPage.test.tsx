import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Route, Routes } from 'react-router-dom';
import { AppRouter } from '@/app/router';
import { LoginPage } from '@/features/auth/components/LoginPage';
import { ChangePasswordPage } from '@/features/auth/components/ChangePasswordPage';
import { mockState, resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

describe('LoginPage and ChangePasswordPage', () => {
  beforeEach(() => {
    resetMockState(null);
  });

  it('signs in valid user, redirects to dashboard, and passes axe a11y', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Dashboard Home</div>} />
      </Routes>,
      { route: '/login' },
    );

    const results = await axe(container);
    expect(results).toHaveNoViolations();

    await user.type(screen.getByLabelText(/email address/i), 'admin@sanolet.com');
    await user.type(screen.getByLabelText(/^password$/i), 'AdminPassword1!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    });
  });

  it('shows humanized error alert on invalid credentials', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      { route: '/login' },
    );

    await user.type(screen.getByLabelText(/email address/i), 'admin@sanolet.com');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invalid email or password/i);
    });
  });

  it('redirects users flagged mustChangePassword to change-password and updates password', async () => {
    const user = userEvent.setup();
    const admin = mockState.users[0]!;
    admin.mustChangePassword = true;

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route path="/" element={<div>Dashboard Home</div>} />
      </Routes>,
      { route: '/login' },
    );

    await user.type(screen.getByLabelText(/email address/i), 'admin@sanolet.com');
    await user.type(screen.getByLabelText(/^password$/i), 'AdminPassword1!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /change your password/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/current password/i), 'AdminPassword1!');
    await user.type(screen.getByLabelText(/new password/i), 'UpdatedStrong9#');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    });
  });

  it('navigates straight through AppRouter ProtectedShell after changing temporary password without bouncing back', async () => {
    const user = userEvent.setup();
    mockState.users[0]!.mustChangePassword = true;

    renderWithProviders(<AppRouter />, { route: '/login' });

    await user.type(await screen.findByLabelText(/email address/i), 'admin@sanolet.com');
    await user.type(screen.getByLabelText(/^password$/i), 'AdminPassword1!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /change your password/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/current password/i), 'AdminPassword1!');
    await user.type(screen.getByLabelText(/new password/i), 'UpdatedStrong9#');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^dashboard$/i })).toBeInTheDocument();
    });
  });

  it('toggles password visibility via custom eye button and accepts simple 7-character passwords', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/login' });

    const passwordInput = await screen.findByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: /show entry/i });
    await user.click(toggleBtn);
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /hide entry/i })).toBeInTheDocument();
    await user.click(toggleBtn);
    expect(passwordInput).toHaveAttribute('type', 'password');

    mockState.users[0]!.mustChangePassword = true;
    await user.type(screen.getByLabelText(/email address/i), 'admin@sanolet.com');
    await user.type(passwordInput, 'AdminPassword1!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /change your password/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/at least 7 characters/i)).toBeInTheDocument();

    const currentToggle = screen.getByRole('button', { name: /show current entry/i });
    const newToggle = screen.getByRole('button', { name: /show new entry/i });
    await user.click(currentToggle);
    expect(screen.getByLabelText(/current password/i)).toHaveAttribute('type', 'text');
    await user.click(newToggle);
    expect(screen.getByLabelText(/new password/i)).toHaveAttribute('type', 'text');

    await user.type(screen.getByLabelText(/current password/i), 'AdminPassword1!');
    await user.type(screen.getByLabelText(/new password/i), 'sanolet');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^dashboard$/i })).toBeInTheDocument();
    });
  });
});
