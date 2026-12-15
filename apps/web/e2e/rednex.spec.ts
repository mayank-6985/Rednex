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

    // Ignore intentional 401/403 network console logs from negative auth tests; fail on runtime errors
    const unexpectedErrors = consoleErrors.filter(
      (msg) => !msg.includes('status of 401') && !msg.includes('status of 403'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
