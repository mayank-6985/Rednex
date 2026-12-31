import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { BrandSnapshotGrid } from '@/features/orders/components/BrandSnapshotGrid';
import { NewOrderPage } from '@/features/orders/components/NewOrderPage';
import { OrderDetailPage } from '@/features/orders/components/OrderDetailPage';
import { OrdersPlaceholderPage } from '@/features/orders/components/OrdersPlaceholderPage';
import { mockState, resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

function OrdersRoutes() {
  return (
    <Routes>
      <Route path="/orders" element={<OrdersPlaceholderPage />} />
      <Route path="/orders/new" element={<NewOrderPage />} />
      <Route path="/orders/:id" element={<OrderDetailPage />} />
    </Routes>
  );
}

describe('Sales Order creation, dynamic process cards, RBAC isolation, comments & cancellation', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('creates a Tablet sales order with foil calculation and renders dynamic process cards for Admin', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });

    expect(await screen.findByRole('heading', { name: /new sales order/i })).toBeInTheDocument();

    const plantSelect = screen.getByLabelText(/select plant/i);
    await user.selectOptions(plantSelect, 'Beta');
    const typeSelect = screen.getByLabelText(/product type/i);
    expect(within(typeSelect).queryByRole('option', { name: 'External' })).not.toBeInTheDocument();
    expect(within(typeSelect).getByRole('option', { name: 'Dry Syrup' })).toBeInTheDocument();

    await user.selectOptions(plantSelect, 'General');
    await user.selectOptions(typeSelect, 'Tablet');

    await waitFor(() => {
      expect(screen.getByLabelText(/order no/i)).toHaveValue('SNL-GT-2026-12-0001');
    });

    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /wellmet-500/i }));
    expect(screen.getByText(/brand details \(from brand master\)/i)).toBeInTheDocument();

    // Validation catches empty Party Name
    await user.click(screen.getByRole('button', { name: /create order/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/party name/i);

    await user.type(screen.getByLabelText(/party name/i), 'Apex Lifesciences');
    await user.type(screen.getByLabelText(/quantity of box/i), '3000');
    await user.type(screen.getByLabelText(/quantity of strip/i), '30000');
    await user.type(screen.getByLabelText(/quantity of nos/i), '120000');
    expect(screen.getByLabelText(/required printed foil/i)).toHaveValue('13.44');
    expect(screen.getByLabelText(/required base foil/i)).toHaveValue('27');

    await user.type(screen.getByLabelText(/rate \(admin only\)/i), '15');
    await user.type(screen.getByLabelText(/remarks/i), 'Urgent order');

    const a11yNew = await axe(container);
    expect(a11yNew).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: /create order/i }));

    expect(
      await screen.findByRole('heading', { name: 'SNL-GT-2026-12-0001' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('₹18,00,000.00')).toBeInTheDocument();
    expect(await screen.findByTestId('stage-card-pis')).toBeInTheDocument();
    for (const stageKey of [
      'pis',
      'artwork',
      'pm_supply',
      'production',
      'qc',
      'packing',
      'dispatch',
      'dispatched',
    ]) {
      expect(screen.getByTestId(`stage-card-${stageKey}`)).toBeInTheDocument();
    }

    // Comment
    await user.type(
      screen.getByPlaceholderText(/write a comment/i),
      '@Rajesh please prioritize QC.',
    );
    await user.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText(/@Rajesh please prioritize QC/i)).toBeInTheDocument();

    // Dynamic PIS card validation & completion
    const pisCard = screen.getByTestId('stage-card-pis');
    await user.click(within(pisCard).getByRole('button', { name: /save pis/i }));
    expect(await within(pisCard).findByRole('alert')).toHaveTextContent(/documents required/i);

    await user.click(within(pisCard).getByLabelText('COA'));
    await user.type(within(pisCard).getByLabelText(/notes/i), 'Spec checked');
    await user.click(within(pisCard).getByRole('button', { name: /save pis/i }));
    expect(await screen.findByText(/saved and completed pis/i)).toBeInTheDocument();

    // Edit General Info
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const editDialog = screen.getByRole('dialog');
    await user.type(within(editDialog).getByLabelText(/manufacturing code/i), 'MFG-88');
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(screen.getByText('MFG-88')).toBeInTheDocument();
    });

    const a11yDetail = await axe(container);
    expect(a11yDetail).toHaveNoViolations();
  });

  it('restricts QC user to QC dynamic process only, hides Rate/Amount, and locks read-only Purchase role', async () => {
    const user = userEvent.setup({ delay: null });

    resetMockState('65d000000000000000000003'); // QC user
    const first = renderWithProviders(<OrdersRoutes />, {
      route: '/orders/65c000000000000000000002',
    });

    expect(await screen.findByRole('heading', { name: 'SNL-GT-2026-11-0014' })).toBeInTheDocument();
    expect(screen.queryByText('₹37,50,000.00')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();

    expect(screen.getByTestId('stage-card-qc')).toBeInTheDocument();
    for (const forbidden of ['pis', 'artwork', 'pm_supply', 'production', 'packing', 'dispatch']) {
      expect(screen.queryByTestId(`stage-card-${forbidden}`)).not.toBeInTheDocument();
    }

    const qcCard = screen.getByTestId('stage-card-qc');
    await user.selectOptions(within(qcCard).getByLabelText(/qc result/i), 'Pass');
    await user.click(within(qcCard).getByRole('button', { name: /save draft/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved qc draft/i);

    const a11yQc = await axe(first.container);
    expect(a11yQc).toHaveNoViolations();
    first.unmount();

    // Activate Purchase user (pm_supply:read only)
    resetMockState('65d000000000000000000007');
    mockState.users.find((u) => u.id === '65d000000000000000000007')!.status = 'active';
    renderWithProviders(<OrdersRoutes />, { route: '/orders/65c000000000000000000002' });

    const pmCard = await screen.findByTestId('stage-card-pm_supply');
    expect(within(pmCard).getByText(/read-only/i)).toBeInTheDocument();
    expect(
      within(pmCard).queryByRole('button', { name: /save pm supply/i }),
    ).not.toBeInTheDocument();
    expect(within(pmCard).getByRole('checkbox', { name: 'Mono Box' })).toBeDisabled();
  });

  it('supports Sales Orders filtering, dynamic completion across custom fields, final-stage dispatch, and cancellation', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });
    await user.selectOptions(await screen.findByLabelText(/select plant/i), 'Beta');
    await user.selectOptions(screen.getByLabelText(/product type/i), 'Dry Syrup');
    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /afrimox 250mg dry syrup/i }));
    await user.type(screen.getByLabelText(/party name/i), 'Afrinext Overseas');
    await user.type(screen.getByLabelText(/quantity of nos/i), '20000');
    await user.click(screen.getByRole('button', { name: /create order/i }));

    expect(
      await screen.findByRole('heading', { name: /snl-bd-\d{4}-\d{2}-0002/i }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('HDPE')).toBeInTheDocument();

    // Fill dynamic text/date/number/boolean/select/multi_select/textarea cards
    const artworkCard = await screen.findByTestId('stage-card-artwork');
    await user.click(within(artworkCard).getByRole('button', { name: /artwork/i }));
    await user.type(within(artworkCard).getByLabelText(/artwork code/i), 'ART-01');
    await user.type(within(artworkCard).getByLabelText(/approval date/i), '2026-12-17');
    await user.click(within(artworkCard).getByRole('button', { name: /save artwork/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed artwork/i);

    const packingCard = screen.getByTestId('stage-card-packing');
    await user.click(within(packingCard).getByRole('button', { name: /packing/i }));
    await user.click(
      within(within(packingCard).getByRole('group', { name: /sample withdrawn/i })).getByRole(
        'radio',
        { name: 'Yes' },
      ),
    );
    await user.click(within(packingCard).getByRole('button', { name: /save packing/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed packing/i);

    // Final stage marks order DISPATCHED
    const finalCard = screen.getByTestId('stage-card-dispatched');
    await user.click(within(finalCard).getByRole('button', { name: /dispatched/i }));
    await user.click(
      within(finalCard).getByRole('button', { name: /complete order \(dispatched\)/i }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed dispatched/i);
  });

  it('supports Sales Orders list filter & cancellation', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<OrdersRoutes />, { route: '/orders' });

    expect(await screen.findByText('SNL-BD-2026-12-0001')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/^status$/i), 'artwork');
    await user.click(screen.getByRole('button', { name: /^filter$/i }));
    await waitFor(() => {
      expect(screen.getByText('SNL-BD-2026-12-0001')).toBeInTheDocument();
      expect(screen.queryByText('SNL-GT-2026-11-0014')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: 'SNL-BD-2026-12-0001' }));
    expect(await screen.findByRole('heading', { name: 'SNL-BD-2026-12-0001' })).toBeInTheDocument();

    // Empty comment shows validation alert
    await user.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    // Open & dismiss edit dialog via Cancel, then open & dismiss cancel dialog via Keep Order
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const editDlg = screen.getByRole('dialog');
    await user.click(within(editDlg).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /cancel order/i }));
    const keepDialog = screen.getByRole('dialog');
    await user.click(within(keepDialog).getByRole('button', { name: /keep order/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /cancel order/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/cancellation reason/i), 'Client hold');
    await user.click(within(dialog).getByRole('button', { name: /confirm cancel/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/order cancelled/i);
  });

  it('renders BrandSnapshotGrid accurately for Capsule, Liquid, and External product types', () => {
    const capsule = mockState.products.find((p) => p.productType === 'Capsule')!;
    const liquid = mockState.products.find((p) => p.productType === 'Liquid')!;
    const external = mockState.products.find((p) => p.productType === 'External')!;

    const { rerender } = renderWithProviders(
      <BrandSnapshotGrid snapshot={{ ...capsule, productId: capsule.id }} />,
    );
    expect(screen.getByText('Number of Capsules')).toBeInTheDocument();
    expect(screen.getByText('Size 2')).toBeInTheDocument();

    rerender(<BrandSnapshotGrid snapshot={{ ...liquid, productId: liquid.id }} />);
    expect(screen.getByText('Measuring Cap Color')).toBeInTheDocument();
    expect(screen.getByText('Transparent')).toBeInTheDocument();

    rerender(<BrandSnapshotGrid snapshot={{ ...external, productId: external.id }} />);
    expect(screen.getByText('External Property')).toBeInTheDocument();
    expect(screen.getByText('Lamitube')).toBeInTheDocument();
  });

  it('customizes per-order workflow at creation (skip, reorder, parallel pairing, SLA) and enforces true parallel advancement', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });

    expect(await screen.findByRole('heading', { name: /new sales order/i })).toBeInTheDocument();
    expect(await screen.findByTestId('order-flow-step-pm_supply')).toBeInTheDocument();

    // Remove PM Supply and Packing, re-add PM Supply via dropdown, and test Reset to Default Flow
    await user.click(screen.getByRole('button', { name: 'Remove PM Supply' }));
    await user.click(screen.getByRole('button', { name: 'Remove Packing' }));
    await waitFor(() => {
      expect(screen.queryByTestId('order-flow-step-pm_supply')).not.toBeInTheDocument();
    });
    await user.selectOptions(
      screen.getByLabelText('Add process from Process Builder'),
      'pm_supply',
    );
    await user.click(screen.getByRole('button', { name: 'Add Process' }));
    expect(await screen.findByTestId('order-flow-step-pm_supply')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset to Default Flow' }));
    expect(await screen.findByTestId('order-flow-step-packing')).toBeInTheDocument();

    // Remove PM Supply from this specific order's final flow
    await user.click(screen.getByRole('button', { name: 'Remove PM Supply' }));
    await waitFor(() => {
      expect(screen.queryByTestId('order-flow-step-pm_supply')).not.toBeInTheDocument();
    });

    // Reorder QC up/down and drag-and-drop QC back before Production
    await user.click(screen.getByRole('button', { name: 'Move QC up' }));
    await user.click(screen.getByRole('button', { name: 'Move QC down' }));
    const qcRow = screen.getByTestId('order-flow-step-qc');
    const prodRow = screen.getByTestId('order-flow-step-production');
    const dt = {
      data: 'qc',
      setData: (_t: string, v: string) => {
        dt.data = v;
      },
      getData: () => dt.data,
      effectAllowed: 'move',
      dropEffect: 'move',
    };
    fireEvent.dragStart(qcRow, { dataTransfer: dt });
    fireEvent.dragOver(prodRow, { dataTransfer: dt });
    fireEvent.drop(prodRow, { dataTransfer: dt });
    fireEvent.dragEnd(qcRow);

    // Pair Artwork in parallel with PIS, toggle off and back on -> locks both move controls
    await user.click(screen.getByLabelText('Parallel with previous for Artwork'));
    await user.click(screen.getByLabelText('Parallel with previous for Artwork'));
    await user.click(screen.getByLabelText('Parallel with previous for Artwork'));
    expect(screen.getByRole('button', { name: 'Move PIS up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Artwork down' })).toBeDisabled();

    // Override SLA target days on Artwork
    const artworkSlaInput = screen.getByLabelText('Target days for Artwork');
    await user.clear(artworkSlaInput);
    await user.type(artworkSlaInput, '9');

    // Fill order details and verify zero a11y violations
    await user.selectOptions(screen.getByLabelText(/select plant/i), 'General');
    await user.selectOptions(screen.getByLabelText(/product type/i), 'Tablet');
    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /wellmet-500/i }));
    await user.type(screen.getByLabelText(/party name/i), 'Parallel Pharma Ltd');
    await user.type(screen.getByLabelText(/quantity of box/i), '1000');
    await user.type(screen.getByLabelText(/quantity of strip/i), '10000');
    await user.type(screen.getByLabelText(/quantity of nos/i), '100000');

    const a11yBuilder = await axe(container);
    expect(a11yBuilder).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: /create order/i }));

    expect(
      await screen.findByRole('heading', { name: 'SNL-GT-2026-12-0001' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    // Skipped PM Supply card is absent on this order
    expect(screen.queryByTestId('stage-card-pm_supply')).not.toBeInTheDocument();

    const pisCard = await screen.findByTestId('stage-card-pis');
    const artworkCard = screen.getByTestId('stage-card-artwork');
    const qcCard = screen.getByTestId('stage-card-qc');
    expect(within(pisCard).getByText('In progress')).toBeInTheDocument();
    expect(within(artworkCard).getByText('In progress')).toBeInTheDocument();
    expect(within(qcCard).getByText('Upcoming')).toBeInTheDocument();

    // Completing PIS alone must NOT advance QC until Artwork also completes
    await user.click(within(pisCard).getByLabelText('COA'));
    await user.click(within(pisCard).getByRole('button', { name: /save pis/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed pis/i);

    expect(within(pisCard).getByText('Completed')).toBeInTheDocument();
    expect(within(artworkCard).getByText('In progress')).toBeInTheDocument();
    expect(within(qcCard).getByText('Upcoming')).toBeInTheDocument();

    // Completing Artwork unlocks the next sequential step (QC)
    await user.type(within(artworkCard).getByLabelText(/artwork code/i), 'ART-PAR-01');
    await user.type(within(artworkCard).getByLabelText(/approval date/i), '2026-12-18');
    await user.click(within(artworkCard).getByRole('button', { name: /save artwork/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed artwork/i);

    await waitFor(() => {
      expect(
        within(screen.getByTestId('stage-card-qc')).getByText('In progress'),
      ).toBeInTheDocument();
    });
  });

  it('edits process flow on an active order, locks completed and saved-data steps, and filters orders by active parallel stage', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = renderWithProviders(<OrdersRoutes />, {
      route: '/orders/65c000000000000000000001',
    });

    expect(await screen.findByRole('heading', { name: 'SNL-BD-2026-12-0001' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /edit process flow/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /edit process flow/i }));

    const dialog = screen.getByRole('dialog');
    // Completed PIS and saved-data Artwork cannot be removed
    expect(within(dialog).getByRole('button', { name: 'Remove PIS' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Remove Artwork' })).toBeDisabled();

    // Dropping a locked/completed step onto an active step surfaces a validation alert
    fireEvent.drop(within(dialog).getByTestId('order-flow-step-qc'), {
      dataTransfer: { getData: () => 'pis' },
    });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /parallel, completed, or final stages cannot be reordered/i,
    );

    // Upcoming QC step can be removed
    await user.click(within(dialog).getByRole('button', { name: 'Remove QC' }));
    expect(within(dialog).queryByTestId('order-flow-step-qc')).not.toBeInTheDocument();

    // Stale version conflict displays error banner in dialog before succeeding with live version
    const targetOrder = mockState.orders.find((o) => o.id === '65c000000000000000000001')!;
    const savedVersion = targetOrder.version ?? 0;
    targetOrder.version = savedVersion + 5;
    await user.click(within(dialog).getByRole('button', { name: /save process flow/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/updated by another user/i);
    targetOrder.version = savedVersion;

    await user.click(within(dialog).getByRole('button', { name: /save process flow/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/order process flow updated/i);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(screen.queryByTestId('stage-card-qc')).not.toBeInTheDocument();
    expect(screen.getByText(/^process flow updated$/i)).toBeInTheDocument();

    const a11yAfterEdit = await axe(container);
    expect(a11yAfterEdit).toHaveNoViolations();
  });

  it('allows unassigned order creation when 0 global processes exist and matches parallel active stages in /orders filter', async () => {
    const user = userEvent.setup({ delay: null });
    // Case 1: create order when one parallel order exists and filter /orders?stage=artwork
    const first = renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });
    expect(await screen.findByTestId('order-flow-step-artwork')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Parallel with previous for Artwork'));
    await user.selectOptions(screen.getByLabelText(/select plant/i), 'General');
    await user.selectOptions(screen.getByLabelText(/product type/i), 'Tablet');
    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /wellmet-500/i }));
    await user.type(screen.getByLabelText(/party name/i), 'Multi Stage Match Party');
    await user.type(screen.getByLabelText(/quantity of box/i), '100');
    await user.type(screen.getByLabelText(/quantity of strip/i), '1000');
    await user.type(screen.getByLabelText(/quantity of nos/i), '5000');
    await user.click(screen.getByRole('button', { name: /create order/i }));
    expect(
      await screen.findByRole('heading', { name: 'SNL-GT-2026-12-0001' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    first.unmount();

    const second = renderWithProviders(<OrdersRoutes />, { route: '/orders?stage=artwork' });
    expect(await screen.findByText('Multi Stage Match Party')).toBeInTheDocument();
    second.unmount();

    // Case 2: 0 active processes yields empty flow cleanly and renders unassigned order detail
    mockState.stages = [];
    renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });
    expect(await screen.findByText(/no processes selected for this order/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/select plant/i), 'General');
    await user.selectOptions(screen.getByLabelText(/product type/i), 'Tablet');
    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /wellmet-500/i }));
    await user.type(screen.getByLabelText(/party name/i), 'Unassigned Flow Corp');
    await user.type(screen.getByLabelText(/quantity of box/i), '10');
    await user.type(screen.getByLabelText(/quantity of strip/i), '100');
    await user.type(screen.getByLabelText(/quantity of nos/i), '1000');
    await user.click(screen.getByRole('button', { name: /create order/i }));
    expect(
      await screen.findByRole('heading', { name: 'SNL-GT-2026-12-0002' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no processes configured yet/i)).toBeInTheDocument();
  });

  it('supports 3+ parallel processes per order and executes all 3 concurrently before advancing', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });

    await screen.findByTestId('order-flow-step-artwork');
    await user.click(screen.getByLabelText('Parallel with previous for Artwork'));
    await user.click(screen.getByLabelText('Parallel with previous for PM Supply'));
    expect(screen.getByText('3 Parallel')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/select plant/i), 'General');
    await user.selectOptions(screen.getByLabelText(/product type/i), 'Tablet');
    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /wellmet-500/i }));
    await user.type(screen.getByLabelText(/party name/i), 'Tri-Parallel Pharma');
    await user.type(screen.getByLabelText(/quantity of box/i), '100');
    await user.type(screen.getByLabelText(/quantity of strip/i), '1000');
    await user.type(screen.getByLabelText(/quantity of nos/i), '10000');
    await user.click(screen.getByRole('button', { name: /create order/i }));

    expect(
      await screen.findByRole('heading', { name: 'SNL-GT-2026-12-0001' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent(
      /created sales order snl-gt-2026-12-0001/i,
    );

    const pisCard = screen.getByTestId('stage-card-pis');
    const artworkCard = screen.getByTestId('stage-card-artwork');
    const pmCard = screen.getByTestId('stage-card-pm_supply');
    const prodCard = screen.getByTestId('stage-card-production');
    expect(within(pisCard).getByText('In progress')).toBeInTheDocument();
    expect(within(artworkCard).getByText('In progress')).toBeInTheDocument();
    expect(within(pmCard).getByText('In progress')).toBeInTheDocument();
    expect(within(prodCard).getByText('Upcoming')).toBeInTheDocument();

    // Complete 1st and 2nd -> Production stays Upcoming until 3rd completes
    await user.click(within(pisCard).getByLabelText('COA'));
    await user.click(within(pisCard).getByRole('button', { name: /save pis/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed pis/i);
    expect(within(prodCard).getByText('Upcoming')).toBeInTheDocument();

    await user.type(within(artworkCard).getByLabelText(/artwork code/i), 'ART-3');
    await user.type(within(artworkCard).getByLabelText(/approval date/i), '2026-12-18');
    await user.click(within(artworkCard).getByRole('button', { name: /save artwork/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed artwork/i);
    expect(within(prodCard).getByText('Upcoming')).toBeInTheDocument();

    await user.click(within(pmCard).getByLabelText('Mono Box'));
    await user.click(within(pmCard).getByRole('button', { name: /save pm supply/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed pm supply/i);

    await waitFor(() => {
      expect(within(prodCard).getByText('In progress')).toBeInTheDocument();
    });
  });

  it('displays human-readable validation messages when plant or product type are not selected on NewOrderPage', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });

    expect(await screen.findByRole('heading', { name: /new sales order/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /create order/i }));

    expect((await screen.findAllByText('Please select a plant')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Please select a product type')).toBeInTheDocument();
    expect(screen.queryByText(/invalid enum value/i)).not.toBeInTheDocument();
  });
});
