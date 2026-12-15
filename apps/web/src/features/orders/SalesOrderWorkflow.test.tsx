import { screen, waitFor, within } from '@testing-library/react';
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

describe('Sales Order creation, stage RBAC isolation, comments & cancellation', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('creates a Tablet sales order with foil calculation and opens the full Order Detail workflow for Admin', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });

    expect(await screen.findByRole('heading', { name: /new sales order/i })).toBeInTheDocument();

    // Beta plant scopes product types to Tablet, Capsule, Dry Syrup
    const plantSelect = screen.getByLabelText(/select plant/i);
    await user.selectOptions(plantSelect, 'Beta');
    const typeSelect = screen.getByLabelText(/product type/i);
    expect(within(typeSelect).queryByRole('option', { name: 'External' })).not.toBeInTheDocument();
    expect(within(typeSelect).getByRole('option', { name: 'Dry Syrup' })).toBeInTheDocument();

    // Switch to General -> Tablet to select WELLMET-500 with packing master foil values
    await user.selectOptions(plantSelect, 'General');
    await user.selectOptions(typeSelect, 'Tablet');

    await waitFor(() => {
      expect(screen.getByLabelText(/order no/i)).toHaveValue('RED-GT-2026-12-0001');
    });

    const brandInput = screen.getByLabelText(/brand name/i);
    await user.click(brandInput);
    const option = await screen.findByRole('option', { name: /wellmet-500/i });
    await user.click(option);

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

    // Redirects to Order Detail showing ALL 8 process cards + Rate/Amount for Admin
    expect(await screen.findByRole('heading', { name: 'RED-GT-2026-12-0001' })).toBeInTheDocument();
    expect(screen.getByText('₹18,00,000.00')).toBeInTheDocument();
    for (const stageKey of [
      'pis',
      'artwork',
      'qa',
      'pm_supply',
      'production',
      'qc',
      'packing',
      'dispatch',
    ]) {
      expect(screen.getByTestId(`stage-card-${stageKey}`)).toBeInTheDocument();
    }

    // Admin posts a comment
    await user.type(
      screen.getByPlaceholderText(/write a comment/i),
      '@Rajesh please prioritize QC once ready.',
    );
    await user.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText(/@Rajesh please prioritize QC/i)).toBeInTheDocument();

    // Admin completes PIS stage -> advances workflow stepper to Artwork
    const pisCard = screen.getByTestId('stage-card-pis');
    await user.click(within(pisCard).getByLabelText('COA'));
    await user.click(within(pisCard).getByRole('button', { name: /save pis/i }));
    expect(await screen.findByText(/saved and completed pis stage/i)).toBeInTheDocument();

    // Admin edits General Info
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

  it('restricts QC user to QC stage only, hides Rate/Amount and Cancel/New Order, and locks read-only Purchase role', async () => {
    const user = userEvent.setup({ delay: null });

    // Switch to QC user (Rajesh Mehta - General plant)
    resetMockState('65d000000000000000000003');
    const first = renderWithProviders(<OrdersRoutes />, {
      route: '/orders/65c000000000000000000002',
    });

    expect(await screen.findByRole('heading', { name: 'RDX-GT-2026-11-0014' })).toBeInTheDocument();
    // Rate & Amount strictly hidden
    expect(screen.queryByText('₹37,50,000.00')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();

    // ONLY QC card is shown; all other process cards are hidden/restricted
    expect(screen.getByTestId('stage-card-qc')).toBeInTheDocument();
    for (const forbidden of [
      'pis',
      'artwork',
      'qa',
      'pm_supply',
      'production',
      'packing',
      'dispatch',
    ]) {
      expect(screen.queryByTestId(`stage-card-${forbidden}`)).not.toBeInTheDocument();
    }

    // QC can save draft
    const qcCard = screen.getByTestId('stage-card-qc');
    await user.type(within(qcCard).getByLabelText(/initial stability date/i), '2026-12-16');
    await user.click(within(qcCard).getByRole('button', { name: /save draft/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved qc draft/i);

    const a11yQc = await axe(first.container);
    expect(a11yQc).toHaveNoViolations();
    first.unmount();

    // QC denied /orders/new
    resetMockState('65d000000000000000000003');
    const denied = renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });
    expect(await screen.findByRole('heading', { name: /access restricted/i })).toBeInTheDocument();
    denied.unmount();

    // Activate Purchase user (Meera Verma: has pm_supply:read, NO pm_supply:update)
    resetMockState('65d000000000000000000007');
    const meera = mockState.users.find((u) => u.id === '65d000000000000000000007')!;
    meera.status = 'active';
    renderWithProviders(<OrdersRoutes />, { route: '/orders/65c000000000000000000002' });

    const pmCard = await screen.findByTestId('stage-card-pm_supply');
    expect(within(pmCard).getByText(/read-only/i)).toBeInTheDocument();
    expect(
      within(pmCard).queryByRole('button', { name: /save pm supply/i }),
    ).not.toBeInTheDocument();
    expect(within(pmCard).getByRole('checkbox', { name: 'Mono Box' })).toBeDisabled();
  });

  it('supports Sales Orders status/date filter form and Admin order cancellation', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<OrdersRoutes />, { route: '/orders' });

    expect(await screen.findByRole('link', { name: /new order/i })).toBeInTheDocument();
    expect(await screen.findByText('RDX-BD-2026-12-0001')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/^status$/i), 'artwork');
    await user.click(screen.getByRole('button', { name: /^filter$/i }));
    await waitFor(() => {
      expect(screen.getByText('RDX-BD-2026-12-0001')).toBeInTheDocument();
      expect(screen.queryByText('RDX-GT-2026-11-0014')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(await screen.findByText('RDX-GT-2026-11-0014')).toBeInTheDocument();

    // Navigate via clickable Order No link and cancel order
    await user.click(screen.getByRole('link', { name: 'RDX-BD-2026-12-0001' }));
    expect(await screen.findByRole('heading', { name: 'RDX-BD-2026-12-0001' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel order/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/cancellation reason/i), 'Client hold');
    await user.click(within(dialog).getByRole('button', { name: /confirm cancel/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/order cancelled/i);
  });

  it('exercises Artwork, QA, Production batches, Packing radios, Dispatch, and Dry Syrup Brand Snapshot', async () => {
    const user = userEvent.setup({ delay: null });

    // Create a Dry Syrup order first so BrandSnapshotGrid renders bottle/cap/label specs
    renderWithProviders(<OrdersRoutes />, { route: '/orders/new' });
    await user.selectOptions(await screen.findByLabelText(/select plant/i), 'Beta');
    await user.selectOptions(screen.getByLabelText(/product type/i), 'Dry Syrup');
    await user.click(screen.getByLabelText(/brand name/i));
    await user.click(await screen.findByRole('option', { name: /afrimox 250mg dry syrup/i }));
    await user.type(screen.getByLabelText(/party name/i), 'Afrinext Overseas');
    await user.type(screen.getByLabelText(/quantity of nos/i), '20000');
    await user.click(screen.getByRole('button', { name: /create order/i }));

    expect(
      await screen.findByRole('heading', { name: /red-bd-\d{4}-\d{2}-0001/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('HDPE')).toBeInTheDocument();

    // Artwork card: expand & fill Mono Box, Insert, Label -> Save Artwork
    const artworkCard = screen.getByTestId('stage-card-artwork');
    await user.click(within(artworkCard).getByRole('button', { name: /artwork/i }));
    await user.type(within(artworkCard).getByLabelText(/artwork code \(mono box\)/i), 'ART-M1');
    await user.type(
      within(artworkCard).getByLabelText(/approval date \(mono box\)/i),
      '2026-12-15',
    );
    await user.type(within(artworkCard).getByLabelText(/artwork code \(insert\)/i), 'ART-I1');
    await user.type(within(artworkCard).getByLabelText(/approval date \(insert\)/i), '2026-12-15');
    await user.type(within(artworkCard).getByLabelText(/artwork code \(label\)/i), 'ART-L1');
    await user.type(within(artworkCard).getByLabelText(/approval date \(label\)/i), '2026-12-15');
    await user.click(within(artworkCard).getByRole('button', { name: /save artwork/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed artwork/i);

    // QA card (already open as in_progress): fill BMR/BPR -> Save Draft
    const qaCard = screen.getByTestId('stage-card-qa');
    await user.type(within(qaCard).getByLabelText(/bmr no/i), 'BMR-201');
    await user.type(within(qaCard).getByLabelText(/bmr issue date/i), '2026-12-15');
    await user.type(within(qaCard).getByLabelText(/bmr received date/i), '2026-12-16');
    await user.type(within(qaCard).getByLabelText(/bpr no/i), 'BPR-201');
    await user.type(within(qaCard).getByLabelText(/bpr issue date/i), '2026-12-15');
    await user.type(within(qaCard).getByLabelText(/bpr received date/i), '2026-12-16');
    await user.click(within(qaCard).getByRole('button', { name: /save qa/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed qa/i);

    // Production card: expand, add batch row, fill dates, remove second batch, save draft
    const prodCard = screen.getByTestId('stage-card-production');
    await user.click(within(prodCard).getByRole('button', { name: /production/i }));
    await user.type(within(prodCard).getByLabelText(/start production date/i), '2026-12-15');
    await user.type(within(prodCard).getByLabelText(/end production date/i), '2026-12-18');
    await user.type(within(prodCard).getByLabelText(/batch no/i), 'B-01');
    await user.type(within(prodCard).getByLabelText(/mfg date/i), '12/2026');
    await user.type(within(prodCard).getByLabelText(/exp date/i), '11/2029');
    await user.click(within(prodCard).getByRole('button', { name: /add batch/i }));
    await user.click(within(prodCard).getByRole('button', { name: /remove batch 2/i }));
    await user.click(within(prodCard).getByRole('button', { name: /save production/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed production/i);

    // Packing card: expand, toggle 4 Yes/No radios, save complete
    const packingCard = screen.getByTestId('stage-card-packing');
    await user.click(within(packingCard).getByRole('button', { name: /packing/i }));
    await user.type(within(packingCard).getByLabelText(/start packing date/i), '2026-12-19');
    await user.type(within(packingCard).getByLabelText(/end packing date/i), '2026-12-20');
    await user.click(
      within(within(packingCard).getByRole('group', { name: /for party/i })).getByRole('radio', {
        name: 'Yes',
      }),
    );
    await user.click(
      within(within(packingCard).getByRole('group', { name: /for retain/i })).getByRole('radio', {
        name: 'No',
      }),
    );
    await user.click(
      within(within(packingCard).getByRole('group', { name: /for stability/i })).getByRole(
        'radio',
        { name: 'Yes' },
      ),
    );
    await user.click(
      within(within(packingCard).getByRole('group', { name: /for qc/i })).getByRole('radio', {
        name: 'Yes',
      }),
    );
    await user.click(within(packingCard).getByRole('button', { name: /save packing/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed packing/i);

    // Dispatch card: expand, fill date/partial/qty, save dispatch -> DISPATCHED
    const dispatchCard = screen.getByTestId('stage-card-dispatch');
    await user.click(within(dispatchCard).getByRole('button', { name: /dispatch/i }));
    await user.type(within(dispatchCard).getByLabelText(/dispatch date/i), '2026-12-22');
    await user.click(
      within(within(dispatchCard).getByRole('group', { name: /partial dispatch/i })).getByRole(
        'radio',
        { name: 'No' },
      ),
    );
    await user.type(within(dispatchCard).getByLabelText(/dispatch qty/i), '20000');
    await user.click(within(dispatchCard).getByRole('button', { name: /save dispatch/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/saved and completed dispatch/i);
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
});
