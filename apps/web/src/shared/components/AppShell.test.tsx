import { applyParallelToggle, validateAndApplyReorder } from '@sanolet/contracts';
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

  it('toggles desktop sidebar collapse/expand smoothly while preserving accessible navigation', async () => {
    const user = userEvent.setup();
    renderShell();

    const toggleBtn = await screen.findByRole('button', { name: /collapse sidebar/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    const aside = toggleBtn.closest('aside');
    expect(aside).toHaveClass('lg:w-64');
    expect(aside).toHaveClass('lg:transition-[width]');

    await user.click(toggleBtn);
    const expandBtn = screen.getByRole('button', { name: /expand sidebar/i });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    expect(aside).toHaveClass('lg:w-[76px]');

    // All dynamic process links remain keyboard & screen-reader accessible when collapsed
    const processNav = screen.getByRole('navigation', { name: /order process/i });
    expect(within(processNav).getAllByRole('link')).toHaveLength(8);

    await user.click(expandBtn);
    expect(screen.getByRole('button', { name: /collapse sidebar/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(aside).toHaveClass('lg:w-64');
  });

  it('shows overdue count indicators on permitted process links for Admin and stage users only', async () => {
    const { unmount } = renderShell();
    const processNav = await screen.findByRole('navigation', { name: /order process/i });
    await waitFor(() => {
      expect(within(processNav).getByLabelText(/artwork.*overdue/i)).toBeInTheDocument();
      expect(within(processNav).getByLabelText(/dispatch.*overdue/i)).toBeInTheDocument();
    });
    unmount();

    // Designer has artwork:read -> sees Artwork in sidebar (with overdue count), not Dispatch
    resetMockState('65d000000000000000000004');
    renderShell();
    const designerNav = await screen.findByRole('navigation', { name: /order process/i });
    await waitFor(() => {
      expect(within(designerNav).getByLabelText(/artwork.*overdue/i)).toBeInTheDocument();
    });
    expect(within(designerNav).queryByRole('link', { name: /dispatch/i })).not.toBeInTheDocument();
    expect(within(designerNav).queryByLabelText(/dispatch.*overdue/i)).not.toBeInTheDocument();
  });

  it('shows only dynamic process links for a pure process-scoped role without orders:read or dashboard:read', async () => {
    resetMockState('65d000000000000000000003');
    mockState.roles.push({
      id: '65f000000000000000000099',
      key: 'qc_scoped',
      name: 'QC Scoped Operator',
      description: 'Only QC update',
      isSystem: false,
      permissions: ['qc:update'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const qcUser = mockState.users.find((u) => u.id === '65d000000000000000000003')!;
    qcUser.roleId = '65f000000000000000000099';

    renderShell();
    const processNav = await screen.findByRole('navigation', { name: /order process/i });
    const links = within(processNav).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent(/qc/i);
    expect(screen.getByRole('link', { name: /sales orders/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /dashboard/i })).not.toBeInTheDocument();
  });

  it('hides restricted process stages and admin links from Daily Reporter users', async () => {
    resetMockState('65d000000000000000000008'); // Daily Reporter QA
    renderShell();

    await waitFor(() => {
      expect(screen.getByText('Anjali Rao')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /users/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /process builder/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /order process/i })).not.toBeInTheDocument();
  });
});
