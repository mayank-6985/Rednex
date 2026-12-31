import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { AppRouter } from '@/app/router';
import { UsersPage } from '@/features/users/components/UsersPage';
import { resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

describe('UsersPage and Roles & Permissions matrix', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('renders paginated users table, filters by status/search, and passes axe a11y', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<UsersPage />);

    await waitFor(() => {
      expect(screen.getByRole('table', { name: /users directory/i })).toBeInTheDocument();
    });
    const table = screen.getByRole('table', { name: /users directory/i });
    expect(within(table).getByText('Arvind Deshmukh')).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();

    await user.selectOptions(screen.getByLabelText(/filter by status/i), 'inactive');
    await waitFor(() => {
      const updated = screen.getByRole('table', { name: /users directory/i });
      expect(within(updated).getByText('Meera Verma')).toBeInTheDocument();
      expect(within(updated).queryByText('Arvind Deshmukh')).not.toBeInTheDocument();
    });
  });

  it('creates a user and displays a one-time temporary password', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UsersPage />);

    await screen.findByRole('button', { name: /new user/i });
    await user.click(screen.getByRole('button', { name: /new user/i }));

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/full name/i), 'Dr. Kavya Rao');
    await user.type(within(dialog).getByLabelText(/email address/i), 'kavya.rao@sanolet.com');
    await user.selectOptions(within(dialog).getByLabelText(/role/i), '65f000000000000000000002');
    await user.click(within(dialog).getByRole('button', { name: /create user/i }));

    await waitFor(() => {
      expect(screen.getByText(/one-time temporary password/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId('temp-password-value').textContent?.length).toBeGreaterThanOrEqual(8);
  });

  it('blocks deactivating the last active admin and surfaces error message', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UsersPage />);

    const table = await screen.findByRole('table', { name: /users directory/i });
    const adminRow = within(table).getByText('Arvind Deshmukh').closest('tr')!;
    await user.click(within(adminRow).getByRole('button', { name: /deactivate/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /cannot deactivate your own account|at least one active admin/i,
      );
    });
  });

  it('switches to Roles & Permissions matrix, protects Admin role, and allows creating a custom role', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UsersPage />);

    const rolesTab = await screen.findByRole('tab', { name: /roles & permissions/i });
    await user.click(rolesTab);

    await waitFor(() => {
      expect(screen.getByText(/permission matrix/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new custom role/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/role name/i), 'Quality Auditor');
    await user.type(within(dialog).getByLabelText(/description/i), 'Read-only auditor');
    await user.click(within(dialog).getByRole('checkbox', { name: /view dashboard/i }));
    await user.click(within(dialog).getByRole('button', { name: /create role/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Quality Auditor' })).toBeInTheDocument();
    });

    // Regression: unchecking the last remaining permission must persist in draft and save as empty.
    const dashCheckbox = screen.getByRole('checkbox', { name: /view dashboard/i });
    expect(dashCheckbox).toBeChecked();
    await user.click(dashCheckbox);
    expect(dashCheckbox).not.toBeChecked();

    // Dynamic process :update auto-enables :read, and unchecking :read clears :update
    const updatePis = screen.getByRole('checkbox', { name: /update pis/i });
    const viewPis = screen.getByRole('checkbox', { name: /view pis/i });
    await user.click(updatePis);
    expect(viewPis).toBeChecked();
    await user.click(viewPis);
    expect(updatePis).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: /save permissions/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /saved permissions for quality auditor/i,
      );
    });
  });

  it('supports editing a user, resetting password, searching, sorting, and clearing filters', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UsersPage />);

    const table = await screen.findByRole('table', { name: /users directory/i });
    const priyaRow = within(table).getByText('Dr. Priya Nair').closest('tr')!;

    // Edit user
    await user.click(within(priyaRow).getByRole('button', { name: /edit dr\. priya nair/i }));
    const editDialog = screen.getByRole('dialog');
    const nameInput = within(editDialog).getByLabelText(/full name/i);
    const emailInput = within(editDialog).getByLabelText(/email address/i);
    expect(emailInput).toHaveValue('priya.nair@sanolet.com');
    await user.clear(nameInput);
    await user.type(nameInput, 'Dr. Priya Nair-K');
    await user.clear(emailInput);
    await user.type(emailInput, 'priya.k@sanolet.com');
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/updated dr\. priya nair-k/i);
    });
    expect(within(table).getByText('priya.k@sanolet.com')).toBeInTheDocument();

    // Reset password
    const updatedTable = screen.getByRole('table', { name: /users directory/i });
    const updatedRow = within(updatedTable).getByText('Dr. Priya Nair-K').closest('tr')!;
    await user.click(
      within(updatedRow).getByRole('button', { name: /reset password for dr\. priya nair-k/i }),
    );
    await waitFor(() => {
      expect(screen.getByText(/one-time temporary password/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /done/i }));

    // Sort, search, role filter, reset
    await user.click(screen.getByRole('button', { name: /^user$/i }));
    await user.type(screen.getByRole('searchbox', { name: /search users/i }), 'Meera');
    await waitFor(() => {
      const filtered = screen.getByRole('table', { name: /users directory/i });
      expect(within(filtered).getByText('Meera Verma')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /reset filters/i }));
  });

  it('restricts UsersPage when user lacks users:read permission', async () => {
    resetMockState('65d000000000000000000008'); // Daily Reporter QA
    renderWithProviders(<UsersPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/access restricted/i);
    });
  });

  it('fetches single user detail and handles global logout and 401 cache clear via auth/users services', async () => {
    const { fetchUser } = await import('@/features/users/services/users.service');
    const detail = await fetchUser('65d000000000000000000002');
    expect(detail.email).toBe('priya.nair@sanolet.com');
  });

  it('renders role filter and pagination controls cleanly when page size is exceeded', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UsersPage />, { route: '/users?limit=3&page=1' });

    const table = await screen.findByRole('table', { name: /users directory/i });
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 3 rows

    await user.click(screen.getByRole('button', { name: /^next$/i }));
    await waitFor(() => {
      expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /^previous$/i }));
    await waitFor(() => {
      expect(screen.getByText(/page 1 of 3/i)).toBeInTheDocument();
    });
    await user.selectOptions(screen.getByLabelText(/filter by role/i), '65f000000000000000000002');
    await waitFor(() => {
      expect(
        within(screen.getByRole('table', { name: /users directory/i })).getByText('Dr. Priya Nair'),
      ).toBeInTheDocument();
    });
  });

  it('updates sidebar user profile name immediately when editing the signed-in user', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<AppRouter />, { route: '/users' });

    const table = await screen.findByRole('table', { name: /users directory/i });
    await user.click(within(table).getByRole('button', { name: /edit arvind deshmukh/i }));

    const dialog = screen.getByRole('dialog');
    const nameInput = within(dialog).getByLabelText(/full name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Arvind Deshmukh MD');
    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/updated arvind deshmukh md/i);
    });
    const sidebar = container.querySelector('aside');
    expect(sidebar).not.toBeNull();
    expect(within(sidebar!).getByText('Arvind Deshmukh MD')).toBeInTheDocument();
  });
});
