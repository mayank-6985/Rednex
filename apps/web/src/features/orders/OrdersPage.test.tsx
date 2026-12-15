import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { OrdersPlaceholderPage } from '@/features/orders/components/OrdersPlaceholderPage';
import { resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

describe('Orders stage SLA & Overdue tracking view', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('shows completion days read-only for department users and displays Overdue / Due-Soon warning badges', async () => {
    // Designer has artwork:read (non-admin) -> cannot edit completion days
    resetMockState('65d000000000000000000004');
    const { container } = renderWithProviders(<OrdersPlaceholderPage />, {
      route: '/orders?stage=artwork',
    });

    expect(await screen.findByRole('heading', { name: /artwork orders/i })).toBeInTheDocument();
    expect(await screen.findByText('RDX-BD-2026-12-0001')).toBeInTheDocument();
    expect(screen.getByText(/overdue by \d+ day/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit completion days/i })).not.toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('allows Admin to edit completion days on a stage order and recompute SLA immediately', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OrdersPlaceholderPage />, { route: '/orders?stage=artwork' });

    const editBtn = await screen.findByRole('button', {
      name: /edit completion days for rdx-bd-2026-12-0001/i,
    });
    await user.click(editBtn);

    const dialog = screen.getByRole('dialog');
    const daysInput = within(dialog).getByLabelText(/completion days/i);
    await user.clear(daysInput);
    await user.type(daysInput, '30');
    await user.click(within(dialog).getByRole('button', { name: /save completion days/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/updated completion days/i);
    });
    expect(screen.queryByText(/overdue by/i)).not.toBeInTheDocument();
  });
});
