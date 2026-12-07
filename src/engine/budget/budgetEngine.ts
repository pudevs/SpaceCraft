import type {
  CatalogItem,
  CurrencyCode,
  Dimensions3D,
  FurnitureCategory,
  FurnitureInstance,
  OwnershipStatus,
  ProjectBudgetConfig,
} from '@/types/scene';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';

export type PriceOriginKind = 'reference' | 'manual' | 'unknown' | 'currency-mismatch';

export interface EvaluatedFurnitureCost {
  instanceId: string;
  catalogId: string;
  name: string;
  category: FurnitureCategory;
  dimensions: Dimensions3D;
  ownershipStatus: OwnershipStatus;
  priceOrigin: PriceOriginKind;
  /** Resolved unit price in `projectCurrency`, or null if unknown / mismatched currency */
  unitPrice: number | null;
  currency: CurrencyCode;
  catalogOriginalCurrency?: CurrencyCode;
  catalogOriginalPrice?: number | null;
  priceSource: string | null;
  priceUpdatedAt: string | null;
  purchaseUrl: string | null;
  thumbnailUrl: string | null;
  isSimulated: boolean;
}

export interface CategoryBudgetBreakdown {
  category: FurnitureCategory;
  totalCount: number;
  plannedCount: number;
  ownedCount: number;
  knownPlannedSubtotal: number;
  knownOwnedSubtotal: number;
  unknownPlannedCount: number;
}

export interface BudgetSummary {
  currency: CurrencyCode;
  targetAmount: number | null;
  includeOwnedInTotal: boolean;
  totalItemCount: number;
  plannedItemCount: number;
  ownedItemCount: number;
  pricedPlannedCount: number;
  unknownPlannedCount: number;
  unknownOwnedCount: number;
  currencyMismatchCount: number;
  /** Sum of known prices for items marked 'planned' (new purchases) */
  knownPlannedTotal: number;
  /** Sum of known prices for items already marked 'owned' */
  knownOwnedTotal: number;
  /** Primary cost compared against target budget (excludes owned unless `includeOwnedInTotal` is true) */
  effectiveKnownTotal: number;
  /** True ONLY when every counted item has a verified or user-entered price in `currency` */
  isCompleteCost: boolean;
  remainingBudget: number | null;
  overBudgetAmount: number;
  isOverBudget: boolean;
  items: EvaluatedFurnitureCost[];
  byCategory: CategoryBudgetBreakdown[];
}

export interface ShoppingListGroup {
  groupKey: string;
  instanceIds: string[];
  catalogId: string;
  name: string;
  category: FurnitureCategory;
  dimensions: Dimensions3D;
  quantity: number;
  ownershipStatus: OwnershipStatus;
  priceOrigin: PriceOriginKind;
  unitPrice: number | null;
  subtotal: number | null;
  currency: CurrencyCode;
  priceSource: string | null;
  priceUpdatedAt: string | null;
  purchaseUrl: string | null;
  thumbnailUrl: string | null;
  isSimulated: boolean;
}

