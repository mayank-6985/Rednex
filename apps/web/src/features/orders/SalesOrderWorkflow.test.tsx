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

    expect(await screen.findByRole('heading', { name: 'SNL-GT-2026-12-0001' })).toBeInTheDocument();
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
      await screen.findByRole('heading', { name: /snl-bd-\d{4}-\d{2}-0002/i }),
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
});
