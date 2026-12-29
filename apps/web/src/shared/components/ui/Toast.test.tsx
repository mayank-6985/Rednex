import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { ToastProvider, useToast } from './Toast';

function ToastHarness() {
  const { toast } = useToast();
  return (
    <div>
      <button type="button" onClick={() => toast.success('Saved completion days to 10 days.')}>
        Trigger Success
      </button>
      <button type="button" onClick={() => toast.error('Validation failed for stage days.')}>
        Trigger Error
      </button>
      <button type="button" onClick={() => toast.info('Temporary password copied.')}>
        Trigger Info
      </button>
      <button type="button" onClick={() => toast.warning('Stage lock active.')}>
        Trigger Warning
      </button>
    </div>
  );
}

describe('ToastProvider and useToast', () => {
  it('renders accessible success/info (role=status) and error/warning (role=alert) popups and dismisses manually or on timeout', () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <ToastHarness />
        </ToastProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Trigger Success' }));
      const statusToast = screen.getByRole('status');
      expect(statusToast).toHaveTextContent('Saved completion days to 10 days.');

      // Switching to error replaces cleanly with role="alert"
      fireEvent.click(screen.getByRole('button', { name: 'Trigger Error' }));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      const alertToast = screen.getByRole('alert');
      expect(alertToast).toHaveTextContent('Validation failed for stage days.');

      // Manual dismiss button closes immediately
      fireEvent.click(screen.getByRole('button', { name: /dismiss notification/i }));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      // Auto-dismiss after timeout
      fireEvent.click(screen.getByRole('button', { name: 'Trigger Info' }));
      expect(screen.getByRole('status')).toHaveTextContent('Temporary password copied.');
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.queryByRole('status')).not.toBeInTheDocument();

      // Warning renders as alert
      fireEvent.click(screen.getByRole('button', { name: 'Trigger Warning' }));
      expect(screen.getByRole('alert')).toHaveTextContent('Stage lock active.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('passes axe accessibility checks when a toast is visible', async () => {
    const { container } = render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trigger Success' }));
    expect(screen.getByRole('status')).toBeInTheDocument();
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
