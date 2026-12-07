import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  PackageCheck,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildShoppingListGroups,
  evaluateProjectBudget,
  formatCurrencyAmount,
  serializeShoppingListToCsv,
  type ShoppingListGroup,
} from '@/engine/budget/budgetEngine';
import { CATEGORY_LABELS, getCatalogItem } from '@/features/catalog/sampleCatalog';
import { downloadShoppingListCsvFile } from '@/features/project/projectIO';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import type { CurrencyCode } from '@/types/scene';
import { formatDimensions } from '@/utils/units';
import { cn } from '@/utils/cn';

const CURRENCY_OPTIONS: readonly CurrencyCode[] = ['VND', 'USD', 'EUR'] as const;

function ShoppingGroupRow({
  group,
  unit,
  onSelectInstance,
  onToggleOwned,
  onCommitUnitPrice,
}: {
  group: ShoppingListGroup;
  unit: 'm' | 'cm';
  onSelectInstance: (id: string) => void;
  onToggleOwned: (ids: readonly string[], nextOwned: boolean) => void;
  onCommitUnitPrice: (ids: readonly string[], price: number | null) => void;
}) {
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState('');

  const isOwned = group.ownershipStatus === 'owned';

  const commitDraft = () => {
    const raw = priceDraft.trim().replace(/[,_\s]/g, '');
    if (!raw) {
      onCommitUnitPrice(group.instanceIds, null);
      setEditingPrice(false);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onCommitUnitPrice(group.instanceIds, parsed);
    }
    setEditingPrice(false);
  };

  return (
    <div
      className={cn(
        'space-y-2 rounded-2xl border p-2.5 text-xs transition-colors',
        isOwned
          ? 'border-neutral-200/70 bg-neutral-50/70 opacity-80 dark:border-neutral-800/70 dark:bg-neutral-900/40'
          : 'border-neutral-200/90 bg-white dark:border-neutral-800 dark:bg-neutral-900/85',
      )}
    >
      <div className="flex items-start gap-2.5">
        {group.thumbnailUrl && (
          <button
            type="button"
            onClick={() => {
              const firstId = group.instanceIds[0];
              if (firstId) onSelectInstance(firstId);
            }}
            className="h-11 w-12 shrink-0 overflow-hidden rounded-xl border border-neutral-200/80 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-800"
          >
            <img src={group.thumbnailUrl} alt={group.name} className="h-full w-full object-cover" />
          </button>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                const firstId = group.instanceIds[0];
                if (firstId) onSelectInstance(firstId);
              }}
              className="truncate text-left font-semibold text-neutral-900 hover:text-emerald-600 dark:text-neutral-100 dark:hover:text-emerald-400"
            >
              {group.name}
            </button>
            <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 font-mono text-[10px] font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
              ×{group.quantity}
            </span>
          </div>

          <div className="mt-0.5 font-mono text-[10px] text-neutral-400">
            {formatDimensions(
              group.dimensions.width,
              group.dimensions.depth,
              group.dimensions.height,
              unit,
            )}
          </div>

          {/* Price Status Badge */}
          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
            {group.priceOrigin === 'reference' && (
              <span
                className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                title={`Source: ${group.priceSource ?? 'Catalog'}${group.priceUpdatedAt ? ` (${group.priceUpdatedAt})` : ''}`}
              >
                Ref Price
              </span>
            )}
            {group.priceOrigin === 'manual' && (
              <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                User Quote
              </span>
            )}
            {group.priceOrigin === 'unknown' && (
              <span className="rounded-md bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Unknown Price
              </span>
            )}
            {group.priceOrigin === 'currency-mismatch' && (
              <span className="rounded-md bg-rose-50 px-1.5 py-0.5 font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                Currency Mismatch
              </span>
            )}
            {group.purchaseUrl && (
              <a
                href={group.purchaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 rounded-md bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <span>Store</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Ownership & Unit Price / Subtotal Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => onToggleOwned(group.instanceIds, !isOwned)}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors',
            isOwned
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200',
          )}
        >
          {isOwned ? (
            <>
              <PackageCheck className="h-3 w-3" />
              Owned
            </>
          ) : (
            <>
              <ShoppingBag className="h-3 w-3" />
              To Buy
            </>
          )}
        </button>

        {editingPrice ? (
          <div className="flex items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              value={priceDraft}
              onChange={(e) => setPriceDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitDraft();
                if (e.key === 'Escape') setEditingPrice(false);
              }}
              onBlur={commitDraft}
              autoFocus
              placeholder={`Unit ${group.currency}`}
              aria-label={`Set unit price for ${group.name}`}
              className="w-24 rounded-lg border border-emerald-400 bg-white px-2 py-0.5 text-right font-mono text-[11px] font-semibold focus:outline-none dark:bg-neutral-950"
            />
          </div>
        ) : (
          <div className="text-right">
            <button
              type="button"
              onClick={() => {
                setPriceDraft(group.unitPrice !== null ? String(group.unitPrice) : '');
                setEditingPrice(true);
              }}
              className="font-mono text-[11px] font-semibold text-neutral-800 underline decoration-dotted underline-offset-2 hover:text-emerald-600 dark:text-neutral-100 dark:hover:text-emerald-400"
              title="Click to enter or edit unit price"
            >
              {group.subtotal !== null
                ? formatCurrencyAmount(group.subtotal, group.currency)
                : 'Set Price'}
            </button>
            {group.quantity > 1 && group.unitPrice !== null && (
              <div className="font-mono text-[9px] text-neutral-400">
                {formatCurrencyAmount(group.unitPrice, group.currency)} ea
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function BudgetPanel() {
  const [subTab, setSubTab] = useState<'overview' | 'shopping'>('overview');
  const [budgetInputOpen, setBudgetInputOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');

  const projectName = useSceneStore((s) => s.metadata.name);
  const furniture = useSceneStore((s) => s.furniture);
  const budget = useSceneStore((s) => s.budget);
  const updateBudget = useSceneStore((s) => s.updateBudget);
  const selectFurniture = useSceneStore((s) => s.selectFurniture);
  const setGroupOwnership = useSceneStore((s) => s.setGroupOwnership);
  const setGroupCustomPrice = useSceneStore((s) => s.setGroupCustomPrice);

  const unit = useEditorStore((s) => s.unit);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);
  const pushToast = useEditorStore((s) => s.pushToast);

  const summary = useMemo(
    () =>
      evaluateProjectBudget({
        furniture,
        budget,
        getCatalogItem,
      }),
    [furniture, budget],
  );

  const shoppingGroups = useMemo(() => buildShoppingListGroups(summary), [summary]);

  const commitTargetBudget = () => {
    const clean = budgetDraft.trim().replace(/[,_\s]/g, '');
    if (!clean) {
      updateBudget({ targetAmount: null });
      setBudgetInputOpen(false);
      return;
    }
    const val = Number(clean);
    if (Number.isFinite(val) && val >= 0) {
      updateBudget({ targetAmount: val });
    }
    setBudgetInputOpen(false);
  };

  const handleExportCsv = () => {
    const csv = serializeShoppingListToCsv(shoppingGroups, summary);
    downloadShoppingListCsvFile(csv, projectName);
    pushToast('Shopping List exported', 'success', 'Downloaded UTF-8 CSV spreadsheet.');
  };

  const progressRatio =
    summary.targetAmount && summary.targetAmount > 0
      ? Math.min(1.15, summary.effectiveKnownTotal / summary.targetAmount)
      : 0;

  return (
    <div className="space-y-4 p-3.5">
      {/* Sub-navigation: Budget Overview vs Shopping List */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={cn(
              'flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold transition-colors',
              subTab === 'overview'
                ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400',
            )}
          >
            <Wallet className="h-3 w-3" />
            Budget
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shopping')}
            className={cn(
              'flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold transition-colors',
              subTab === 'shopping'
                ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400',
            )}
          >
            <ShoppingBag className="h-3 w-3" />
            Shopping ({shoppingGroups.length})
          </button>
        </div>

        <select
          value={summary.currency}
          onChange={(e) => updateBudget({ currency: e.target.value as CurrencyCode })}
          aria-label="Project budget currency"
          className="rounded-xl border border-neutral-200 bg-white px-2 py-1 text-[11px] font-semibold text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
        >
          {CURRENCY_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Primary Budget Card */}
      <section className="space-y-2.5 rounded-2xl border border-neutral-200/90 bg-white p-3.5 shadow-2xs dark:border-neutral-800 dark:bg-neutral-900/80">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
              {summary.isCompleteCost ? 'Planned Purchase Total' : 'Known Partial Purchase Total'}
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-neutral-900 dark:text-white">
              {formatCurrencyAmount(summary.effectiveKnownTotal, summary.currency)}
            </div>
          </div>

          {summary.isCompleteCost ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Complete
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" />
              +{summary.unknownPlannedCount} unpriced
            </span>
          )}
        </div>

        {!summary.isCompleteCost && (
          <p className="rounded-xl bg-amber-50/80 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>{summary.unknownPlannedCount}</strong> planned item
            {summary.unknownPlannedCount === 1 ? ' has' : 's have'} no verified price yet and are{' '}
            <strong>not counted as free</strong>. Click <em>Set Price</em> in Shopping List to enter
            your local store quotes.
          </p>
        )}

        {/* Target Budget Input & Progress */}
        <div className="space-y-1.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] font-medium text-neutral-500">Target Budget</span>
            {budgetInputOpen ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  inputMode="numeric"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitTargetBudget();
                    if (e.key === 'Escape') setBudgetInputOpen(false);
                  }}
                  onBlur={commitTargetBudget}
                  autoFocus
                  placeholder={summary.currency === 'VND' ? 'e.g. 25000000' : 'e.g. 1500'}
                  aria-label="Target budget amount"
                  className="w-28 rounded-lg border border-emerald-400 bg-neutral-50 px-2 py-0.5 text-right font-mono text-xs font-semibold focus:outline-none dark:bg-neutral-950"
                />
                {summary.targetAmount !== null && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      updateBudget({ targetAmount: null });
                      setBudgetInputOpen(false);
                    }}
                    className="rounded p-0.5 text-neutral-400 hover:text-rose-500"
                    title="Clear target budget"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBudgetDraft(summary.targetAmount !== null ? String(summary.targetAmount) : '');
                  setBudgetInputOpen(true);
                }}
                className="font-mono text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                {summary.targetAmount !== null
                  ? formatCurrencyAmount(summary.targetAmount, summary.currency)
                  : '+ Set Target Budget'}
              </button>
            )}
          </div>

          {summary.targetAmount !== null && (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    summary.isOverBudget ? 'bg-rose-500' : 'bg-emerald-500',
                  )}
                  style={{ width: `${Math.min(100, progressRatio * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                {summary.isOverBudget ? (
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    Over budget by {formatCurrencyAmount(summary.overBudgetAmount, summary.currency)}
                  </span>
                ) : (
                  <span className="font-medium text-emerald-700 dark:text-emerald-300">
                    Remaining: {formatCurrencyAmount(summary.remainingBudget ?? 0, summary.currency)}
                  </span>
                )}
                <span className="font-mono text-[10px] text-neutral-400">
                  {summary.targetAmount > 0
                    ? `${Math.round((summary.effectiveKnownTotal / summary.targetAmount) * 100)}%`
                    : '—'}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Item Status Counters & Include Owned Option */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-neutral-50 p-2 text-center text-[10px] dark:bg-neutral-800/60">
          <div>
            <div className="text-neutral-400">Total Items</div>
            <div className="font-mono font-bold text-neutral-800 dark:text-neutral-100">
              {summary.totalItemCount}
            </div>
          </div>
          <div>
            <div className="text-neutral-400">To Buy</div>
            <div className="font-mono font-bold text-neutral-800 dark:text-neutral-100">
              {summary.plannedItemCount}
            </div>
          </div>
          <div>
            <div className="text-neutral-400">Owned</div>
            <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
              {summary.ownedItemCount}
            </div>
          </div>
        </div>

        {summary.ownedItemCount > 0 && (
          <label className="flex items-center justify-between pt-0.5 text-[10px] text-neutral-500 dark:text-neutral-400">
            <span>Include owned items in total ({formatCurrencyAmount(summary.knownOwnedTotal, summary.currency)})</span>
            <input
              type="checkbox"
              checked={summary.includeOwnedInTotal}
              onChange={(e) => updateBudget({ includeOwnedInTotal: e.target.checked })}
              className="accent-emerald-500"
            />
          </label>
        )}
      </section>

      {subTab === 'overview' ? (
        /* Category Breakdown */
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              By Category
            </h3>
            <button
              type="button"
              onClick={() => setSubTab('shopping')}
              className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Edit Prices &rarr;
            </button>
          </div>

          {summary.byCategory.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-neutral-200 p-5 text-center text-xs text-neutral-400 dark:border-neutral-800">
              Room has no furniture yet. Add items from the Catalog to plan your budget.
            </p>
          ) : (
            <div className="space-y-1.5">
              {summary.byCategory.map((cat) => (
                <div
                  key={cat.category}
                  className="flex items-center justify-between rounded-xl border border-neutral-200/80 bg-white px-3 py-2 text-xs dark:border-neutral-800 dark:bg-neutral-900/70"
                >
                  <div>
                    <div className="font-semibold text-neutral-800 dark:text-neutral-100">
                      {CATEGORY_LABELS[cat.category]}
                    </div>
                    <div className="text-[10px] text-neutral-400">
                      {cat.plannedCount} to buy
                      {cat.ownedCount > 0 ? ` · ${cat.ownedCount} owned` : ''}
                      {cat.unknownPlannedCount > 0 ? ` · ${cat.unknownPlannedCount} unpriced` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono font-semibold text-neutral-800 dark:text-neutral-100">
                    {cat.knownPlannedSubtotal > 0
                      ? formatCurrencyAmount(cat.knownPlannedSubtotal, summary.currency)
                      : cat.unknownPlannedCount > 0
                        ? 'Unpriced'
                        : formatCurrencyAmount(0, summary.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        /* Live Synchronized Shopping List + CSV Export */
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Shopping List ({shoppingGroups.length})
            </h3>
            <button
              type="button"
              disabled={shoppingGroups.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-full bg-neutral-900 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-950"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </button>
          </div>

          {shoppingGroups.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-neutral-200 p-5 text-center text-xs text-neutral-400 dark:border-neutral-800">
              No items in Scene Graph yet.
            </p>
          ) : (
            <div className="space-y-2">
              {shoppingGroups.map((group) => (
                <ShoppingGroupRow
                  key={group.groupKey}
                  group={group}
                  unit={unit}
                  onSelectInstance={(id) => {
                    selectFurniture(id);
                    setRightPanelTab('inspector');
                  }}
                  onToggleOwned={(ids, nextOwned) =>
                    setGroupOwnership(ids, nextOwned ? 'owned' : 'planned')
                  }
                  onCommitUnitPrice={(ids, price) => setGroupCustomPrice(ids, price)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
