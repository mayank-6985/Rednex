import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/shared/components/ui/ErrorBoundary';
import { OrdersPlaceholderPage } from '@/features/orders/components/OrdersPlaceholderPage';
import { ApiError } from '@/shared/api/apiClient';
import { formatDate, formatDateTime, mapErrorMessage } from '@/shared/lib/utils';
import { resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

let shouldThrow = true;

function Boom() {
  if (shouldThrow) throw new Error('Crash');
  return <div>Recovered Content</div>;
}

describe('ErrorBoundary, OrdersPlaceholderPage, and formatting utils', () => {
  beforeEach(() => {
    resetMockState();
    shouldThrow = true;
  });

  it('catches render errors and recovers on retry', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const user = userEvent.setup();

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i);
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.getByText('Recovered Content')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('renders OrdersPlaceholderPage with stage filter metadata', async () => {
    renderWithProviders(<OrdersPlaceholderPage />, { route: '/orders?stage=pm_supply' });
    expect(await screen.findByRole('heading', { name: /pm supply orders/i })).toBeInTheDocument();
  });

  it('formats dates and maps errors cleanly', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('invalid')).toBe('—');
    expect(formatDate('2026-12-01')).toBe('01 Dec 2026');
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('invalid')).toBe('—');
    expect(formatDateTime('2026-12-01T10:30:00.000Z')).toContain('2026');
    expect(
      mapErrorMessage(
        new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Bad input' }),
      ),
    ).toBe('Bad input');
    expect(mapErrorMessage(new Error('Oops'))).toBe('Oops');
    expect(mapErrorMessage('unknown', 'Fallback')).toBe('Fallback');
  });
});