const FALLBACK_DIMS: Dimensions3D = { width: 0.8, depth: 0.8, height: 0.8 };

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'VND') {
    return `${Math.round(safe).toLocaleString('vi-VN')} ₫`;
  }
  if (currency === 'EUR') {
    return `€${safe.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }
  return `$${safe.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function evaluateProjectBudget(params: {
  furniture: readonly FurnitureInstance[];
  budget?: ProjectBudgetConfig;
  getCatalogItem: (catalogId: string) => CatalogItem | undefined;
}): BudgetSummary {
  const currency: CurrencyCode = params.budget?.currency ?? 'VND';
  const targetAmount =
    params.budget?.targetAmount !== undefined && params.budget.targetAmount !== null
      ? Math.max(0, params.budget.targetAmount)
      : null;
  const includeOwnedInTotal = Boolean(params.budget?.includeOwnedInTotal);

  const items: EvaluatedFurnitureCost[] = [];
  const categoryMap = new Map<FurnitureCategory, CategoryBudgetBreakdown>();

  let plannedItemCount = 0;
  let ownedItemCount = 0;
  let pricedPlannedCount = 0;
  let unknownPlannedCount = 0;
  let unknownOwnedCount = 0;
  let currencyMismatchCount = 0;
  let knownPlannedTotal = 0;
  let knownOwnedTotal = 0;

  for (const inst of params.furniture) {
    const cat = params.getCatalogItem(inst.catalogId);
    const category: FurnitureCategory = cat?.category ?? 'decor';
    const dims = getScaledDimensions(cat?.dimensions ?? FALLBACK_DIMS, inst.scale);
    const ownershipStatus: OwnershipStatus = inst.ownershipStatus ?? 'planned';

    let priceOrigin: PriceOriginKind = 'unknown';
    let unitPrice: number | null = null;
    let priceSource: string | null = null;
    let priceUpdatedAt: string | null = null;

    if (typeof inst.customPrice === 'number' && Number.isFinite(inst.customPrice) && inst.customPrice >= 0) {
      priceOrigin = 'manual';
      unitPrice = inst.customPrice;
      priceSource = 'User estimate';
    } else if (cat && typeof cat.price === 'number' && Number.isFinite(cat.price) && cat.price >= 0) {
      if (cat.currency === currency) {
        priceOrigin = 'reference';
        unitPrice = cat.price;
        priceSource = cat.priceSource ?? cat.source;
        priceUpdatedAt = cat.priceUpdatedAt ?? null;
      } else {
        // Strictly refuse cross-currency arithmetic without an explicit exchange rate
        priceOrigin = 'currency-mismatch';
        unitPrice = null;
        currencyMismatchCount += 1;
      }
    }

    if (ownershipStatus === 'owned') {
      ownedItemCount += 1;
      if (unitPrice !== null) {
        knownOwnedTotal += unitPrice;
      } else {
        unknownOwnedCount += 1;
      }
    } else {
      plannedItemCount += 1;
      if (unitPrice !== null) {
        pricedPlannedCount += 1;
        knownPlannedTotal += unitPrice;
      } else {
        unknownPlannedCount += 1;
      }
    }

    let bucket = categoryMap.get(category);
    if (!bucket) {
      bucket = {
        category,
        totalCount: 0,
        plannedCount: 0,
        ownedCount: 0,
        knownPlannedSubtotal: 0,
        knownOwnedSubtotal: 0,
        unknownPlannedCount: 0,
      };
      categoryMap.set(category, bucket);
    }
    bucket.totalCount += 1;
    if (ownershipStatus === 'owned') {
      bucket.ownedCount += 1;
      if (unitPrice !== null) bucket.knownOwnedSubtotal += unitPrice;
    } else {
      bucket.plannedCount += 1;
      if (unitPrice !== null) {
        bucket.knownPlannedSubtotal += unitPrice;
      } else {
        bucket.unknownPlannedCount += 1;
      }
    }

    items.push({
      instanceId: inst.id,
      catalogId: inst.catalogId,
      name: inst.name,
      category,
      dimensions: dims,
      ownershipStatus,
      priceOrigin,
      unitPrice,
      currency,
      catalogOriginalCurrency: cat?.currency,
      catalogOriginalPrice: cat?.price ?? null,
      priceSource,
      priceUpdatedAt,
      purchaseUrl: cat?.purchaseUrl ?? null,
      thumbnailUrl: cat?.thumbnailUrl ?? null,
      isSimulated: cat?.isSimulated ?? true,
    });
  }

  const effectiveKnownTotal = includeOwnedInTotal
    ? knownPlannedTotal + knownOwnedTotal
    : knownPlannedTotal;

  const relevantUnknownCount = includeOwnedInTotal
    ? unknownPlannedCount + unknownOwnedCount
    : unknownPlannedCount;

  const isCompleteCost = relevantUnknownCount === 0;
  const remainingBudget =
    targetAmount !== null ? Math.max(0, targetAmount - effectiveKnownTotal) : null;
  const overBudgetAmount =
    targetAmount !== null && effectiveKnownTotal > targetAmount
      ? effectiveKnownTotal - targetAmount
      : 0;

  const byCategory = Array.from(categoryMap.values()).sort(
    (a, b) => b.knownPlannedSubtotal - a.knownPlannedSubtotal || b.totalCount - a.totalCount,
  );

  return {
    currency,
    targetAmount,
    includeOwnedInTotal,
    totalItemCount: params.furniture.length,
    plannedItemCount,
    ownedItemCount,
    pricedPlannedCount,
    unknownPlannedCount,
    unknownOwnedCount,
    currencyMismatchCount,
    knownPlannedTotal,
    knownOwnedTotal,
    effectiveKnownTotal,
    isCompleteCost,
    remainingBudget,
    overBudgetAmount,
    isOverBudget: overBudgetAmount > 0,
    items,
    byCategory,
  };
}

/**
 * Aggregates evaluated room furniture into Shopping List line items when
 * catalog ID, physical dimensions, ownership status, and unit price match.
 */
export function buildShoppingListGroups(summary: BudgetSummary): ShoppingListGroup[] {
  const groups = new Map<string, ShoppingListGroup>();

  for (const item of summary.items) {
    const dimsKey = `${item.dimensions.width.toFixed(3)}x${item.dimensions.depth.toFixed(3)}x${item.dimensions.height.toFixed(3)}`;
    const priceKey = item.unitPrice !== null ? item.unitPrice.toFixed(2) : 'unknown';
    const groupKey = `${item.catalogId}::${item.name}::${dimsKey}::${item.ownershipStatus}::${item.priceOrigin}::${priceKey}`;

    const existing = groups.get(groupKey);
    if (existing) {
      existing.instanceIds.push(item.instanceId);
      existing.quantity += 1;
      if (existing.unitPrice !== null) {
        existing.subtotal = existing.unitPrice * existing.quantity;
      }
    } else {
      groups.set(groupKey, {
        groupKey,
        instanceIds: [item.instanceId],
        catalogId: item.catalogId,
        name: item.name,
        category: item.category,
        dimensions: item.dimensions,
        quantity: 1,
        ownershipStatus: item.ownershipStatus,
        priceOrigin: item.priceOrigin,
        unitPrice: item.unitPrice,
        subtotal: item.unitPrice !== null ? item.unitPrice : null,
        currency: item.currency,
        priceSource: item.priceSource,
        priceUpdatedAt: item.priceUpdatedAt,
        purchaseUrl: item.purchaseUrl,
        thumbnailUrl: item.thumbnailUrl,
        isSimulated: item.isSimulated,
      });
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.ownershipStatus !== b.ownershipStatus) {
      return a.ownershipStatus === 'planned' ? -1 : 1;
    }
    return (b.subtotal ?? -1) - (a.subtotal ?? -1) || a.name.localeCompare(b.name);
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports Shopping List groups to UTF-8 CSV (with BOM for Excel compatibility).
 */
export function serializeShoppingListToCsv(
  groups: readonly ShoppingListGroup[],
  summary: BudgetSummary,
): string {
  const headers = [
    'Product Name',
    'Category',
    'Width (m)',
    'Depth (m)',
    'Height (m)',
    'Quantity',
    'Status',
    'Price Type',
    `Unit Price (${summary.currency})`,
    `Subtotal (${summary.currency})`,
    'Price Source',
    'Purchase URL',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const g of groups) {
    rows.push(
      [
        g.name,
        g.category,
        g.dimensions.width.toFixed(2),
        g.dimensions.depth.toFixed(2),
        g.dimensions.height.toFixed(2),
        g.quantity,
        g.ownershipStatus === 'owned' ? 'Owned' : 'To Buy',
        g.priceOrigin === 'reference'
          ? 'Reference'
          : g.priceOrigin === 'manual'
            ? 'User Estimate'
            : 'Unknown',
        g.unitPrice !== null ? g.unitPrice : 'Unknown',
        g.subtotal !== null ? g.subtotal : 'Unknown',
        g.priceSource ?? '',
        g.purchaseUrl ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  // Summary footer rows
  rows.push('');
  rows.push(
    [
      'Known Planned Purchase Total',
      '',
      '',
      '',
      '',
      summary.plannedItemCount,
      summary.isCompleteCost
        ? 'Complete'
        : `Incomplete (${summary.unknownPlannedCount} unpriced item(s))`,
      '',
      '',
      summary.knownPlannedTotal,
      '',
      '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  if (summary.targetAmount !== null) {
    rows.push(
      [
        'Target Budget',
        '',
        '',
        '',
        '',
        '',
        summary.isOverBudget ? 'Over Budget' : 'Within Budget',
        '',
        '',
        summary.targetAmount,
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return `\uFEFF${rows.join('\r\n')}`;
}
