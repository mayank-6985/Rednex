import { expect, test } from '@playwright/test';

test.describe('Rednex full-stack E2E (real Next.js API + MongoMemoryReplSet + Vite SPA)', () => {
  test('logs in, checks responsive viewports, reorders + pairs parallel workflow synced with sidebar, manages user lifecycle, and enforces RBAC', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Login as Admin
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('admin@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Order summary metrics' })).toContainText('10');

    // Verify no horizontal overflow at 360px, 768px, and 1280px
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `Unexpected horizontal overflow at ${width}px`).toBe(false);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // 2. Dynamic Workflow Reorder + Parallel Checkbox Lock + Live Sidebar Sync
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await page.getByRole('link', { name: 'Process Workflow' }).click();
    await expect(page.getByRole('heading', { name: 'Process Workflow' })).toBeVisible();

    await page.getByRole('button', { name: 'Move Artwork up' }).click();
    const processNav = page.getByRole('navigation', { name: 'Order Process' });
    await expect(processNav.getByRole('link').nth(0)).toContainText('Artwork');
    await expect(processNav.getByRole('link').nth(1)).toContainText('PIS');

    await page.getByRole('checkbox', { name: 'Mark Production parallel with previous' }).click();
    await expect(page.getByTestId('stage-row-pm_supply')).toHaveAttribute('draggable', 'false');
    await expect(page.getByTestId('stage-row-production')).toHaveAttribute('draggable', 'false');
    await expect(processNav).toContainText('Step 3 Parallel');

    // Persist across hard reload & reflect on Dashboard
    await page.goto('/');
    await page.reload();
    await expect(page.getByTestId('parallel-gate-step-3')).toContainText('PM Supply');
    await expect(page.getByTestId('parallel-gate-step-3')).toContainText('Production');
    await expect(processNav.getByRole('link').nth(0)).toContainText('Artwork');

    // 3. Create user -> Forced Password Change -> Permission Denied
    await page.getByRole('link', { name: 'Users & Roles' }).click();
    await page.getByRole('button', { name: 'New User' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Full name').fill('Dr. E2E Tester');
    await dialog.getByLabel('Email address').fill('e2e.tester@rednexpharma.com');
    await dialog.getByLabel('Role').selectOption({ label: 'QA' });
    await dialog.getByRole('button', { name: 'Create User' }).click();

    const tempPassword =
      (await page.getByTestId('temp-password-value').textContent())?.trim() ?? '';
    expect(tempPassword.length).toBeGreaterThanOrEqual(10);
    await page.getByRole('button', { name: 'Done' }).click();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email address').fill('e2e.tester@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill(tempPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/change-password$/);
    await page.getByLabel('Current password').fill(tempPassword);
    await page.getByLabel('New password').fill('FreshE2ePass9#');
    await page.getByRole('button', { name: 'Update password' }).click();

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Direct navigation to restricted /users & /audit shows Access Restricted
    await page.goto('/users');
    await expect(page.getByRole('alert')).toContainText('Access Restricted');
    await page.goto('/audit');
    await expect(page.getByRole('alert')).toContainText('Access Restricted');

    // 4. Sign back in as Admin -> change role -> deactivate -> confirm blocked login -> audit check
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('admin@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.getByRole('link', { name: 'Users & Roles' }).click();
    const usersTable = page.getByRole('table', { name: 'Users directory' });
    const testerRow = usersTable.locator('tr', { hasText: 'Dr. E2E Tester' });

    await testerRow.getByRole('button', { name: 'Edit Dr. E2E Tester' }).click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel('Role').selectOption({ label: 'QC' });
    await editDialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(testerRow).toContainText('QC');

    await testerRow.getByRole('button', { name: 'Deactivate' }).click();
    await expect(testerRow).toContainText('Inactive');

    // Audit trail contains our actions
    await page.getByRole('link', { name: 'Audit Trail' }).click();
    await expect(page.getByRole('table', { name: 'Audit trail' })).toContainText(
      'Deactivated Dr. E2E Tester',
    );
    await expect(page.getByRole('table', { name: 'Audit trail' })).toContainText(
      'Updated order process sequence',
    );

    // Deactivated user cannot sign in
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('e2e.tester@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('FreshE2ePass9#');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText(/deactivated/i);

    // 5. SLA completion days, Overdue/Due-Soon visibility (Admin vs Designer) & Product Master E2E
    await page.getByLabel('Email address').fill('admin@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Order summary metrics' })).toContainText(
      /delayed \/ overdue/i,
    );

    // Navigate to Product Master (ensure no Standard Master link) & create new Brand persisted in MongoDB
    await expect(page.getByRole('link', { name: 'Product Master' })).toBeVisible();
    await expect(page.getByRole('link', { name: /standard master/i })).toHaveCount(0);
    await page.getByRole('link', { name: 'Product Master' }).click();
    await expect(page.getByRole('heading', { name: 'Product Master' })).toBeVisible();
    await page.getByRole('link', { name: 'New Brand' }).click();

    // Check 360px mobile overflow on New Brand form
    await page.setViewportSize({ width: 360, height: 800 });
    const newBrandOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(newBrandOverflow, 'Unexpected horizontal overflow on New Brand at 360px').toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByLabel('Select plant *').selectOption('Beta');
    await page.getByLabel('Product type *').selectOption('Dry Syrup');
    await page
      .getByRole('group', { name: /is brand name available/i })
      .getByRole('radio', { name: 'Yes' })
      .click();
    await page.getByLabel(/^Brand name/i).fill('E2E-MOX 250 DRY SYRUP');
    await page.getByLabel(/Generic name/i).fill('Amoxicillin Trihydrate 250mg');
    await page.getByLabel(/Package style/i).fill('60ML Bottle');
    await page.getByLabel(/Size of bottle/i).fill('60ML');
    await page.getByLabel(/Type of bottle/i).selectOption('PET');
    await page.getByLabel(/Color of bottle/i).fill('Amber');
    await page.getByLabel(/Type of cap/i).selectOption('Plastic');
    await page.getByLabel(/Plain or printed/i).selectOption('Printed');
    await page.getByLabel(/Remark for printed/i).fill('Rednex Branded');
    await page.getByLabel(/Diameter of cap/i).selectOption('28');
    await page.getByLabel(/Length \(MM\)/i).fill('98');
    await page.getByLabel(/Height \(MM\)/i).fill('44');
    await page.getByRole('group', { name: /wfi/i }).getByRole('radio', { name: 'Yes' }).click();

    const mfgLookup = page.getByLabel(/Manufactured by/i);
    await mfgLookup.click();
    await page.getByRole('option', { name: /REDNEX \(GUJ\/DRUGS\/G\/28\/1888\)/i }).click();
    await page
      .getByRole('group', { name: /licence no/i })
      .getByRole('radio', { name: 'Yes' })
      .click();
    await page.getByLabel(/Market/i).selectOption('Export');
    await page.getByLabel(/Shelf life/i).selectOption('24');
    await page
      .getByRole('group', { name: /batch no\./i })
      .getByRole('radio', { name: 'Yes' })
      .click();
    await page.getByLabel(/Batch no\. 1/i).fill('E2EB01');
    await page.getByLabel(/Mfg date 1/i).fill('06/2026');
    await page.getByLabel(/Exp date 1/i).fill('05/2028');
    await page.getByRole('button', { name: 'Create Brand' }).click();

    await expect(page).toHaveURL(/\/product-master$/);
    await page.reload();
    await expect(page.getByText('E2E-MOX 250 DRY SYRUP')).toBeVisible();

    // 6. Sales Orders: Create Order (/orders/new) -> Detail (/orders/:id) -> Comment -> QC Stage Isolation
    await page.getByRole('link', { name: 'New Order' }).click();
    await expect(page.getByRole('heading', { name: 'New Sales Order' })).toBeVisible();
    await page.getByLabel(/Select plant/i).selectOption('Beta');
    await page.getByLabel(/Product type/i).selectOption('Dry Syrup');
    await expect(page.getByLabel(/Order No/i)).toHaveValue(/RED-BD-\d{4}-\d{2}-0001/);
    await page.getByLabel(/Party Name/i).fill('E2E Global Pharma');
    await page.getByLabel(/Brand Name/i).click();
    await page.getByRole('option', { name: /E2E-MOX 250 DRY SYRUP/i }).click();
    await page.getByLabel(/Quantity of nos/i).fill('20000');
    await page.getByLabel(/Rate \(Admin only\)/i).fill('17');
    await page.getByRole('button', { name: 'Create Order' }).click();

    await expect(page).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
    await expect(page.getByText('₹3,40,000.00')).toBeVisible();
    await expect(page.getByTestId('stage-card-pis')).toBeVisible();
    await expect(page.getByTestId('stage-card-qc')).toBeVisible();
    await expect(page.getByTestId('stage-card-dispatch')).toBeVisible();

    await page.getByPlaceholder(/Write a comment/i).fill('E2E order created cleanly.');
    await page.getByRole('button', { name: /^Send$/i }).click();
    await expect(page.getByText('E2E order created cleanly.')).toBeVisible();

    // Check 360px mobile overflow on Order Detail
    await page.setViewportSize({ width: 360, height: 800 });
    const detailOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(detailOverflow, 'Unexpected horizontal overflow on Order Detail at 360px').toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Sales Orders list displays newly created order & filters cleanly
    await page
      .getByRole('navigation', { name: 'Overview' })
      .getByRole('link', { name: 'Sales Orders' })
      .click();
    await expect(page.getByRole('heading', { name: 'Sales Orders' })).toBeVisible();
    await expect(page.getByText('E2E Global Pharma')).toBeVisible();

    // Sign in as QC (General plant) -> sees ONLY QC process card & zero Rate/Amount
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('rajesh.mehta@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('QcPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'New Order' })).toHaveCount(0);

    await page
      .getByRole('navigation', { name: 'Overview' })
      .getByRole('link', { name: 'Sales Orders' })
      .click();
    await page.getByRole('link', { name: 'RDX-GT-2026-11-0014' }).click();
    await expect(page.getByRole('heading', { name: 'RDX-GT-2026-11-0014' })).toBeVisible();
    await expect(page.getByTestId('stage-card-qc')).toBeVisible();
    await expect(page.getByTestId('stage-card-artwork')).toHaveCount(0);
    await expect(page.getByTestId('stage-card-dispatch')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Cancel Order/i })).toHaveCount(0);
    await expect(page.getByText('₹')).toHaveCount(0);

    const qcCard = page.getByTestId('stage-card-qc');
    await qcCard.getByLabel(/Receive Date/i).fill('2026-12-15');
    await qcCard.getByRole('button', { name: /Save Draft/i }).click();
    await expect(page.getByRole('status')).toContainText(/saved qc draft/i);

    // Update default stage completion days for PIS & sign in as Designer to verify scoped SLA alerts
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('admin@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.getByRole('link', { name: 'Process Workflow' }).click();
    const pisInput = page.getByRole('spinbutton', { name: /completion days for pis/i });
    await pisInput.fill('9');
    await page.getByRole('button', { name: /save days for pis/i }).click();
    await expect(page.getByRole('status')).toContainText(/updated completion days for pis/i);

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('neha.kulkarni@rednexpharma.com');
    await page.getByLabel('Password', { exact: true }).fill('DesignPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    const attentionRegion = page.getByRole('region', {
      name: /process deadlines needing attention/i,
    });
    await expect(attentionRegion).toContainText('Artwork');
    await expect(attentionRegion).not.toContainText('Dispatch');

    await page.goto('/orders?stage=artwork');
    await expect(page.getByRole('heading', { name: 'Artwork Orders' })).toBeVisible();
    await expect(page.getByRole('button', { name: /edit completion days/i })).toHaveCount(0);

    // Check 360px mobile overflow on Stage Orders view
    await page.setViewportSize({ width: 360, height: 800 });
    const ordersOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(ordersOverflow, 'Unexpected horizontal overflow on Orders at 360px').toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Ignore intentional 401/403 network console logs from negative auth tests; fail on runtime errors
    const unexpectedErrors = consoleErrors.filter(
      (msg) => !msg.includes('status of 401') && !msg.includes('status of 403'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
