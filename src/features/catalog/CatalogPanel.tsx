import { useMemo, useState } from 'react';
import {
  Box,
  Check,
  Heart,
  Info,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, SAMPLE_CATALOG } from '@/features/catalog/sampleCatalog';
import { projectRepository } from '@/features/project/projectRepository';
import { formatCurrencyAmount } from '@/engine/budget/budgetEngine';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import type { CatalogItem, FurnitureCategory, SurfaceType } from '@/types/scene';
import { formatDimensions, formatLength } from '@/utils/units';
import { cn } from '@/utils/cn';

const SURFACE_BADGES: Record<SurfaceType, string> = {
  floor: 'Floor',
  rug: 'Floor Rug',
  wall: 'Wall Mount',
  tabletop: 'Tabletop',
  shelf: 'Shelf / Top',
};

type ModelFilter = 'all' | 'glb' | 'procedural';
type PriceFilter = 'all' | 'priced' | 'unpriced';

export function CatalogPanel({ onItemAdded }: { onItemAdded?: () => void }) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FurnitureCategory | 'all' | 'favorites'>(
    'all',
  );
  const [showFilters, setShowFilters] = useState(false);
  const [modelFilter, setModelFilter] = useState<ModelFilter>('all');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [fitsRoomOnly, setFitsRoomOnly] = useState(false);
  const [maxWidthM, setMaxWidthM] = useState<number | null>(null);
  const [detailItem, setDetailItem] = useState<CatalogItem | null>(null);

  const roomWidth = useSceneStore((s) => s.room.width);
  const roomLength = useSceneStore((s) => s.room.length);
  const roomHeight = useSceneStore((s) => s.room.height);
  const addFurnitureFromCatalog = useSceneStore((s) => s.addFurnitureFromCatalog);

  const unit = useEditorStore((s) => s.unit);
  const favoriteIds = useEditorStore((s) => s.favoriteCatalogIds);
  const toggleFavoriteCatalogId = useEditorStore((s) => s.toggleFavoriteCatalogId);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);
  const pushToast = useEditorStore((s) => s.pushToast);

  const availableCategories = useMemo(() => {
    const set = new Set<FurnitureCategory>();
    for (const item of SAMPLE_CATALOG) {
      set.add(item.category);
    }
    return Array.from(set);
  }, []);

  const maxRoomSpan = Math.max(roomWidth, roomLength);
  const minRoomSpan = Math.min(roomWidth, roomLength);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return SAMPLE_CATALOG.filter((item) => {
      if (selectedCategory === 'favorites' && !favoriteIds.includes(item.id)) return false;
      if (
        selectedCategory !== 'all' &&
        selectedCategory !== 'favorites' &&
        item.category !== selectedCategory
      ) {
        return false;
      }

      const mType = item.modelType ?? 'procedural';
      if (modelFilter !== 'all' && mType !== modelFilter) return false;

      if (priceFilter === 'priced' && item.price === null) return false;
      if (priceFilter === 'unpriced' && item.price !== null) return false;

      if (fitsRoomOnly) {
        const itemMaxPlan = Math.max(item.dimensions.width, item.dimensions.depth);
        const itemMinPlan = Math.min(item.dimensions.width, item.dimensions.depth);
        if (
          itemMaxPlan > maxRoomSpan - 0.08 ||
          itemMinPlan > minRoomSpan - 0.08 ||
          item.dimensions.height > roomHeight - 0.04
        ) {
          return false;
        }
      }

      if (maxWidthM !== null && item.dimensions.width > maxWidthM + 1e-4) {
        return false;
      }

      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.placementSurface.toLowerCase().includes(query) ||
        mType.includes(query)
      );
    });
  }, [
    search,
    selectedCategory,
    favoriteIds,
    modelFilter,
    priceFilter,
    fitsRoomOnly,
    maxWidthM,
    maxRoomSpan,
    minRoomSpan,
    roomHeight,
  ]);

  const handleToggleFavorite = (id: string) => {
    const next = toggleFavoriteCatalogId(id);
    void projectRepository.updatePreferences({ favoriteCatalogIds: next });
  };

  const handleAdd = (item: CatalogItem) => {
    const placed = addFurnitureFromCatalog(item.id);
    if (placed) {
      setRightPanelTab('inspector');
      pushToast(
        `Added ${item.name}`,
        'success',
        `Placed on ${SURFACE_BADGES[placed.surfaceType ?? item.placementSurface]}.`,
      );
      onItemAdded?.();
    }
  };

  const activeFilterCount =
    (modelFilter !== 'all' ? 1 : 0) +
    (priceFilter !== 'all' ? 1 : 0) +
    (fitsRoomOnly ? 1 : 0) +
    (maxWidthM !== null ? 1 : 0);

  return (
    <div className="flex h-full flex-col">
      {/* Header & Search */}
      <div className="shrink-0 space-y-2.5 border-b border-neutral-200/80 p-3.5 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Furniture Library
          </h2>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
              {filteredItems.length}/{SAMPLE_CATALOG.length}
            </span>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors',
                showFilters || activeFilterCount > 0
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80 dark:bg-neutral-800 dark:text-neutral-300',
              )}
              title="Dimension, Model Type & Price Filters"
              aria-label="Toggle catalog filters"
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bed, standing desk, GLB, TV..."
            aria-label="Search furniture catalog"
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50/80 py-1.5 pr-3 pl-8 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-emerald-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:bg-neutral-900"
          />
        </div>

        {/* Collapsible Dimension / Model Type / Price Filter Drawer */}
        {showFilters && (
          <div className="space-y-2 rounded-2xl border border-neutral-200/80 bg-neutral-50/90 p-2.5 text-[11px] dark:border-neutral-800 dark:bg-neutral-900/80">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-medium text-neutral-500">3D Format</span>
              <div className="flex gap-1">
                {(['all', 'glb', 'procedural'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModelFilter(m)}
                    className={cn(
                      'rounded-lg px-2 py-0.5 text-[10px] font-medium capitalize',
                      modelFilter === m
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'bg-white text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
                    )}
                  >
                    {m === 'glb' ? 'GLB' : m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-medium text-neutral-500">Price Data</span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'priced', label: 'Ref Price' },
                    { id: 'unpriced', label: 'Custom Quote' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriceFilter(p.id)}
                    className={cn(
                      'rounded-lg px-2 py-0.5 text-[10px] font-medium',
                      priceFilter === p.id
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'bg-white text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[10px] font-medium text-neutral-600 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={fitsRoomOnly}
                  onChange={(e) => setFitsRoomOnly(e.target.checked)}
                  className="accent-emerald-500"
                />
                Fits Current Room
              </label>

              <label className="flex items-center gap-1 text-[10px] text-neutral-500">
                <span>Max W (m)</span>
                <input
                  type="number"
                  min={0.3}
                  max={4}
                  step={0.1}
                  placeholder="Any"
                  value={maxWidthM ?? ''}
                  onChange={(e) => {
                    const v = Number.parseFloat(e.target.value);
                    setMaxWidthM(Number.isFinite(v) && v > 0 ? v : null);
                  }}
                  aria-label="Maximum item width in meters"
                  className="w-14 rounded-lg border border-neutral-200 bg-white px-1.5 py-0.5 text-right text-[10px] font-semibold text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
              </label>
            </div>
          </div>
        )}

        {/* Category & Favorites Filter Pills */}
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              selectedCategory === 'all'
                ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70 dark:bg-neutral-800/80 dark:text-neutral-300 dark:hover:bg-neutral-800',
            )}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('favorites')}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              selectedCategory === 'favorites'
                ? 'bg-rose-600 text-white'
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70 dark:bg-neutral-800/80 dark:text-neutral-300',
            )}
          >
            <Heart className="h-2.5 w-2.5" />
            Favorites ({favoriteIds.length})
          </button>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                selectedCategory === cat
                  ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70 dark:bg-neutral-800/80 dark:text-neutral-300 dark:hover:bg-neutral-800',
              )}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* Provenance & Scale Integrity Banner */}
      <div className="mx-3.5 mt-2.5 flex items-start gap-2 rounded-xl border border-neutral-200/80 bg-neutral-50/90 px-2.5 py-1.5 text-[10px] text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/70 dark:text-neutral-400">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
        <span>
          Exact <strong>1:1 metric scale</strong> (CC0 GLB &amp; Procedural). Enter store quotes in
          the Budget tab.
        </span>
      </div>

      {/* Scrollable Item Grid */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-200 p-6 text-center text-xs text-neutral-400 dark:border-neutral-800">
            No matching furniture found.
          </div>
        ) : (
          filteredItems.map((item) => {
            const isFav = favoriteIds.includes(item.id);
            const isGlb = item.modelType === 'glb';
            return (
              <div
                key={item.id}
                className="group flex items-center gap-2.5 rounded-2xl border border-neutral-200/85 bg-white p-2 transition-all hover:border-emerald-300 hover:shadow-xs dark:border-neutral-800 dark:bg-neutral-900/80 dark:hover:border-emerald-700"
              >
                {/* Static SVG Product Thumbnail */}
                <button
                  type="button"
                  onClick={() => setDetailItem(item)}
                  className="relative flex h-13 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral-100/90 dark:bg-neutral-800"
                  title={`Inspect ${item.name} details`}
                >
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Box className="h-5 w-5" style={{ color: item.defaultColor }} />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      className="truncate text-left text-xs font-semibold text-neutral-800 hover:text-emerald-600 dark:text-neutral-100 dark:hover:text-emerald-400"
                    >
                      {item.name}
                    </button>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                    {formatDimensions(
                      item.dimensions.width,
                      item.dimensions.depth,
                      item.dimensions.height,
                      unit,
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {SURFACE_BADGES[item.placementSurface]}
                    </span>
                    {isGlb ? (
                      <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[9px] font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                        GLB
                      </span>
                    ) : (
                      <span className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[9px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        Simulated
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleAdd(item)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-100 text-neutral-700 transition-colors hover:bg-emerald-400 hover:text-neutral-950 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-emerald-400 dark:hover:text-neutral-950"
                    title={`Add ${item.name} to room`}
                    aria-label={`Add ${item.name}`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(item.id)}
                      className={cn(
                        'rounded-md p-1 transition-colors',
                        isFav
                          ? 'text-rose-500'
                          : 'text-neutral-300 hover:text-rose-400 dark:text-neutral-600',
                      )}
                      title={isFav ? 'Remove from saved' : 'Save to favorites'}
                      aria-label={`Favorite ${item.name}`}
                    >
                      <Heart className={cn('h-3 w-3', isFav && 'fill-current')} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      className="rounded-md p-1 text-neutral-300 hover:text-neutral-600 dark:text-neutral-600 dark:hover:text-neutral-300"
                      title="Product specifications & license"
                      aria-label={`Details for ${item.name}`}
                    >
                      <Info className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Product Details Modal */}
      {detailItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="catalog-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {detailItem.thumbnailUrl && (
                  <img
                    src={detailItem.thumbnailUrl}
                    alt={detailItem.name}
                    className="h-14 w-16 rounded-2xl border border-neutral-200/80 object-cover dark:border-neutral-800"
                  />
                )}
                <div>
                  <h3 id="catalog-detail-title" className="text-sm font-bold text-neutral-900 dark:text-white">
                    {detailItem.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {CATEGORY_LABELS[detailItem.category]}
                    </span>
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-mono uppercase text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                      {detailItem.modelType ?? 'procedural'}
                    </span>
                    {detailItem.isSimulated && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Simulated Model
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded-full p-1 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                aria-label="Close product details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              {detailItem.description}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-neutral-50 p-3 text-[11px] dark:bg-neutral-800/60">
              <div>
                <div className="text-[9px] uppercase text-neutral-400">Dimensions (W × D × H)</div>
                <div className="font-mono font-semibold text-neutral-800 dark:text-neutral-100">
                  {formatLength(detailItem.dimensions.width, unit)} ×{' '}
                  {formatLength(detailItem.dimensions.depth, unit)} ×{' '}
                  {formatLength(detailItem.dimensions.height, unit)}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-neutral-400">Placement Surface</div>
                <div className="font-semibold text-neutral-800 dark:text-neutral-100">
                  {SURFACE_BADGES[detailItem.placementSurface]}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-neutral-400">Resize Policy</div>
                <div className="font-medium text-neutral-700 dark:text-neutral-200">
                  {detailItem.allowResize ? 'Customizable Scale' : 'Fixed Commercial Scale'}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-neutral-400">Reference Price</div>
                <div className="font-mono font-semibold text-neutral-800 dark:text-neutral-100">
                  {detailItem.price !== null
                    ? formatCurrencyAmount(detailItem.price, detailItem.currency)
                    : 'Not set (Custom quote)'}
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-1 text-[10px] text-neutral-500 dark:text-neutral-400">
              <div>
                <strong>Finishes:</strong>{' '}
                <span className="inline-flex items-center gap-1 align-middle">
                  {detailItem.allowedColors.map((hex) => (
                    <span
                      key={hex}
                      className="inline-block h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </div>
              <div>
                <strong>Asset Source:</strong> {detailItem.source}
              </div>
              <div>
                <strong>License:</strong> {detailItem.license}
                {detailItem.attribution ? ` · ${detailItem.attribution}` : ''}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleToggleFavorite(detailItem.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200"
              >
                <Heart
                  className={cn(
                    'h-3.5 w-3.5',
                    favoriteIds.includes(detailItem.id) && 'fill-rose-500 text-rose-500',
                  )}
                />
                {favoriteIds.includes(detailItem.id) ? 'Favorited' : 'Favorite'}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleAdd(detailItem);
                  setDetailItem(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-4 py-2 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
              >
                <Check className="h-3.5 w-3.5" />
                Add to Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
