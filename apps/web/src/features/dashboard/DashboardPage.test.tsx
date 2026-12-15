import { applyParallelToggle } from '@rednex/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { http, HttpResponse } from 'msw';
import { DashboardPage } from '@/features/dashboard/components/DashboardPage';
import { mockState, resetMockState } from '@/tests/msw/mockDb';
import { server } from '@/tests/msw/server';
import { renderWithProviders } from '@/tests/renderWithProviders';

describe('DashboardPage', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('renders KPI cards, dynamic pipeline stage cards, multi-badge orders, and passes axe a11y', async () => {
    const { container } = renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByRole('table', { name: /recent orders/i })).toBeInTheDocument();
    });

    const kpiRegion = screen.getByRole('region', { name: /order summary metrics/i });
    expect(within(kpiRegion).getByText('10')).toBeInTheDocument(); // Total
    expect(within(kpiRegion).getByText('7')).toBeInTheDocument(); // Active
    expect(within(kpiRegion).getByText('2')).toBeInTheDocument(); // Dispatched
    expect(within(kpiRegion).getByText('1')).toBeInTheDocument(); // Cancelled

    // Multi-badge row: QC + QA Pending in desktop table and mobile cards list
    const qcTable = screen.getByRole('table', { name: /recent orders/i });
    const qcRow = within(qcTable).getByText('RDX-GT-2026-11-0014').closest('tr')!;
    expect(within(qcRow).getByText('QC')).toBeInTheDocument();
    expect(within(qcRow).getByText('QA Pending')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('mobile-orders-list')).getByText('RDX-BD-2026-12-0001'),
    ).toBeInTheDocument();

    // Pipeline links route to filtered /orders?stage=<key>
    const artworkLink = screen.getByRole('link', { name: /artwork/i });
    expect(artworkLink).toHaveAttribute('href', '/orders?stage=artwork');

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('visually groups parallel stages together inside a Parallel Gate when configured', async () => {
    const toggled = applyParallelToggle(mockState.stages, '65e000000000000000000004', true);
    expect(toggled.ok).toBe(true);
    if (toggled.ok) mockState.stages = toggled.stages;

    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/parallel/i)).toBeInTheDocument();
    });
    const parallelGate = screen.getByTestId('parallel-gate-step-3');
    expect(within(parallelGate).getByText('PM Supply')).toBeInTheDocument();
    expect(within(parallelGate).getByText('Production')).toBeInTheDocument();
  });

  it('filters dashboard summary by plant and debounced search query', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByRole('table', { name: /recent orders/i })).toBeInTheDocument();
    });

    const plantSelect = screen.getByLabelText(/plant/i);
    await user.selectOptions(plantSelect, 'Beta');

    await waitFor(() => {
      const kpiRegion = screen.getByRole('region', { name: /order summary metrics/i });
      expect(within(kpiRegion).getByText('5')).toBeInTheDocument(); // 5 Beta orders
    });

    const searchInput = screen.getByRole('searchbox', { name: /search recent orders/i });
    await user.type(searchInput, 'Meridian');

    await waitFor(() => {
      const table = screen.getByRole('table', { name: /recent orders/i });
      expect(within(table).getByText('RDX-BT-2026-11-0012')).toBeInTheDocument();
      expect(within(table).queryByText('RDX-BD-2026-12-0001')).not.toBeInTheDocument();
    });
  });

  it('renders error alert with retry button when API fails', async () => {
    server.use(
      http.get('/api/dashboard/summary', () =>
        HttpResponse.json(
          { success: false, error: { code: 'INTERNAL_ERROR', message: 'Database unavailable' } },
          { status: 500 },
        ),
      ),
    );

    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Database unavailable');
    });
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('renders helpful empty state when no active stages or matching orders exist', async () => {
    server.use(
      http.get('/api/dashboard/summary', () =>
        HttpResponse.json({
          success: true,
          data: {
            kpis: { total: 0, active: 0, dispatched: 0, cancelled: 0 },
            stages: [],
            pipelineCounts: [],
            recentOrders: [],
            generatedAt: new Date().toISOString(),
          },
        }),
      ),
    );

    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/no active process stages configured/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/no matching orders/i)).toBeInTheDocument();
  });

  it('restricts access for users without dashboard:read permission', async () => {
    resetMockState('65d000000000000000000008'); // Daily Reporter QA
    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/access restricted/i);
    });
  });
});
