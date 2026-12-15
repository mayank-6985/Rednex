import { validateAndApplyReorder } from '@rednex/contracts';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/shared/components/AppShell';
import { WorkflowPage } from '@/features/workflow/components/WorkflowPage';
import { resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

function renderWorkflowWithSidebar() {
  return renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/workflow" element={<WorkflowPage />} />
      </Route>
    </Routes>,
    { route: '/workflow' },
  );
}

describe('WorkflowPage dynamic sequence & parallel locking', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('renders live stepper preview, draggable rows, and passes axe a11y', async () => {
    const { container } = renderWorkflowWithSidebar();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /process workflow/i })).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-row-pis')).toHaveAttribute('draggable', 'true');
    expect(screen.getByTestId('stage-row-dispatched')).toHaveAttribute('draggable', 'false');

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('reorders stages via drag-and-drop and updates the sidebar sequence immediately', async () => {
    renderWorkflowWithSidebar();

    await waitFor(() => {
      expect(screen.getByTestId('stage-row-artwork')).toBeInTheDocument();
    });

    const dataTransfer = {
      data: {} as Record<string, string>,
      setData(type: string, val: string) {
        this.data[type] = val;
      },
      getData(type: string) {
        return this.data[type] ?? '';
      },
      effectAllowed: 'move',
      dropEffect: 'move',
    };

    const artworkRow = screen.getByTestId('stage-row-artwork');
    const pisRow = screen.getByTestId('stage-row-pis');

    fireEvent.dragStart(artworkRow, { dataTransfer });
    fireEvent.dragOver(pisRow, { dataTransfer });
    fireEvent.drop(pisRow, { dataTransfer });
    fireEvent.dragEnd(artworkRow, { dataTransfer });

    await waitFor(() => {
      const processNav = screen.getByRole('navigation', { name: /order process/i });
      const links = within(processNav).getAllByRole('link');
      expect(links[0]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1 Artwork');
      expect(links[1]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('2 PIS');
    });
  });

  it('reorders unlocked stages via accessible Move Up button and updates sidebar', async () => {
    const user = userEvent.setup();
    renderWorkflowWithSidebar();

    const moveUpArtwork = await screen.findByRole('button', { name: /move artwork up/i });
    await user.click(moveUpArtwork);

    await waitFor(() => {
      const processNav = screen.getByRole('navigation', { name: /order process/i });
      const links = within(processNav).getAllByRole('link');
      expect(links[0]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1 Artwork');
      expect(links[1]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('2 PIS');
    });
  });

  it('handles rapid consecutive Move Up clicks smoothly without locking unlocked controls', async () => {
    const user = userEvent.setup();
    const { server } = await import('@/tests/msw/server');
    const { delay, http, HttpResponse } = await import('msw');
    server.use(
      http.patch('/api/stages/reorder', async ({ request }) => {
        await delay(80);
        const body = (await request.json()) as { orderedIds: string[] };
        const { mockState: state } = await import('@/tests/msw/mockDb');
        const next = validateAndApplyReorder(state.stages, body.orderedIds);
        if (!next.ok) {
          return HttpResponse.json(
            { success: false, error: { code: 'VALIDATION_ERROR', message: next.message } },
            { status: 400 },
          );
        }
        state.stages = next.stages;
        return HttpResponse.json({ success: true, data: state.stages });
      }),
    );

    renderWorkflowWithSidebar();
    const movePmUp = await screen.findByRole('button', { name: /move pm supply up/i });
    await user.click(movePmUp);

    // Must remain interactive right after first click while API request is in-flight
    const movePmUpSecond = screen.getByRole('button', { name: /move pm supply up/i });
    expect(movePmUpSecond).not.toBeDisabled();
    await user.click(movePmUpSecond);

    // Optimistic sidebar order updates immediately before server requests finish
    await waitFor(() => {
      const processNav = screen.getByRole('navigation', { name: /order process/i });
      const links = within(processNav).getAllByRole('link');
      expect(links[0]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1 PM Supply');
      expect(links[1]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('2 PIS');
      expect(links[2]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('3 Artwork');
    });

    // Wait for queued reorder API calls to finish so in-flight MSW handlers don't leak across tests
    await waitFor(() => {
      expect(screen.queryByText(/syncing sequence/i)).not.toBeInTheDocument();
    });
  });

  it('pairs a stage with the one above when Parallel is checked, locks both from drag-and-drop, and unpairs cleanly', async () => {
    const user = userEvent.setup();
    renderWorkflowWithSidebar();

    const parallelCheckbox = await screen.findByRole('checkbox', {
      name: /mark production parallel with previous/i,
    });
    await user.click(parallelCheckbox);

    await waitFor(() => {
      expect(screen.getByTestId('stage-row-pm_supply')).toHaveAttribute('draggable', 'false');
      expect(screen.getByTestId('stage-row-production')).toHaveAttribute('draggable', 'false');
    });

    expect(screen.getByRole('button', { name: /move pm supply up/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /move production down/i })).toBeDisabled();

    // Sidebar immediately shows Step 3 Parallel grouping
    const processNav = screen.getByRole('navigation', { name: /order process/i });
    expect(within(processNav).getByText(/step 3 parallel/i)).toBeInTheDocument();

    // Uncheck parallel on PM Supply unlocks both
    const pmParallel = screen.getByRole('checkbox', {
      name: /mark pm supply parallel with previous/i,
    });
    await user.click(pmParallel);

    await waitFor(() => {
      expect(screen.getByTestId('stage-row-pm_supply')).toHaveAttribute('draggable', 'true');
      expect(screen.getByTestId('stage-row-production')).toHaveAttribute('draggable', 'true');
    });
    expect(within(processNav).queryByText(/step 3 parallel/i)).not.toBeInTheDocument();
  });

  it('rolls back parallel toggle and displays error alert when API returns 500', async () => {
    const user = userEvent.setup();
    const { server } = await import('@/tests/msw/server');
    const { http, HttpResponse } = await import('msw');
    server.use(
      http.patch('/api/stages/:id/parallel', () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'CONCURRENCY_CONFLICT',
              message: 'Pipeline was updated by another admin.',
            },
          },
          { status: 409 },
        ),
      ),
    );

    renderWorkflowWithSidebar();
    const checkbox = await screen.findByRole('checkbox', {
      name: /mark production parallel with previous/i,
    });
    await user.click(checkbox);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Pipeline was updated by another admin.');
    });
    expect(screen.getByTestId('stage-row-pm_supply')).toHaveAttribute('draggable', 'true');
    expect(screen.getByTestId('stage-row-production')).toHaveAttribute('draggable', 'true');
  });

  it('renders read-only mode for roles with workflow:read but not workflow:manage', async () => {
    // Dr. Priya Nair (QA) has workflow:read only
    resetMockState('65d000000000000000000002');
    renderWorkflowWithSidebar();

    await waitFor(() => {
      expect(screen.getByText(/view-only access/i)).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('spinbutton', { name: /completion days for pis/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('stage-row-pis')).toHaveAttribute('draggable', 'false');
    expect(
      screen.getByRole('checkbox', { name: /mark production parallel with previous/i }),
    ).toBeDisabled();
  });

  it('allows Admin to update stage completion days inline and updates SLA target', async () => {
    const user = userEvent.setup();
    renderWorkflowWithSidebar();

    const pisDaysInput = await screen.findByRole('spinbutton', {
      name: /completion days for pis/i,
    });
    expect(pisDaysInput).toHaveValue(7);

    await user.clear(pisDaysInput);
    await user.type(pisDaysInput, '10');
    await user.click(screen.getByRole('button', { name: /save days for pis/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/updated completion days for pis/i);
    });
    expect(screen.getByRole('spinbutton', { name: /completion days for pis/i })).toHaveValue(10);
  });
});
