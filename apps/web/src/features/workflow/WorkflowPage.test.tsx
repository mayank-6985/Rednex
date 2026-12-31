import { validateAndApplyReorder } from '@sanolet/contracts';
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
      expect(screen.getByRole('heading', { name: /process builder/i })).toBeInTheDocument();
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
      expect(screen.queryByText(/syncing/i)).not.toBeInTheDocument();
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

  it('shows empty state when no processes exist and creates a custom process with all 7 field types', async () => {
    const user = userEvent.setup({ delay: null });
    const { mockState } = await import('@/tests/msw/mockDb');
    mockState.stages = [];
    mockState.orders = [];

    const { container } = renderWorkflowWithSidebar();
    expect(await screen.findByText(/no processes configured yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create your first process/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/process name/i), 'Granulation Check');
    await user.type(
      within(dialog).getByLabelText(/short description/i),
      'Blend and moisture check',
    );

    const fieldDefs: Array<{
      label: string;
      type: string;
      required?: boolean;
      options?: string[];
    }> = [
      { label: 'Operator Name', type: 'text', required: true },
      { label: 'Moisture Percent', type: 'number', required: true },
      { label: 'Status', type: 'select', required: true, options: ['Pass', 'Hold'] },
      { label: 'Checks Done', type: 'multi_select', required: false, options: ['Sieve', 'Blend'] },
      { label: 'Check Date', type: 'date', required: true },
      { label: 'Approved', type: 'boolean', required: true },
      { label: 'Remarks', type: 'textarea', required: false },
    ];

    for (let i = 0; i < fieldDefs.length; i += 1) {
      const def = fieldDefs[i]!;
      await user.click(within(dialog).getByRole('button', { name: /add field/i }));
      const fieldCard = within(dialog).getByTestId(`builder-field-${i}`);
      await user.type(within(fieldCard).getByLabelText(/field label/i), def.label);
      await user.selectOptions(within(fieldCard).getByLabelText(/input type/i), def.type);
      if (def.required) {
        await user.click(within(fieldCard).getByRole('checkbox', { name: /mandatory field/i }));
      }
      if (def.options) {
        for (const opt of def.options) {
          await user.type(
            within(fieldCard).getByLabelText(new RegExp(`new option for field ${i + 1}`, 'i')),
            opt,
          );
          await user.click(
            within(fieldCard).getByRole('button', {
              name: new RegExp(`add option to field ${i + 1}`, 'i'),
            }),
          );
        }
      }
    }

    // Live preview reflects all 7 custom fields immediately
    expect(within(dialog).getByText('Live Form Preview')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/operator name/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/moisture percent/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^status/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Sieve' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/check date/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: /approved/i })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/remarks/i)).toBeInTheDocument();

    const a11yResults = await axe(container);
    expect(a11yResults).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: /^create process$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('stage-row-granulation_check')).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-row-granulation_check')).toHaveTextContent('7 fields');
  });

  it('edits a process, blocks deleting a referenced process (archiving instead & restoring), and deletes an unused process', async () => {
    const user = userEvent.setup({ delay: null });
    const { mockState } = await import('@/tests/msw/mockDb');
    // Ensure a fresh unreferenced stage exists for hard delete
    mockState.stages.splice(mockState.stages.length - 1, 0, {
      id: '65e000000000000000000099',
      key: 'temp_check',
      label: 'Temp Check',
      description: '',
      sequence: 8,
      displayOrder: 8,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: false,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=temp_check',
      requiredPermission: 'temp_check:read',
      colorToken: 'sky',
      targetDays: 2,
      fields: [],
      version: 0,
    });
    mockState.stages[mockState.stages.length - 1]!.displayOrder = 9;
    mockState.stages[mockState.stages.length - 1]!.sequence = 9;

    renderWorkflowWithSidebar();
    await screen.findByTestId('stage-row-artwork');

    // Edit Artwork label
    await user.click(screen.getByRole('button', { name: /^edit artwork$/i }));
    const editDialog = screen.getByRole('dialog');
    const nameInput = within(editDialog).getByLabelText(/process name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Artwork Review');
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(screen.getByTestId('stage-row-artwork')).toHaveTextContent('Artwork Review');
    });

    // Attempt to delete Artwork Review (referenced by seeded order) -> blocked, archive offered
    await user.click(screen.getByRole('button', { name: /^delete artwork review$/i }));
    const blockedDialog = screen.getByRole('dialog');
    expect(within(blockedDialog).getByText(/cannot delete/i)).toBeInTheDocument();
    await user.click(within(blockedDialog).getByRole('button', { name: /archive instead/i }));
    await waitFor(() => {
      expect(screen.getByTestId('archived-stage-artwork')).toBeInTheDocument();
    });

    // Restore archived process
    await user.click(
      within(screen.getByTestId('archived-stage-artwork')).getByRole('button', {
        name: /restore/i,
      }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('stage-row-artwork')).toBeInTheDocument();
    });

    // Hard-delete unused process
    await user.click(screen.getByRole('button', { name: /^delete temp check$/i }));
    const deleteDialog = screen.getByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^delete temp check$/i }));
    const deleteDialogAgain = screen.getByRole('dialog');
    await user.click(
      within(deleteDialogAgain).getByRole('button', { name: /delete permanently/i }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('stage-row-temp_check')).not.toBeInTheDocument();
    });
  });

  it('exercises ProcessEditorDialog field reordering, options editing, validation errors, preview input, and inline SLA guard', async () => {
    const user = userEvent.setup({ delay: null });
    renderWorkflowWithSidebar();
    await screen.findByTestId('stage-row-pis');

    // Invalid inline completion days triggers alert without calling API
    const pisDaysInput = screen.getByRole('spinbutton', { name: /completion days for pis/i });
    await user.clear(pisDaysInput);
    await user.type(pisDaysInput, '400');
    await user.click(screen.getByRole('button', { name: /save days for pis/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/between 1 and 365/i);

    await user.click(screen.getByRole('button', { name: /create process/i }));
    const dialog = screen.getByRole('dialog');

    // Validation error for empty process name
    await user.click(within(dialog).getByRole('button', { name: /^create process$/i }));
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/process name/i), 'Coating Stage');
    await user.click(within(dialog).getByRole('button', { name: /color emerald/i }));
    await user.click(within(dialog).getByRole('checkbox', { name: /show in sidebar navigation/i }));

    // Invalid SLA target days caught locally
    const slaInput = within(dialog).getByLabelText(/target completion days/i);
    await user.clear(slaInput);
    await user.type(slaInput, '999');
    await user.click(within(dialog).getByRole('button', { name: /^create process$/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/between 1 and 365/i);
    await user.clear(slaInput);
    await user.type(slaInput, '3');

    // Add 3 fields: text, select (test Enter key, duplicate ignored, remove option), temp field (move & remove)
    await user.click(within(dialog).getByRole('button', { name: /add field/i }));
    const f1 = within(dialog).getByTestId('builder-field-0');
    await user.type(within(f1).getByLabelText(/field label/i), 'Pan Operator');
    await user.type(within(f1).getByLabelText(/placeholder/i), 'Enter name');

    await user.click(within(dialog).getByRole('button', { name: /add field/i }));
    const f2 = within(dialog).getByTestId('builder-field-1');
    await user.type(within(f2).getByLabelText(/field label/i), 'Finish Type');
    await user.selectOptions(within(f2).getByLabelText(/input type/i), 'select');

    // Submit with 0 dropdown options triggers validation error
    await user.click(within(dialog).getByRole('button', { name: /^create process$/i }));
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();

    const optInput = within(f2).getByLabelText(/new option for field 2/i);
    await user.type(optInput, 'Gloss{Enter}');
    await user.type(optInput, 'gloss{Enter}'); // duplicate ignored
    await user.type(optInput, 'Matte{Enter}');
    await user.type(optInput, 'TempOpt{Enter}');
    await user.click(within(f2).getByRole('button', { name: /remove option tempopt/i }));
    expect(within(f2).queryByText('TempOpt')).not.toBeInTheDocument();

    // Move field 2 up, then back down, then remove an extra field
    await user.click(within(f2).getByRole('button', { name: /move field 2 up/i }));
    expect(
      within(within(dialog).getByTestId('builder-field-0')).getByLabelText(/field label/i),
    ).toHaveValue('Finish Type');
    await user.click(
      within(within(dialog).getByTestId('builder-field-0')).getByRole('button', {
        name: /move field 1 down/i,
      }),
    );

    await user.click(within(dialog).getByRole('button', { name: /add field/i }));
    await user.click(
      within(within(dialog).getByTestId('builder-field-2')).getByRole('button', {
        name: /remove field 3/i,
      }),
    );
    expect(within(dialog).queryByTestId('builder-field-2')).not.toBeInTheDocument();

    // Type inside live preview to exercise preview state handler
    await user.type(within(dialog).getByLabelText(/pan operator/i), 'Suresh');
    expect(within(dialog).getByLabelText(/pan operator/i)).toHaveValue('Suresh');

    // Toggle terminal flag and cancel dialog
    await user.click(within(dialog).getByRole('checkbox', { name: /final stage/i }));
    expect(within(dialog).getByLabelText(/target completion days/i)).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('supports 3 or more processes in parallel, keeps remaining 2 paired when 3rd unchecks, and assigns dynamic role access from Process Builder', async () => {
    const user = userEvent.setup({ delay: null });
    renderWorkflowWithSidebar();

    // Pair Production with PM Supply, then QC with Production (3-way parallel!)
    await user.click(
      await screen.findByRole('checkbox', { name: /mark production parallel with previous/i }),
    );
    const qcCheckbox = await screen.findByRole('checkbox', {
      name: /mark qc parallel with previous/i,
    });
    expect(qcCheckbox).not.toBeDisabled();
    await user.click(qcCheckbox);

    await waitFor(() => {
      expect(screen.getByText(/step 3 · 3 parallel processes/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-row-pm_supply')).toHaveAttribute('draggable', 'false');
    expect(screen.getByTestId('stage-row-production')).toHaveAttribute('draggable', 'false');
    expect(screen.getByTestId('stage-row-qc')).toHaveAttribute('draggable', 'false');

    const processNav = screen.getByRole('navigation', { name: /order process/i });
    expect(within(processNav).getByText(/step 3 parallel/i)).toBeInTheDocument();
    expect(within(processNav).getByRole('link', { name: /qc/i })).toBeInTheDocument();

    // Unchecking QC keeps PM Supply & Production paired
    await user.click(screen.getByRole('checkbox', { name: /mark qc parallel with previous/i }));
    await waitFor(() => {
      expect(screen.getByText(/step 3 · 2 parallel processes/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-row-qc')).toHaveAttribute('draggable', 'true');
    expect(screen.getByTestId('stage-row-pm_supply')).toHaveAttribute('draggable', 'false');

    // Create new custom process and assign dynamic Role Access directly inside ProcessEditorDialog
    await user.click(screen.getByRole('button', { name: /^create process$/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/process name/i), 'Sterile Filtration');
    const qcRoleSelect = await within(dialog).findByLabelText(/access for qc/i);
    await user.selectOptions(qcRoleSelect, 'update');
    await user.click(within(dialog).getByRole('button', { name: /^create process$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('stage-row-sterile_filtration')).toBeInTheDocument();
    });
    expect(screen.getByRole('status')).toHaveTextContent(/created process "sterile filtration"/i);

    const { mockState } = await import('@/tests/msw/mockDb');
    const qcRole = mockState.roles.find((r) => r.key === 'qc')!;
    expect(qcRole.permissions).toContain('sterile_filtration:read');
    expect(qcRole.permissions).toContain('sterile_filtration:update');

    // Archive button opens confirmation dialog before archiving
    await user.click(screen.getByRole('button', { name: /^archive sterile filtration$/i }));
    const archiveDialog = screen.getByRole('dialog');
    expect(
      within(archiveDialog).getByRole('heading', { name: /archive .*sterile filtration.*\?/i }),
    ).toBeInTheDocument();
    await user.click(within(archiveDialog).getByRole('button', { name: /^cancel$/i }));
    expect(screen.getByTestId('stage-row-sterile_filtration')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^archive sterile filtration$/i }));
    const confirmArchiveDialog = screen.getByRole('dialog');
    await user.click(
      within(confirmArchiveDialog).getByRole('button', { name: /archive process/i }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('archived-stage-sterile_filtration')).toBeInTheDocument();
    });
  });
});
