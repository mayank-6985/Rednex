import { expect, test } from '@playwright/test';

test.describe('Sanolet full-stack E2E (real Next.js API + MongoMemoryReplSet + Vite SPA)', () => {
  test('rebrands cleanly to Sanolet, removes Audit Trail, builds dynamic processes with all 7 field types, manages users/orders, and enforces RBAC', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Login as Admin & verify Sanolet logo / zero Rednex branding
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page).toHaveTitle(/Sanolet/);
    await expect(page.getByRole('img', { name: 'Sanolet' })).toBeVisible();
    expect((await page.textContent('body'))?.toLowerCase()).not.toContain('rednex');

    await page.getByLabel('Email address').fill('admin@sanolet.com');
    const loginPasswordInput = page.getByLabel('Password', { exact: true });
    await loginPasswordInput.fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Show entry' }).click();
    await expect(loginPasswordInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide entry' }).click();
    await expect(loginPasswordInput).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    // Audit Trail module is completely removed
    await expect(page.getByRole('link', { name: /audit trail/i })).toHaveCount(0);
    // Fresh database starts with 0 static processes
    await expect(page.getByText(/no active processes configured yet/i)).toBeVisible();

    // Verify no horizontal overflow at 360px, 768px, and 1280px
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `Unexpected horizontal overflow at ${width}px`).toBe(false);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // 2. Process Builder: Create custom processes visually with ALL 7 field types
    await page.getByRole('link', { name: 'Process Builder', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Process Builder' })).toBeVisible();
    await expect(page.getByText(/no processes configured yet/i)).toBeVisible();

    await page.getByRole('button', { name: /create your first process/i }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel(/process name/i).fill('Intake Check');
    await dialog.getByLabel(/short description/i).fill('Initial order intake details');
    await dialog.getByLabel(/target completion days/i).fill('3');

    const fieldSpecs: Array<{
      label: string;
      type: string;
      required?: boolean;
      options?: string[];
    }> = [
      { label: 'Reviewer', type: 'text', required: true },
      { label: 'Batch KG', type: 'number', required: true },
      { label: 'Decision', type: 'select', required: true, options: ['Approve', 'Hold'] },
      { label: 'Documents', type: 'multi_select', required: true, options: ['COA', 'Artwork'] },
      { label: 'Review Date', type: 'date', required: true },
      { label: 'Urgent', type: 'boolean', required: true },
      { label: 'Notes', type: 'textarea', required: false },
    ];

    for (let i = 0; i < fieldSpecs.length; i += 1) {
      const spec = fieldSpecs[i]!;
      await dialog.getByRole('button', { name: /add field/i }).click();
      const card = dialog.getByTestId(`builder-field-${i}`);
      await card.getByLabel(/field label/i).fill(spec.label);
      await card.getByLabel(/input type/i).selectOption(spec.type);
      if (spec.required) {
        await card.getByRole('checkbox', { name: /mandatory field/i }).click();
      }
      if (spec.options) {
        for (const opt of spec.options) {
          await card.getByLabel(new RegExp(`new option for field ${i + 1}`, 'i')).fill(opt);
          await card
            .getByRole('button', { name: new RegExp(`add option to field ${i + 1}`, 'i') })
            .click();
        }
      }
    }

    await dialog.getByRole('button', { name: /^create process$/i }).click();
    await expect(page.getByTestId('stage-row-intake_check')).toBeVisible();
    await expect(page.getByTestId('stage-row-intake_check')).toContainText('7 fields');

    // Create second process (Final Stage)
    await page.getByRole('button', { name: 'Create Process', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel(/process name/i).fill('Final Dispatch');
    await dialog.getByRole('checkbox', { name: /final stage/i }).click();
    await dialog.getByRole('button', { name: /add field/i }).click();
    await dialog
      .getByTestId('builder-field-0')
      .getByLabel(/field label/i)
      .fill('LR Number');
    await dialog
      .getByTestId('builder-field-0')
      .getByRole('checkbox', { name: /mandatory field/i })
      .click();
    await dialog.getByRole('button', { name: /^create process$/i }).click();
    await expect(page.getByTestId('stage-row-final_dispatch')).toBeVisible();

    // Sidebar reflects created processes dynamically
    const processNav = page.getByRole('navigation', { name: 'Order Process' });
    await expect(processNav.getByRole('link').nth(0)).toContainText('Intake Check');
    await expect(processNav.getByRole('link').nth(1)).toContainText('Final Dispatch');

    // 3. Create an Order using Product Master brand & complete dynamic processes
    await page.getByRole('link', { name: 'New Order', exact: true }).click();
    await page.getByLabel(/Select plant/i).selectOption('General');
    await page.getByLabel(/Product type/i).selectOption('Tablet');
    await expect(page.getByLabel(/Order No/i)).toHaveValue(/SNL-GT-\d{4}-\d{2}-0001/);
    await page.getByLabel(/Party Name/i).fill('E2E Pharma Partner');
    await page.getByLabel(/Brand Name/i).click();
    await page.getByRole('option', { name: /wellmet-500/i }).click();
    await page.getByLabel(/Quantity of box/i).fill('100');
    await page.getByLabel(/Quantity of strip/i).fill('1000');
    await page.getByLabel(/Quantity of nos/i).fill('10000');
    await page.getByLabel(/Rate \(Admin only\)/i).fill('12');
    await page.getByRole('button', { name: 'Create Order' }).click();

    await expect(page).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
    const intakeCard = page.getByTestId('stage-card-intake_check');
    await expect(intakeCard).toBeVisible();
    await intakeCard.getByLabel(/reviewer/i).fill('Arvind');
    await intakeCard.getByLabel(/batch kg/i).fill('125.5');
    await intakeCard.getByLabel(/^decision/i).selectOption('Approve');
    await intakeCard.getByRole('checkbox', { name: 'COA' }).click();
    await intakeCard.getByLabel(/review date/i).fill('2026-12-17');
    await intakeCard
      .getByRole('group', { name: /urgent/i })
      .getByRole('radio', { name: 'Yes' })
      .click();
    await intakeCard.getByLabel(/notes/i).fill('All dynamic fields verified');
    await intakeCard.getByRole('button', { name: /save intake check/i }).click();
    await expect(page.getByRole('status')).toContainText(/saved and completed intake check/i);

    // Deleting Intake Check is now blocked because an order references it -> archive instead!
    await page.getByRole('link', { name: 'Process Builder', exact: true }).click();
    await page.getByRole('button', { name: 'Delete Intake Check' }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toContainText(/cannot delete/i);
    await deleteDialog.getByRole('button', { name: /archive instead/i }).click();
    await expect(page.getByTestId('archived-stage-intake_check')).toBeVisible();

    // 3b. Per-Order Dynamic Process Flow: multiple custom steps, 3-way parallel in Process Builder, Save days toast, skip step, parallel execution, active edit
    for (const procName of ['QA Review', 'Artwork Spec', 'Packing Check']) {
      await page.getByRole('button', { name: 'Create Process', exact: true }).click();
      dialog = page.getByRole('dialog');
      await dialog.getByLabel(/process name/i).fill(procName);
      if (procName === 'QA Review') {
        await dialog.getByLabel(/access for qa/i).selectOption('update');
      }
      await dialog.getByRole('button', { name: /^create process$/i }).click();
      const procKey = procName.toLowerCase().replaceAll(' ', '_');
      await expect(page.getByTestId(`stage-row-${procKey}`)).toBeVisible();
    }

    // Update completion days inline & verify popup toast notification
    const qaDaysInput = page.getByRole('spinbutton', { name: /completion days for qa review/i });
    await qaDaysInput.fill('4');
    await page.getByRole('button', { name: /save days for qa review/i }).click();
    await expect(page.getByRole('status')).toContainText(/updated completion days for qa review/i);

    // Pair 3 processes in parallel in Process Builder (QA Review + Artwork Spec + Packing Check), then uncheck all cleanly
    await page.getByRole('checkbox', { name: /mark artwork spec parallel with previous/i }).click();
    await page
      .getByRole('checkbox', { name: /mark packing check parallel with previous/i })
      .click();
    await expect(page.getByText(/3 parallel processes/i)).toBeVisible();
    await page
      .getByRole('checkbox', { name: /mark packing check parallel with previous/i })
      .click();
    await page.getByRole('checkbox', { name: /mark artwork spec parallel with previous/i }).click();
    await expect(page.getByText(/parallel processes/i)).toHaveCount(0);

    await page.getByRole('link', { name: 'New Order', exact: true }).click();
    await page.getByLabel(/Select plant/i).selectOption('General');
    await page.getByLabel(/Product type/i).selectOption('Tablet');
    await expect(page.getByLabel(/Order No/i)).toHaveValue(/SNL-GT-\d{4}-\d{2}-0002/);
    await page.getByLabel(/Party Name/i).fill('E2E Custom Flow Corp');
    await page.getByLabel(/Brand Name/i).click();
    await page.getByRole('option', { name: /wellmet-500/i }).click();
    await page.getByLabel(/Quantity of box/i).fill('100');
    await page.getByLabel(/Quantity of strip/i).fill('1000');
    await page.getByLabel(/Quantity of nos/i).fill('10000');

    // Remove Packing Check and pair Artwork Spec in parallel with QA Review
    await page.getByRole('button', { name: 'Remove Packing Check' }).click();
    await expect(page.getByTestId('order-flow-step-packing_check')).toHaveCount(0);
    await page.getByLabel('Parallel with previous for Artwork Spec').click();
    await expect(page.getByTestId('order-flow-step-qa_review')).toContainText('Parallel Step');
    await expect(page.getByTestId('order-flow-step-artwork_spec')).toContainText('Parallel Step');

    await page.getByRole('button', { name: 'Create Order' }).click();
    await expect(page).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
    await expect(page.getByTestId('stage-card-packing_check')).toHaveCount(0);

    const qaCard = page.getByTestId('stage-card-qa_review');
    const artworkSpecCard = page.getByTestId('stage-card-artwork_spec');
    const finalDispatchCard = page.getByTestId('stage-card-final_dispatch');
    await expect(qaCard).toContainText('In progress');
    await expect(artworkSpecCard).toContainText('In progress');
    await expect(finalDispatchCard).toContainText('Upcoming');

    // Complete first parallel process -> order stays in Artwork Spec without advancing
    await qaCard.getByRole('button', { name: /save qa review/i }).click();
    await expect(page.getByRole('status')).toContainText(/saved and completed qa review/i);
    await expect(qaCard).toContainText('Completed');
    await expect(artworkSpecCard).toContainText('In progress');
    await expect(finalDispatchCard).toContainText('Upcoming');

    // Complete second parallel process -> order advances to Final Dispatch
    await artworkSpecCard.getByRole('button', { name: /save artwork spec/i }).click();
    await expect(page.getByRole('status')).toContainText(/saved and completed artwork spec/i);
    await page.reload();
    await expect(page.getByTestId('stage-card-final_dispatch')).toContainText('In progress');

    // Active-order Edit Process Flow: completed steps locked, re-add Packing Check before Final Dispatch
    await page.getByRole('button', { name: 'Edit Process Flow' }).click();
    const editFlowDlg = page.getByRole('dialog');
    await expect(editFlowDlg.getByRole('button', { name: 'Remove QA Review' })).toBeDisabled();
    await expect(editFlowDlg.getByRole('button', { name: 'Remove Artwork Spec' })).toBeDisabled();
    await editFlowDlg.getByLabel('Add process from Process Builder').selectOption('packing_check');
    await editFlowDlg.getByRole('button', { name: 'Add Process' }).click();
    await editFlowDlg.getByRole('button', { name: 'Save Process Flow' }).click();
    await expect(page.getByRole('status')).toContainText(/order process flow updated/i);
    await expect(page.getByTestId('stage-card-packing_check')).toContainText('In progress');

    // Verify zero horizontal overflow at 360px on dynamic Order Detail page
    await page.setViewportSize({ width: 360, height: 800 });
    const detailOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(detailOverflow, 'Unexpected horizontal overflow on Order Detail at 360px').toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 4. User lifecycle: Create -> Forced Password Change -> Denied /users -> Admin Role Change -> Deactivate
    const usersLink = page.getByRole('link', { name: 'Users & Roles', exact: true });
    await expect(usersLink).toBeVisible();
    await usersLink.click();
    await expect(page).toHaveURL(/\/users$/);
    await page.getByRole('button', { name: 'New User' }).click();
    const userDialog = page.getByRole('dialog');
    await userDialog.getByLabel('Full name').fill('Dr. E2E Tester');
    await userDialog.getByLabel('Email address').fill('e2e.tester@sanolet.com');
    await userDialog.getByLabel('Role').selectOption({ label: 'QA' });
    await userDialog.getByRole('button', { name: 'Create User' }).click();
    const tempPassword =
      (await page.getByTestId('temp-password-value').textContent())?.trim() ?? '';
    await page.getByRole('button', { name: 'Done' }).click();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('e2e.tester@sanolet.com');
    await page.getByLabel('Password', { exact: true }).fill(tempPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/change-password$/);
    await page.getByLabel('Current password').fill(tempPassword);
    await page.getByLabel('New password').fill('fresh77');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.goto('/users');
    await expect(page.getByRole('alert')).toContainText('Access Restricted');

    // Admin updates QA role permissions and edits user email, user still logs in with fresh77, then deactivates
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('admin@sanolet.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('link', { name: 'Users & Roles', exact: true }).click();
    const usersTable = page.getByRole('table', { name: 'Users directory' });
    const testerRow = usersTable.locator('tr', { hasText: 'Dr. E2E Tester' });
    await testerRow.getByRole('button', { name: /edit dr\. e2e tester/i }).click();
    const editUserDlg = page.getByRole('dialog');
    await editUserDlg.getByLabel('Email address').fill('e2e.updated@sanolet.com');
    await editUserDlg.getByRole('button', { name: 'Save changes' }).click();
    await expect(usersTable).toContainText('e2e.updated@sanolet.com');

    await page.getByRole('tab', { name: /roles & permissions/i }).click();
    await page.getByRole('button', { name: /^qa\b/i }).click();
    await page.getByRole('button', { name: 'Save permissions' }).click();
    await expect(page.getByRole('status')).toContainText(/saved permissions for qa/i);

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('e2e.updated@sanolet.com');
    await page.getByLabel('Password', { exact: true }).fill('fresh77');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('admin@sanolet.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('link', { name: 'Users & Roles', exact: true }).click();
    await testerRow.getByRole('button', { name: 'Deactivate' }).click();
    await expect(testerRow).toContainText('Inactive');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email address').fill('e2e.updated@sanolet.com');
    await page.getByLabel('Password', { exact: true }).fill('fresh77');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText(/deactivated/i);

    // Filter out expected 401/403 negative test console errors
    const unexpectedErrors = consoleErrors.filter(
      (msg) => !msg.includes('status of 401') && !msg.includes('status of 403'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
