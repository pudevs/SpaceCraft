import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.describe('SpaceCraft 3D — Phase 3 MVP End-to-End Flows', () => {
  test('manages multiple projects in IndexedDB: create, auto-save, reload, switch, rename, duplicate, and delete with confirmation', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('canvas', { timeout: 15_000 });

    // 1. Open Project Dashboard & create a custom New Project
    await page.getByRole('button', { name: 'Open Projects Dashboard' }).click();
    await expect(page.getByText('Studio Projects')).toBeVisible();

    await page.getByRole('button', { name: 'New Project' }).click();
    const modal = page.getByRole('dialog', { name: 'Create New Project' });
    await modal.getByPlaceholder('e.g. Master Bedroom Renovation').fill('My Home Office');
    await modal.getByRole('button', { name: /Blank Rectangular Room/i }).click();

    const widthInput = modal.locator('label', { hasText: 'Width (m)' }).locator('input');
    await widthInput.fill('4');
    await widthInput.press('Enter');
    const lengthInput = modal.locator('label', { hasText: 'Length (m)' }).locator('input');
    await lengthInput.fill('3.5');
    await lengthInput.press('Enter');

    await modal.getByRole('button', { name: 'Create & Open' }).click();
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await expect(page.getByLabel('Project name')).toHaveValue('My Home Office');
    await expect(page.getByText('14.0 m²').first()).toBeVisible();

    // 2. Add a GLB item and wait for debounced IndexedDB Auto-Save (without clicking Save!)
    await page.getByRole('button', { name: 'Add Motorized Standing Desk (GLB)' }).click();
    await expect(page.getByText('Objects: 1')).toBeVisible();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 5_000 });

    // 3. Reload browser -> verify IndexedDB persisted project, dimensions, and GLB furniture
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await expect(page.getByLabel('Project name')).toHaveValue('My Home Office');
    await expect(page.getByText('14.0 m²').first()).toBeVisible();
    await expect(page.getByText('Objects: 1')).toBeVisible();

    // 4. Open Dashboard, create a second project from Bedroom template, then switch between projects
    await page.getByRole('button', { name: 'Open Projects Dashboard' }).click();
    await page.getByRole('button', { name: /^Bedroom/i }).first().click();
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await expect(page.getByLabel('Project name')).toHaveValue('Calm Master Bedroom');
    await expect(page.getByText('16.0 m²').first()).toBeVisible();

    // Switch back to My Home Office
    await page.getByRole('button', { name: 'Open Projects Dashboard' }).click();
    await page.getByRole('button', { name: 'My Home Office', exact: true }).click();
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await expect(page.getByLabel('Project name')).toHaveValue('My Home Office');
    await expect(page.getByText('Objects: 1')).toBeVisible();

    // 5. Rename, Duplicate, and Confirmed Delete on Dashboard
    await page.getByRole('button', { name: 'Open Projects Dashboard' }).click();
    await page.getByRole('button', { name: 'Rename My Home Office' }).click();
    await page.getByLabel('New project name').fill('Creator Studio');
    await page.getByRole('button', { name: 'Save Name' }).click();
    await expect(page.getByRole('button', { name: 'Creator Studio', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Duplicate Creator Studio' }).click();
    await expect(
      page.getByRole('button', { name: 'Creator Studio (Copy)', exact: true }),
    ).toBeVisible();

    // Cancel delete first -> project must remain intact
    await page.getByRole('button', { name: 'Delete Creator Studio (Copy)' }).click();
    await page.getByRole('dialog', { name: 'Delete Project?' }).getByRole('button', { name: 'Cancel' }).click();
    await expect(
      page.getByRole('button', { name: 'Creator Studio (Copy)', exact: true }),
    ).toBeVisible();

    // Confirm delete -> project removed cleanly
    await page.getByRole('button', { name: 'Delete Creator Studio (Copy)' }).click();
    await page
      .getByRole('dialog', { name: 'Delete Project?' })
      .getByRole('button', { name: 'Delete Project' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Creator Studio (Copy)', exact: true }),
    ).toHaveCount(0);
  });

  test('loads valid binary GLB models and falls back gracefully when a GLB fails to load', async ({
    page,
  }) => {
    // Force 404 on walnut-tv-console.glb while keeping scandi-sofa-3seat.glb healthy
    await page.route('**/models/walnut-tv-console.glb', (route) =>
      route.fulfill({ status: 404, body: 'Not Found' }),
    );

    await page.goto('/');
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Empty Room' }).click();

    // Valid GLB loads & binds to Inspector with locked commercial dimensions
    await page.getByRole('button', { name: 'Add Scandi Linen 3-Seat Sofa (GLB)' }).click();
    await expect(page.getByText('Objects: 1')).toBeVisible();
    await expect(page.getByLabel('Furniture name')).toHaveValue('Scandi Linen 3-Seat Sofa (GLB)');

    // Broken GLB URL triggers clean procedural fallback without crashing
    await page.getByRole('button', { name: 'Add Mid-Century TV Cabinet (GLB)' }).click();
    await expect(page.getByText('Objects: 2')).toBeVisible();
    await expect(page.getByText('Fallback 3D')).toBeVisible({ timeout: 6_000 });
  });

  test('tracks VNĐ budget, unknown prices, owned items, Shopping List grouping, and exports valid CSV', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Empty Room' }).click();

    // Add 2 identical Minimal Task Chairs + 1 Studio Work Desk
    await page.getByRole('button', { name: 'Add Minimal Task Chair' }).click();
    await page.keyboard.press('Control+d');
    await page.getByRole('button', { name: 'Add Studio Work Desk' }).click();
    await expect(page.getByText('Objects: 3')).toBeVisible();

    // Open Budget Panel -> verify unpriced items are explicitly flagged
    await page.getByRole('button', { name: 'Budget', exact: true }).click();
    await expect(page.getByText('+3 unpriced')).toBeVisible();
    await expect(page.getByText('Known Partial Purchase Total')).toBeVisible();

    // Set Target Budget = 5,000,000 VNĐ
    await page.getByRole('button', { name: '+ Set Target Budget' }).click();
    const budgetInput = page.getByLabel('Target budget amount');
    await budgetInput.fill('5000000');
    await budgetInput.press('Enter');

    // Open Shopping List -> verify 2 chairs grouped as ×2
    await page.getByRole('button', { name: /Shopping \(2\)/i }).click();
    await expect(page.getByText('×2')).toBeVisible();

    // Enter unit prices: Chair = 1,500,000 (x2 = 3,000,000), Desk = 2,800,000 -> Total 5,800,000 (Over budget!)
    await page.getByRole('button', { name: 'Set Price' }).first().click();
    const firstPriceInput = page.locator('input[aria-label^="Set unit price for "]').first();
    await firstPriceInput.fill('1500000');
    await firstPriceInput.press('Enter');

    await page.getByRole('button', { name: 'Set Price' }).first().click();
    const secondPriceInput = page.locator('input[aria-label^="Set unit price for "]').first();
    await secondPriceInput.fill('2800000');
    await secondPriceInput.press('Enter');

    await expect(page.getByText('Complete', { exact: true })).toBeVisible();
    await expect(page.getByText(/Over budget by/i)).toBeVisible();

    // Mark Studio Work Desk as Owned -> drops planned purchase total below 5,000,000 budget!
    const deskCard = page.locator('div', { hasText: 'Studio Work Desk' }).filter({ hasText: 'To Buy' }).last();
    await deskCard.getByRole('button', { name: 'To Buy' }).click();
    await expect(page.getByText(/Remaining:/i)).toBeVisible();

    // Export Shopping List CSV and verify actual file contents
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('-shopping-list.csv');
    const filePath = await download.path();
    expect(filePath).not.toBeNull();
    if (filePath) {
      const csvText = await fs.readFile(filePath, 'utf8');
      expect(csvText.charCodeAt(0)).toBe(0xfeff); // UTF-8 BOM
      expect(csvText).toContain('Minimal Task Chair');
      expect(csvText).toContain('Studio Work Desk');
      expect(csvText).toContain('Owned');
    }
  });

  test('exports clean 2D PNG & JSON backup with asset licenses, migrates legacy v0 JSON, and restores backup', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await page.getByLabel('Project name').fill('Backup Verification Suite');

    // 1. Export clean 2D Floor Plan PNG from 3D mode & verify renderer restores back to 3D
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const exportDialog = page.getByRole('dialog', { name: /Export & Backup/i });
    await exportDialog.getByRole('button', { name: '2D Plan' }).click();

    const pngDownloadPromise = page.waitForEvent('download');
    await exportDialog.getByRole('button', { name: 'Export PNG Image' }).click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toContain('-2d.png');
    const pngPath = await pngDownload.path();
    if (pngPath) {
      const pngBytes = await fs.readFile(pngPath);
      // Verify authentic PNG binary header: 89 50 4E 47
      expect(pngBytes[0]).toBe(0x89);
      expect(pngBytes[1]).toBe(0x50);
      expect(pngBytes[2]).toBe(0x4e);
      expect(pngBytes[3]).toBe(0x47);
    }
    // Renderer restored back to 3D viewMode automatically
    await expect(page.getByText(/3D · PERSPECTIVE/i)).toBeVisible();

    // 2. Export Project JSON backup and verify license attribution metadata
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByRole('dialog', { name: /Export & Backup/i }).getByRole('button', { name: /Project JSON/i }).click();
    const jsonDownload = await jsonDownloadPromise;
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).not.toBeNull();
    const exportedJsonText = jsonPath ? await fs.readFile(jsonPath, 'utf8') : '';
    const exportedParsed = JSON.parse(exportedJsonText) as {
      schemaVersion: number;
      assetCredits?: Array<{ license: string }>;
    };
    expect(exportedParsed.schemaVersion).toBe(2);
    expect(exportedParsed.assetCredits?.length).toBeGreaterThan(0);
    expect(exportedParsed.assetCredits?.[0]?.license).toBe('CC0-1.0');

    // 3. Import legacy v0 JSON on Dashboard + re-import exported backup after deletion
    await page.getByRole('button', { name: 'Open Projects Dashboard' }).click();
    await expect(page.getByText('Studio Projects')).toBeVisible();
    const dashFileInput = page.locator('input[type="file"]');

    // Reject broken JSON on Dashboard
    await dashFileInput.setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('not-json'),
    });
    await expect(page.getByText('Import rejected')).toBeVisible();

    // Import legacy v0 payload (no schemaVersion)
    await dashFileInput.setInputFiles({
      name: 'legacy-v0.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          metadata: { name: 'Legacy V0 Studio' },
          room: { width: 4.2, length: 3.6, height: 2.7, wallColor: '#EFECE6', floorColor: '#C69F73' },
          furniture: [],
        }),
      ),
    });
    await expect(page.getByRole('button', { name: 'Legacy V0 Studio', exact: true })).toBeVisible();

    // Delete Backup Verification Suite, then restore it from exported JSON backup
    await page.getByRole('button', { name: 'Delete Backup Verification Suite' }).click();
    await page
      .getByRole('dialog', { name: 'Delete Project?' })
      .getByRole('button', { name: 'Delete Project' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Backup Verification Suite', exact: true }),
    ).toHaveCount(0);

    await dashFileInput.setInputFiles({
      name: 'restored.spacecraft.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedJsonText),
    });
    await expect(
      page.getByRole('button', { name: 'Backup Verification Suite', exact: true }),
    ).toBeVisible();
  });

  test('supports Mobile Budget Bottom Sheet (portrait & landscape) and recovers from IndexedDB quota errors via JSON backup', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('canvas', { timeout: 15_000 });

    const mobileNav = page.getByRole('navigation', { name: 'Mobile studio tools' });
    await mobileNav.getByRole('button', { name: 'Budget' }).click();
    await expect(page.getByText('Budget & Shopping List')).toBeVisible();

    // Rotate to mobile landscape -> verify bottom sheet & viewport stay usable
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('canvas')).toBeVisible();

    // Switch to desktop and simulate IndexedDB QuotaExceededError during auto-save
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = function () {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      };
    });

    await page.getByLabel('Project name').fill('Unsaved Quota Room');
    const backupPill = page.getByRole('button', { name: /Save Failed · Backup/i });
    await expect(backupPill).toBeVisible({ timeout: 5_000 });

    // In-memory state remains intact and user can immediately export JSON recovery backup
    const recoveryDownloadPromise = page.waitForEvent('download');
    await backupPill.click();
    const recoveryDownload = await recoveryDownloadPromise;
    expect(recoveryDownload.suggestedFilename()).toContain('unsaved-quota-room.spacecraft.json');
  });
});
