import { applyParallelToggle, validateAndApplyReorder } from '@rednex/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/shared/components/AppShell';
import { mockState, resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

function renderShell() {
  return renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<div>Dashboard Content</div>} />
      </Route>
    </Routes>,
  );
}

describe('AppShell dynamic process sidebar', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('renders process navigation links strictly in stage_definitions order and passes axe', async () => {
    const { container } = renderShell();

    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: /order process/i })).toBeInTheDocument();
    });

    const processNav = screen.getByRole('navigation', { name: /order process/i });
    const links = within(processNav).getAllByRole('link');
    expect(links.map((l) => l.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      '1 PIS',
      '2 Artwork',
      '3 PM Supply',
      '4 Production',
      '5 QC',
      '6 Packing',
      '7 Dispatch',
      '8 Dispatched',
    ]);

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('reflects reordered and parallel-paired stage sequences immediately in sidebar', async () => {
    const reordered = validateAndApplyReorder(mockState.stages, [
      '65e000000000000000000002', // Artwork first
      '65e000000000000000000001', // PIS second
      '65e000000000000000000003',
      '65e000000000000000000004',
      '65e000000000000000000005',
      '65e000000000000000000006',
      '65e000000000000000000007',
      '65e000000000000000000008',
    ]);
    expect(reordered.ok).toBe(true);
    if (reordered.ok) {
      const paired = applyParallelToggle(reordered.stages, '65e000000000000000000004', true);
      expect(paired.ok).toBe(true);
      if (paired.ok) mockState.stages = paired.stages;
    }

    renderShell();
    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: /order process/i })).toBeInTheDocument();
    });

    const processNav = screen.getByRole('navigation', { name: /order process/i });
    const links = within(processNav).getAllByRole('link');
    expect(links[0]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1 Artwork');
    expect(links[1]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('2 PIS');
    expect(links[2]?.textContent).toContain('PM Supply');
    expect(links[2]?.textContent).toContain('3');
    expect(links[3]?.textContent).toContain('Production');
    expect(links[3]?.textContent).toContain('3');
    expect(links[2]).toHaveClass('min-h-[44px]');
    expect(within(processNav).getByText(/parallel/i)).toBeInTheDocument();
  });

  it('opens mobile navigation drawer and closes with Escape', async () => {
    const user = userEvent.setup();
    renderShell();

    const menuButton = await screen.findByRole('button', { name: /open navigation menu/i });
    await user.click(menuButton);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('hides restricted process stages and admin links from Daily Reporter users', async () => {
    resetMockState('65d000000000000000000008'); // Daily Reporter QA
    renderShell();

    await waitFor(() => {
      expect(screen.getByText('Anjali Rao')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /users/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /process workflow/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /order process/i })).not.toBeInTheDocument();
  });
});
