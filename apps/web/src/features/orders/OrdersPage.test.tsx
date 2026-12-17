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
    expect(await screen.findByText('SNL-BD-2026-12-0001')).toBeInTheDocument();
    expect(screen.getByText(/overdue by \d+ day/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit completion days/i })).not.toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('allows Admin to edit completion days on a stage order and recompute SLA immediately', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OrdersPlaceholderPage />, { route: '/orders?stage=artwork' });

    const editBtn = await screen.findByRole('button', {
      name: /edit completion days for snl-bd-2026-12-0001/i,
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

  it('filters orders by SLA tabs, plant, search, and validates completion-day boundaries', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<OrdersPlaceholderPage />, { route: '/orders' });

    expect(await screen.findByText('SNL-BD-2026-12-0001')).toBeInTheDocument();

    // Filter Overdue -> Due Soon -> All tabs
    await user.click(screen.getByRole('button', { name: 'Overdue' }));
    await waitFor(() => {
      expect(screen.queryByText('SNL-GT-2026-11-0014')).not.toBeInTheDocument();
      expect(screen.getByText('SNL-BD-2026-12-0001')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Due Soon' }));
    await waitFor(() => {
      expect(screen.getByText('SNL-GT-2026-11-0014')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.selectOptions(screen.getByLabelText(/^plant$/i), 'General');
    const searchBox = screen.getByLabelText(/search orders/i);
    await user.type(searchBox, 'nonexistent-order-xyz');
    expect(await screen.findByText(/no matching orders found/i)).toBeInTheDocument();

    await user.clear(searchBox);
    expect(await screen.findByText('SNL-GT-2026-11-0014')).toBeInTheDocument();

    // Validation inside completion days dialog + Cancel button
    await user.click(
      screen.getByRole('button', { name: /edit completion days for snl-gt-2026-11-0014/i }),
    );
    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByLabelText(/completion days/i);
    await user.clear(input);
    await user.type(input, '999');
    await user.click(within(dialog).getByRole('button', { name: /save completion days/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/between 1 and 365/i);
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
