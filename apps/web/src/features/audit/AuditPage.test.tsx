import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { AuditPage } from '@/features/audit/components/AuditPage';
import { resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

describe('AuditPage', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('renders append-only audit log entries for admins, filters by resource, and passes axe a11y', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<AuditPage />);

    await waitFor(() => {
      expect(screen.getByText('Deactivated Meera Verma')).toBeInTheDocument();
    });
    expect(screen.getByText('Status Change')).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();

    await user.selectOptions(screen.getByLabelText(/filter audit logs by resource/i), 'stage');
    await waitFor(() => {
      expect(screen.getByText(/no audit entries found/i)).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/filter audit logs by resource/i), 'product');
    expect(screen.getByLabelText(/filter audit logs by resource/i)).toHaveValue('product');
    await user.selectOptions(screen.getByLabelText(/filter audit logs by resource/i), 'order');
    expect(screen.getByLabelText(/filter audit logs by resource/i)).toHaveValue('order');
  });

  it('blocks users without audit:read permission', async () => {
    resetMockState('65d000000000000000000002'); // QA
    renderWithProviders(<AuditPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/access restricted/i);
    });
  });
});
