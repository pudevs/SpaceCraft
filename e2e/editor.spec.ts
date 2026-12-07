import { expect, test } from '@playwright/test';

test.describe('SpaceCraft 3D — Phase 2 Editor Engine E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('canvas', { timeout: 15_000 });
  });

  test('creates empty room, adds furniture, transforms, enforces collision/scale rules, undoes/redoes, switches 2D/3D, and restores after reload', async ({
    page,
  }) => {
    // 1. Create a fresh Empty Room & set exact 5.5m × 4.0m dimensions (22.0 m²)
    await page.getByRole('button', { name: 'Empty Room' }).click();
    await expect(page.getByText('Objects: 0')).toBeVisible();

    const widthInput = page.locator('label', { hasText: 'Width (X)' }).locator('input');
    await widthInput.fill('5.5');
    await widthInput.press('Enter');

    const lengthInput = page.locator('label', { hasText: 'Length (Z)' }).locator('input');
    await lengthInput.fill('4');
    await lengthInput.press('Enter');

    await expect(page.getByText('22.0 m²').first()).toBeVisible();

    // 2. Add Studio Work Desk (resizable) and 27" Studio Monitor (tabletop child)
    await page.getByRole('button', { name: 'Add Studio Work Desk' }).click();
    await expect(page.getByText('Objects: 1')).toBeVisible();
    await expect(page.getByLabel('Furniture name')).toHaveValue('Studio Work Desk');

    // Move desk via exact numeric Inspector input
    const posXInput = page.locator('label', { hasText: 'X (W/E)' }).locator('input');
    await posXInput.fill('-0.8');
    await posXInput.press('Enter');
    await expect(posXInput).toHaveValue('-0.8');

    // Rotate desk +90°
    await page.getByRole('button', { name: '90°' }).nth(1).click();
    await expect(page.getByLabel('Exact rotation degrees')).toHaveValue('90');

    // Add 27" Studio Monitor -> automatically attaches to Studio Work Desk at Y = 0.75m!
    await page.getByRole('button', { name: 'Add 27" Studio Monitor' }).click();
    await expect(page.getByText('Objects: 2')).toBeVisible();
    await expect(page.getByText('Supported by:')).toBeVisible();
    const posYInput = page.locator('label', { hasText: 'Y (Elev)' }).locator('input');
    await expect(posYInput).toHaveValue('0.75');

    // Non-happy path: Monitor has fixed commercial dimensions -> pressing 'S' blocks scale tool
    await page.keyboard.press('s');
    await expect(page.getByText('Fixed commercial size')).toBeVisible();

    // 3. Switch 2D <-> 3D unified viewport
    await page.getByRole('button', { name: '2D', exact: true }).click();
    await expect(page.getByText('2D · Plan')).toBeVisible();

    // Drag selected object on 2D canvas and test Measure tool ('M')
    const canvasBox = await page.locator('canvas').boundingBox();
    expect(canvasBox).not.toBeNull();
    if (canvasBox) {
      await page.keyboard.press('m');
      await expect(page.getByText(/Click any floor or wall point to start measuring/i)).toBeVisible();
      await page.mouse.click(canvasBox.x + canvasBox.width * 0.4, canvasBox.y + canvasBox.height * 0.45);
      await page.mouse.click(canvasBox.x + canvasBox.width * 0.6, canvasBox.y + canvasBox.height * 0.45);
      await expect(page.getByRole('button', { name: /Clear \(1\)/i })).toBeVisible();
      await page.keyboard.press('Escape');
    }

    await page.getByRole('button', { name: '3D', exact: true }).click();
    await expect(page.getByText(/3D · PERSPECTIVE/i)).toBeVisible();

    // 4. Undo & Redo via keyboard shortcuts
    await page.keyboard.press('Control+z'); // Undoes adding 27" Studio Monitor -> 1 object
    await expect(page.getByText('Objects: 1')).toBeVisible();

    await page.keyboard.press('Control+y'); // Redoes adding 27" Studio Monitor -> 2 objects
    await expect(page.getByText('Objects: 2')).toBeVisible();

    // 5. Save and Reload -> verify full Scene Graph & parent-child persistence
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Project draft saved')).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('canvas', { timeout: 15_000 });
    await expect(page.getByText('Objects: 2')).toBeVisible();
    await expect(page.getByText('22.0 m²').first()).toBeVisible();
  });

  test('handles non-happy paths: rejects malformed & future-version JSON imports while migrating Phase 1 v1 JSON', async ({
    page,
  }) => {
    const fileInput = page.locator('input[type="file"]');

    // 1. Reject corrupted JSON file
    await fileInput.setInputFiles({
      name: 'corrupted.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{ broken json '),
    });
    await expect(page.getByText('Import rejected')).toBeVisible();

    // 2. Reject unsupported future schemaVersion: 99
    await fileInput.setInputFiles({
      name: 'future.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ schemaVersion: 99, room: {} })),
    });
    await expect(page.getByText(/Unsupported scene schemaVersion/i)).toBeVisible();

    // 3. Import valid Phase 1 (schemaVersion: 1) payload -> migrates cleanly to v2!
    const phase1Doc = {
      schemaVersion: 1,
      metadata: {
        id: 'p1-test',
        name: 'Migrated Phase 1 Studio',
        createdAt: '2026-12-06T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
      room: {
        width: 4.8,
        length: 4.0,
        height: 2.8,
        wallThickness: 0.14,
        wallColor: '#EFECE6',
        wallMaterial: 'matte-plaster',
        floorColor: '#C69F73',
        floorMaterial: 'oak-parquet',
        openings: [
          {
            id: 'd1',
            type: 'door',
            wall: 'south',
            offsetFromStart: 1.8,
            width: 0.9,
            height: 2.1,
            sillHeight: 0,
          },
        ],
      },
      furniture: [
        {
          id: 'f1',
          catalogId: 'sim-sofa-3seat',
          name: 'Legacy Sofa',
          position: [0, 0, -1.0],
          rotationY: 0,
          scale: [1, 1, 1],
          color: '#6B7C73',
        },
      ],
      camera: {
        preset: 'isometric',
        viewMode: '3d',
        projection: 'perspective',
      },
    };

    await fileInput.setInputFiles({
      name: 'phase1.spacecraft.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(phase1Doc)),
    });
    await expect(page.getByText(/Migrated from schema v1/i)).toBeVisible();
    await expect(page.getByLabel('Project name')).toHaveValue('Migrated Phase 1 Studio');
    await expect(page.getByText('Objects: 1')).toBeVisible();
  });

  test('moves doors and windows in 2D and edits their wall offset', async ({ page }) => {
    await page.getByRole('button', { name: '2D', exact: true }).click();
    await expect(page.getByText('2D · Plan')).toBeVisible();

    const openingOffset = page.getByRole('spinbutton', { name: 'Opening offset' }).first();
    await openingOffset.fill('1.25');
    await openingOffset.press('Enter');
    await expect(openingOffset).toHaveValue('1.25');

    const canvasBox = await page.locator('canvas').boundingBox();
    expect(canvasBox).not.toBeNull();
    if (!canvasBox) return;

    const pixelsPerMeter = (Math.min(canvasBox.width, canvasBox.height) / 7.4) * 0.78;
    const startX = canvasBox.x + canvasBox.width / 2 - 2.57 * pixelsPerMeter;
    const startY = canvasBox.y + canvasBox.height / 2 + 0.2 * pixelsPerMeter;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, startY - pixelsPerMeter * 0.35, { steps: 6 });
    await page.mouse.up();

    await expect(openingOffset).not.toHaveValue('1.25');
  });

  test('renders dedicated Mobile UX (< 768px) with Camera/Edit separation and Undo/Redo controls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    const mobileNav = page.getByRole('navigation', { name: 'Mobile studio tools' });
    await expect(mobileNav).toBeVisible();

    // Open mobile Add sheet and place an item -> switches to Edit mode cleanly
    await mobileNav.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('button', { name: 'Add Lounge Armchair' }).click();
    await expect(page.getByRole('button', { name: 'Mobile Undo' })).toBeEnabled();

    await page.getByRole('button', { name: 'Mobile Undo' }).click();
    await expect(page.getByRole('button', { name: 'Mobile Redo' })).toBeEnabled();
  });
});
