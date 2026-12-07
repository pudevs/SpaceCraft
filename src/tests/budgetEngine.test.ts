import { describe, expect, it } from 'vitest';
import {
  buildShoppingListGroups,
  evaluateProjectBudget,
  serializeShoppingListToCsv,
} from '@/engine/budget/budgetEngine';
import type { CatalogItem, FurnitureInstance } from '@/types/scene';

const MOCK_CATALOG: Record<string, CatalogItem> = {
  'cat-desk': {
    id: 'cat-desk',
    name: 'Oak Work Desk',
    category: 'desk',
    proceduralKind: 'work-desk',
    dimensions: { width: 1.4, depth: 0.7, height: 0.75 },
    defaultColor: '#C5A27B',
    accentColor: '#222222',
    allowedColors: ['#C5A27B'],
    allowResize: true,
    isSimulated: false,
    modelUrl: null,
    price: 4_500_000,
    currency: 'VND',
    priceSource: 'SpaceCraft Reference Catalog',
    priceUpdatedAt: '2026-12-01',
    purchaseUrl: 'https://example.com/oak-desk',
    source: 'Internal',
    license: 'CC0',
    placementSurface: 'floor',
    description: 'Reference desk',
  },
  'cat-chair': {
    id: 'cat-chair',
    name: 'Task Chair',
    category: 'chair',
    proceduralKind: 'studio-chair',
    dimensions: { width: 0.56, depth: 0.56, height: 0.84 },
    defaultColor: '#333333',
    accentColor: '#111111',
    allowedColors: ['#333333'],
    allowResize: false,
    isSimulated: true,
    modelUrl: null,
    price: null, // Unknown price!
    currency: 'VND',
    purchaseUrl: null,
    source: 'Built-in',
    license: 'CC0',
    placementSurface: 'floor',
    description: 'Simulated chair without store price',
  },
  'cat-usd-lamp': {
    id: 'cat-usd-lamp',
    name: 'Imported USD Lamp',
    category: 'lighting',
    proceduralKind: 'table-lamp',
    dimensions: { width: 0.25, depth: 0.25, height: 0.38 },
    defaultColor: '#DDDDDD',
    accentColor: '#FFFFFF',
    allowedColors: ['#DDDDDD'],
    allowResize: false,
    isSimulated: false,
    modelUrl: null,
    price: 120,
    currency: 'USD', // Different currency from VND project!
    purchaseUrl: null,
    source: 'Internal',
    license: 'CC0',
    placementSurface: 'tabletop',
    description: 'USD priced lamp',
  },
};

describe('Budget & Shopping List Engine', () => {
  it('separates planned vs owned items, never treats unknown prices as zero/complete, and refuses cross-currency addition', () => {
    const furniture: FurnitureInstance[] = [
      {
        id: 'f-desk-1',
        catalogId: 'cat-desk',
        name: 'Oak Work Desk',
        position: [0, 0, 0],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#C5A27B',
        ownershipStatus: 'planned',
      },
      {
        id: 'f-desk-owned',
        catalogId: 'cat-desk',
        name: 'Oak Work Desk',
        position: [2, 0, 0],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#C5A27B',
        ownershipStatus: 'owned', // Owned item excluded from new purchase budget by default!
      },
      {
        id: 'f-chair-unknown',
        catalogId: 'cat-chair',
        name: 'Task Chair',
        position: [0, 0, 1],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#333333',
        ownershipStatus: 'planned',
      },
      {
        id: 'f-lamp-usd',
        catalogId: 'cat-usd-lamp',
        name: 'Imported USD Lamp',
        position: [0, 0.75, 0],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#DDDDDD',
        ownershipStatus: 'planned',
      },
    ];

    const summary = evaluateProjectBudget({
      furniture,
      budget: { targetAmount: 4_000_000, currency: 'VND', includeOwnedInTotal: false },
      getCatalogItem: (id) => MOCK_CATALOG[id],
    });

    expect(summary.knownPlannedTotal).toBe(4_500_000);
    expect(summary.knownOwnedTotal).toBe(4_500_000);
    expect(summary.effectiveKnownTotal).toBe(4_500_000);
    expect(summary.unknownPlannedCount).toBe(2); // unpriced chair + mismatched USD lamp
    expect(summary.currencyMismatchCount).toBe(1);
    expect(summary.isCompleteCost).toBe(false);
    expect(summary.isOverBudget).toBe(true);
    expect(summary.overBudgetAmount).toBe(500_000);
  });

  it('groups compatible Shopping List items and exports valid UTF-8 CSV', () => {
    const furniture: FurnitureInstance[] = [
      {
        id: 'c1',
        catalogId: 'cat-chair',
        name: 'Task Chair',
        position: [-0.5, 0, 0],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#333333',
        ownershipStatus: 'planned',
        customPrice: 1_800_000,
      },
      {
        id: 'c2',
        catalogId: 'cat-chair',
        name: 'Task Chair',
        position: [0.5, 0, 0],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#333333',
        ownershipStatus: 'planned',
        customPrice: 1_800_000,
      },
      {
        id: 'c3-owned',
        catalogId: 'cat-chair',
        name: 'Task Chair',
        position: [1.5, 0, 0],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#333333',
        ownershipStatus: 'owned',
        customPrice: 1_800_000,
      },
    ];

    const summary = evaluateProjectBudget({
      furniture,
      budget: { targetAmount: 5_000_000, currency: 'VND' },
      getCatalogItem: (id) => MOCK_CATALOG[id],
    });

    expect(summary.isCompleteCost).toBe(true);
    expect(summary.knownPlannedTotal).toBe(3_600_000);
    expect(summary.remainingBudget).toBe(1_400_000);

    const groups = buildShoppingListGroups(summary);
    expect(groups.length).toBe(2);
    expect(groups[0]?.quantity).toBe(2);
    expect(groups[0]?.subtotal).toBe(3_600_000);
    expect(groups[1]?.ownershipStatus).toBe('owned');
    expect(groups[1]?.quantity).toBe(1);

    const csv = serializeShoppingListToCsv(groups, summary);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Task Chair');
    expect(csv).toContain('3600000');
  });
});
