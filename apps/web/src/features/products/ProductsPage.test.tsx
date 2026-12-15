import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Route, Routes } from 'react-router-dom';
import { NewBrandPage } from '@/features/products/components/NewBrandPage';
import { ProductMasterPage } from '@/features/products/components/ProductMasterPage';
import { AppShell } from '@/shared/components/AppShell';
import { resetMockState } from '@/tests/msw/mockDb';
import { renderWithProviders } from '@/tests/renderWithProviders';

function renderProductMasterRoutes(route = '/product-master') {
  return renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/product-master" element={<ProductMasterPage />} />
        <Route path="/product-master/new" element={<NewBrandPage />} />
        <Route path="/product-master/:id/edit" element={<NewBrandPage />} />
      </Route>
    </Routes>,
    { route },
  );
}

describe('Product Master module & New Brand form', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('renders Product Master nav (without Standard Master), filters brands, views spec sheet, and passes axe', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = renderProductMasterRoutes('/product-master');

    expect(await screen.findByRole('heading', { name: /product master/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /product master/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /standard master/i })).not.toBeInTheDocument();
    expect(await screen.findByText('AFRIMOX 250MG DRY SYRUP')).toBeInTheDocument();

    // Filter by General Plant
    const plantFilter = screen.getByLabelText(/filter by plant/i);
    await user.selectOptions(plantFilter, 'General');
    await waitFor(() => {
      expect(screen.queryByText('AFRIMOX 250MG DRY SYRUP')).not.toBeInTheDocument();
      expect(screen.getByText('WELLMET-500')).toBeInTheDocument();
    });

    // Open specification details modal
    const viewBtn = screen.getByRole('button', { name: /view specification for wellmet-500/i });
    await user.click(viewBtn);
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/metformin hydrochloride tablets bp 500mg/i),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/licence:\s*guj\/drugs\/g\/28a\/7512-a/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('enforces read-only access for product_master:read roles and denies Daily Reporter', async () => {
    // Designer has product_master:read without product_master:manage
    resetMockState('65d000000000000000000004');
    const { unmount } = renderProductMasterRoutes('/product-master');

    expect(await screen.findByText('AFRIMOX 250MG DRY SYRUP')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /new brand/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /deactivate/i })).not.toBeInTheDocument();
    unmount();

    // Daily Reporter has no product_master permissions
    resetMockState('65d000000000000000000008');
    renderProductMasterRoutes('/product-master');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/access restricted/i);
    });
    expect(screen.queryByRole('link', { name: /product master/i })).not.toBeInTheDocument();
  });

  it('scopes Product Types strictly to selected Plant and handles Tablet lookup cards cleanly', async () => {
    const user = userEvent.setup({ delay: null });
    renderProductMasterRoutes('/product-master/new');

    const plantSelect = await screen.findByLabelText(/select plant/i);
    const typeSelect = screen.getByLabelText(/product type/i);

    // Beta allows Tablet, Capsule, Dry Syrup ONLY
    await user.selectOptions(plantSelect, 'Beta');
    const betaOptions = within(typeSelect)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(betaOptions).toEqual(['Tablet', 'Capsule', 'Dry Syrup']);
    expect(betaOptions).not.toContain('Injectable');
    expect(betaOptions).not.toContain('Package insert');

    // General allows Tablet, Capsule, Liquid, External ONLY
    await user.selectOptions(plantSelect, 'General');
    const generalOptions = within(typeSelect)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(generalOptions).toEqual(['Tablet', 'Capsule', 'Liquid', 'External']);

    // Searchable Packing lookup shows detail card when selected
    const packingInput = screen.getByLabelText(/packing type & size/i);
    await user.click(packingInput);
    await user.type(packingInput, 'RENX_2A_044');
    await user.click(await screen.findByRole('option', { name: /renx_2a_044/i }));
    expect(screen.getByText(/alu-alu/i)).toBeInTheDocument();
    expect(screen.getByText('136 X 80')).toBeInTheDocument();
    expect(screen.getByText('29.4')).toBeInTheDocument();

    // Searchable Tablet Shape lookup shows detail card
    const shapeInput = screen.getByLabelText(/tablet shape & size/i);
    await user.click(shapeInput);
    await user.click(await screen.findByRole('option', { name: /shape_001/i }));
    expect(screen.getByText(/round biconvex/i)).toBeInTheDocument();

    // Manufacturer lookup + Licence no / Neutral code auto-fill reveal
    const mfgInput = screen.getByLabelText(/manufactured by/i);
    await user.click(mfgInput);
    await user.click(await screen.findByRole('option', { name: /wellona.*g\/28a\/7512-a/i }));
    await user.click(
      within(screen.getByRole('group', { name: /licence no/i })).getByRole('radio', {
        name: /yes/i,
      }),
    );
    expect(screen.getByDisplayValue('GUJ/DRUGS/G/28A/7512-A')).toHaveAttribute('readonly');
  });

  it('handles External Gel container type vs Lotion Bottle+Cap+Label branching', async () => {
    const user = userEvent.setup({ delay: null });
    renderProductMasterRoutes('/product-master/new');

    const plantSelect = await screen.findByLabelText(/select plant/i);
    const typeSelect = screen.getByLabelText(/product type/i);
    await user.selectOptions(plantSelect, 'General');
    await user.selectOptions(typeSelect, 'External');

    const propSelect = await screen.findByLabelText(/external properties/i);
    await user.selectOptions(propSelect, 'Gel');
    expect(screen.getByLabelText(/container type/i)).toBeInTheDocument();
    await user.selectOptions(propSelect, 'Lotion');
    expect(screen.queryByLabelText(/container type/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/size of bottle/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/type of cap/i)).toBeInTheDocument();
  });

  it('supports Dry Syrup conditional specs, dynamic batch rows, and brand creation', async () => {
    const user = userEvent.setup({ delay: null });
    renderProductMasterRoutes('/product-master/new');

    const plantSelect = await screen.findByLabelText(/select plant/i);
    const typeSelect = screen.getByLabelText(/product type/i);

    await user.selectOptions(plantSelect, 'Beta');
    await user.selectOptions(typeSelect, 'Dry Syrup');

    // Brand name available Yes -> shows Brand Name input
    await user.click(
      within(screen.getByRole('group', { name: /is brand name available/i })).getByRole('radio', {
        name: /yes/i,
      }),
    );
    await user.type(screen.getByLabelText(/^brand name/i), 'AMOXICLAV 228.5 SYRUP');
    await user.type(screen.getByLabelText(/generic name/i), 'Amoxicillin + Clavulanate');
    await user.type(screen.getByLabelText(/package style/i), '30ML Bottle');

    await user.type(screen.getByLabelText(/size of bottle/i), '30ML');
    await user.selectOptions(screen.getByLabelText(/type of bottle/i), 'HDPE');
    await user.type(screen.getByLabelText(/color of bottle/i), 'White Opaque');

    await user.selectOptions(screen.getByLabelText(/type of cap/i), 'Plastic');
    await user.selectOptions(screen.getByLabelText(/plain or printed/i), 'Printed');
    await user.type(screen.getByLabelText(/remark for printed/i), 'Rednex Logo');
    await user.selectOptions(screen.getByLabelText(/diameter of cap/i), '28');

    await user.type(screen.getByLabelText(/length \(mm\)/i), '95');
    await user.type(screen.getByLabelText(/height \(mm\)/i), '42');
    await user.click(
      within(screen.getByRole('group', { name: /wfi/i })).getByRole('radio', { name: /yes/i }),
    );

    const mfgInput = screen.getByLabelText(/manufactured by/i);
    await user.click(mfgInput);
    await user.click(await screen.findByRole('option', { name: /rednex.*g\/28\/1888/i }));
    await user.click(
      within(screen.getByRole('group', { name: /licence no/i })).getByRole('radio', {
        name: /no/i,
      }),
    );
    await user.click(
      within(screen.getByRole('group', { name: /neutral code/i })).getByRole('radio', {
        name: /yes/i,
      }),
    );

    await user.selectOptions(screen.getByLabelText(/market/i), 'Export');
    await user.selectOptions(screen.getByLabelText(/shelf life/i), '24');

    // Packaging options conditionals
    await user.click(
      within(screen.getByRole('group', { name: /mother box/i })).getByRole('radio', {
        name: /yes/i,
      }),
    );
    await user.type(screen.getByLabelText(/no\. of nos in one mother box/i), '48');

    await user.click(
      within(screen.getByRole('group', { name: /flavour/i })).getByRole('radio', { name: /yes/i }),
    );
    await user.type(screen.getByRole('textbox', { name: /flavour/i }), 'Banana');

    // Add 2 dynamic batches
    await user.click(
      within(screen.getByRole('group', { name: /batch no\./i })).getByRole('radio', {
        name: /yes/i,
      }),
    );
    await user.type(screen.getByLabelText(/batch no\. 1/i), 'AMX2601');
    await user.type(screen.getByLabelText(/mfg date 1/i), '06/2026');
    await user.type(screen.getByLabelText(/exp date 1/i), '05/2028');

    await user.click(screen.getByRole('button', { name: /add batch/i }));
    await user.type(screen.getByLabelText(/batch no\. 2/i), 'AMX2602');
    await user.type(screen.getByLabelText(/mfg date 2/i), '07/2026');
    await user.type(screen.getByLabelText(/exp date 2/i), '06/2028');
    await user.click(screen.getByRole('button', { name: /remove batch 2/i }));
    expect(screen.queryByLabelText(/batch no\. 2/i)).not.toBeInTheDocument();

    await user.click(
      within(screen.getByRole('group', { name: /mono box/i })).getByRole('radio', { name: /yes/i }),
    );
    await user.click(
      within(screen.getByRole('group', { name: /shrink/i })).getByRole('radio', { name: /yes/i }),
    );
    await user.type(screen.getByLabelText(/no\. of nos in one shrink/i), '6');
    await user.click(
      within(screen.getByRole('group', { name: /insert/i })).getByRole('radio', { name: /yes/i }),
    );
    await user.click(
      within(screen.getByRole('group', { name: /color/i })).getByRole('radio', { name: /yes/i }),
    );
    await user.type(screen.getByRole('textbox', { name: /color name/i }), 'Yellow Granules');

    await user.click(screen.getByRole('button', { name: /create brand/i }));

    expect(
      await screen.findByText('AMOXICLAV 228.5 SYRUP', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
  }, 60_000);

  it('supports editing, deactivating/reactivating, filters, Liquid/Capsule specs, and validation errors', async () => {
    const user = userEvent.setup({ delay: null });
    const { unmount } = renderProductMasterRoutes('/product-master');

    // Toggle Deactivate then Reactivate on AFRIMOX 250MG DRY SYRUP
    const deactivateBtn = await screen.findByRole('button', {
      name: /deactivate afrimox 250mg dry syrup/i,
    });
    await user.click(deactivateBtn);
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/inactive/i);
    });
    await user.click(screen.getByRole('button', { name: /reactivate afrimox 250mg dry syrup/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/active/i);
    });

    // Test Type / Market / Status / Search filters + empty state
    await user.selectOptions(screen.getByLabelText(/filter by product type/i), 'External');
    expect(await screen.findByText(/diclofenac diethylamine gel/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/filter by product type/i), '');
    await user.selectOptions(screen.getByLabelText(/filter by market/i), 'Domestic');
    await user.selectOptions(screen.getByLabelText(/filter by status/i), 'inactive');
    expect(await screen.findByText(/no matching brands found/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/filter by status/i), '');
    await user.selectOptions(screen.getByLabelText(/filter by market/i), '');
    const searchBrands = screen.getByLabelText(/search brands/i);
    await user.type(searchBrands, 'PANOMILL');
    expect(await screen.findByText('PANOMILL-D')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /view specification for panomill-d/i }));
    const capDialog = await screen.findByRole('dialog');
    expect(within(capDialog).getByText(/size 2/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.clear(searchBrands);
    expect(await screen.findByText('WELLMET-500')).toBeInTheDocument();

    // Edit WELLMET-500 and save updated package style
    await user.click(screen.getByRole('link', { name: /edit wellmet-500/i }));
    const pkgStyleInput = await screen.findByLabelText(/package style/i);
    expect(pkgStyleInput).toHaveValue('10 X 10 Blister');
    await user.clear(pkgStyleInput);
    await user.type(pkgStyleInput, '10 X 10 Strip');
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/10 x 10 strip/i, {}, { timeout: 5000 })).toBeInTheDocument();
    unmount();

    // Check validation error, keyboard Escape on lookup, Capsule + Liquid custom fields on New Brand
    renderProductMasterRoutes('/product-master/new');
    await user.click(await screen.findByRole('button', { name: /create brand/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    const plantSelect = screen.getByLabelText(/select plant/i);
    const typeSelect = screen.getByLabelText(/product type/i);
    await user.selectOptions(plantSelect, 'General');
    await user.selectOptions(typeSelect, 'Capsule');
    await user.type(screen.getByLabelText(/capsule size/i), 'Size 0');
    await user.type(screen.getByLabelText(/capsule color/i), 'Red / White');
    await user.type(screen.getByLabelText(/^remark$/i), 'Hard gelatin');
    // Capsule + Mono box Yes -> Number of capsules; Mother box Yes -> No. of mono box in one motherbox
    await user.click(
      within(screen.getByRole('group', { name: /mono box/i })).getByRole('radio', { name: /yes/i }),
    );
    const capQty = screen.getByLabelText(/number of capsules/i);
    await user.type(capQty, '100');
    await user.clear(capQty);
    await user.click(
      within(screen.getByRole('group', { name: /mother box/i })).getByRole('radio', {
        name: /yes/i,
      }),
    );
    expect(screen.getByLabelText(/no\. of mono box in one motherbox/i)).toBeInTheDocument();
    // Domestic shows MRP * (validates required when blank), Export hides MRP *
    await user.type(screen.getByLabelText(/generic name/i), 'Omeprazole 20mg');
    await user.type(screen.getByLabelText(/package style/i), '10x10');
    const capPackInput = screen.getByLabelText(/packing type & size/i);
    await user.click(capPackInput);
    await user.keyboard('{Enter}');
    const capMfgInput = screen.getByLabelText(/manufactured by/i);
    await user.click(capMfgInput);
    await user.keyboard('{Enter}');
    await user.selectOptions(screen.getByLabelText(/shelf life/i), '24');
    await user.selectOptions(screen.getByLabelText(/market/i), 'Domestic');
    const mrpInput = screen.getByLabelText(/^mrp \*/i);
    await user.type(mrpInput, '125');
    await user.clear(mrpInput);
    await user.click(screen.getByRole('button', { name: /create brand/i }));
    expect(
      (await screen.findAllByText(/mrp is required for domestic market/i)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/number of capsules is required/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/market/i), 'Export');
    expect(screen.queryByLabelText(/^mrp \*/i)).not.toBeInTheDocument();
    const packInput = screen.getByLabelText(/packing type & size/i);
    await user.click(packInput);
    await user.keyboard('{Enter}');
    await user.keyboard('{Escape}');

    await user.selectOptions(typeSelect, 'Liquid');
    expect(screen.getByText(/ceiling cap specification/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/diameter of measuring cap/i), 'Other');
    expect(screen.getByLabelText(/custom measuring cap diameter/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/size of bottle/i), '200ML');
    await user.selectOptions(screen.getByLabelText(/type of bottle/i), 'PET');
    await user.type(screen.getByLabelText(/color of bottle/i), 'Amber');
    await user.type(screen.getByLabelText(/length \(mm\)/i), '120');
    await user.type(screen.getByLabelText(/height \(mm\)/i), '60');
    await user.click(screen.getByRole('button', { name: /create brand/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    // Trigger Bottle + Label inline validation errors on empty Dry Syrup submit
    await user.selectOptions(plantSelect, 'Beta');
    await user.selectOptions(typeSelect, 'Dry Syrup');
    await user.clear(screen.getByLabelText(/size of bottle/i));
    await user.clear(screen.getByLabelText(/color of bottle/i));
    await user.clear(screen.getByLabelText(/length \(mm\)/i));
    await user.clear(screen.getByLabelText(/height \(mm\)/i));
    await user.click(screen.getByRole('button', { name: /create brand/i }));
    expect(
      (await screen.findAllByText(/size of bottle is required/i)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/label length \(mm\) is required/i)).toBeInTheDocument();

    // Invalid MM/YYYY batch date surfaces inline field error below batch row and footer summary
    await user.click(
      within(screen.getByRole('group', { name: /batch no\./i })).getByRole('radio', {
        name: /yes/i,
      }),
    );
    await user.type(screen.getByLabelText(/batch no\. 1/i), 'BAD01');
    await user.type(screen.getByLabelText(/mfg date 1/i), '13/2026');
    await user.type(screen.getByLabelText(/exp date 1/i), '05/2028');
    await user.click(screen.getByRole('button', { name: /create brand/i }));
    expect(await screen.findByText(/enter month and year in mm\/yyyy format/i)).toBeInTheDocument();
    expect(screen.getByTestId('submit-error-footer')).toBeInTheDocument();
  });
});
