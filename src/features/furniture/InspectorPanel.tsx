import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  RotateCcw,
  RotateCw,
  Trash2,
  TriangleAlert,
  Unlock,
} from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';
import { validateFurniturePlacement } from '@/engine/collision/collisionEngine';
import {
  computeNearestObjectClearances,
  computeObjectWallClearances,
} from '@/engine/measurement/measurementEngine';
import { NumericInput } from '@/components/ui/NumericInput';
import { formatCurrencyAmount } from '@/engine/budget/budgetEngine';
import { degToRad, formatDimensions, formatLength, metersToUnit, radToDeg, unitToMeters } from '@/utils/units';
import { cn } from '@/utils/cn';

export function InspectorPanel() {
  const [confirmChildDelete, setConfirmChildDelete] = useState(false);

  const room = useSceneStore((s) => s.room);
  const furniture = useSceneStore((s) => s.furniture);
  const budgetCurrency = useSceneStore((s) => s.budget.currency);
  const selectedId = useSceneStore((s) => s.selectedFurnitureId);
  const selectFurniture = useSceneStore((s) => s.selectFurniture);
  const updateFurniture = useSceneStore((s) => s.updateFurniture);
  const resizeFurnitureDimensions = useSceneStore((s) => s.resizeFurnitureDimensions);
  const rotateFurnitureBy = useSceneStore((s) => s.rotateFurnitureBy);
  const toggleFurnitureLock = useSceneStore((s) => s.toggleFurnitureLock);
  const toggleFurnitureVisibility = useSceneStore((s) => s.toggleFurnitureVisibility);
  const duplicateFurniture = useSceneStore((s) => s.duplicateFurniture);
  const removeFurniture = useSceneStore((s) => s.removeFurniture);
  const beginHistoryBatch = useSceneStore((s) => s.beginHistoryBatch);
  const commitHistoryBatch = useSceneStore((s) => s.commitHistoryBatch);

  const unit = useEditorStore((s) => s.unit);
  const pushToast = useEditorStore((s) => s.pushToast);

  const selected = furniture.find((f) => f.id === selectedId) ?? null;

  const validation = useMemo(() => {
    if (!selected) return null;
    return validateFurniturePlacement({
      candidate: selected,
      furniture,
      room,
      getCatalogItem,
    });
  }, [selected, furniture, room]);

  const wallClearances = useMemo(() => {
    if (!selected || selected.surfaceType === 'wall') return null;
    return computeObjectWallClearances(selected, room, getCatalogItem);
  }, [selected, room]);

  const nearestClearances = useMemo(() => {
    if (!selected || selected.surfaceType === 'wall' || selected.surfaceType === 'rug') return [];
    return computeNearestObjectClearances(selected, furniture, getCatalogItem, 2);
  }, [selected, furniture]);

  if (!selected) {
    return (
      <div className="space-y-3 p-3.5">
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/70 p-4 text-center dark:border-neutral-800 dark:bg-neutral-900/50">
          <p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
            No Object Selected
          </p>
          <p className="mt-1 text-[11px] text-neutral-400">
            Click any piece of furniture in the viewport or choose from the room inventory below.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            In This Room ({furniture.length})
          </h3>
          {furniture.length === 0 ? (
            <p className="text-xs text-neutral-400">Room is empty. Add items from the Catalog.</p>
          ) : (
            <div className="space-y-1">
              {furniture.map((item) => {
                const isHidden = item.visible === false;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center justify-between gap-1 rounded-xl border border-neutral-200/80 bg-white px-2.5 py-1.5 text-xs transition-colors hover:border-emerald-300 dark:border-neutral-800 dark:bg-neutral-900/80 dark:hover:border-emerald-700',
                      isHidden && 'opacity-55',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => selectFurniture(item.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left font-medium text-neutral-800 dark:text-neutral-100"
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleFurnitureLock(item.id)}
                        className={cn(
                          'rounded-md p-1 transition-colors',
                          item.locked
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200',
                        )}
                        title={item.locked ? 'Unlock object' : 'Lock object'}
                        aria-label={item.locked ? `Unlock ${item.name}` : `Lock ${item.name}`}
                      >
                        {item.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFurnitureVisibility(item.id)}
                        className="rounded-md p-1 text-neutral-400 transition-colors hover:text-neutral-700 dark:hover:text-neutral-200"
                        title={isHidden ? 'Show object' : 'Hide object'}
                        aria-label={isHidden ? `Show ${item.name}` : `Hide ${item.name}`}
                      >
                        {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  const catalogItem = getCatalogItem(selected.catalogId);
  const baseDims = catalogItem?.dimensions ?? { width: 0.8, depth: 0.8, height: 0.8 };
  const effectiveDims = getScaledDimensions(baseDims, selected.scale);
  const step = unit === 'cm' ? 5 : 0.05;
  const rotationDegrees = radToDeg(selected.rotationY);
  const isLocked = Boolean(selected.locked);
  const isHidden = selected.visible === false;
  const parentObj = selected.parentId ? furniture.find((f) => f.id === selected.parentId) : null;
  const supportedChildren = furniture.filter((f) => f.parentId === selected.id);

  return (
    <div className="space-y-4 p-3.5">
      {/* Selected Header, Editable Label & Lock / Hide Controls */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={selected.name}
            onChange={(e) => updateFurniture(selected.id, { name: e.target.value.slice(0, 80) })}
            aria-label="Furniture name"
            className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-neutral-50/80 px-2.5 py-1.5 text-xs font-semibold text-neutral-800 focus:border-emerald-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
          />
          <button
            type="button"
            onClick={() => toggleFurnitureLock(selected.id)}
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors',
              isLocked
                ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                : 'border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300',
            )}
            title={isLocked ? 'Unlock object transforms' : 'Lock object position & size'}
            aria-label={isLocked ? 'Unlock object' : 'Lock object'}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => toggleFurnitureVisibility(selected.id)}
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors',
              isHidden
                ? 'border-neutral-300 bg-neutral-200 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                : 'border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300',
            )}
            title={isHidden ? 'Show object in viewport' : 'Hide object in viewport'}
            aria-label={isHidden ? 'Show object' : 'Hide object'}
          >
            {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-mono text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
            {formatDimensions(effectiveDims.width, effectiveDims.depth, effectiveDims.height, unit)}
          </span>
          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-medium capitalize text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            {selected.surfaceType ?? 'floor'}
            {selected.hostWall ? ` (${selected.hostWall})` : ''}
          </span>
          {catalogItem?.isSimulated && (
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Simulated
            </span>
          )}
        </div>

        {isLocked && (
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Object is locked. Unlock above to move, rotate, resize, or delete.</span>
          </div>
        )}

        {/* Contextual Placement Validation Status (Valid / Warning / Invalid) */}
        {validation && (
          <div
            className={cn(
              'space-y-1 rounded-xl border px-2.5 py-2 text-[11px]',
              validation.severity === 'valid' &&
                'border-emerald-200/80 bg-emerald-50/60 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300',
              validation.severity === 'warning' &&
                'border-amber-200 bg-amber-50/80 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200',
              validation.severity === 'invalid' &&
                'border-rose-200 bg-rose-50/80 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200',
            )}
          >
            {validation.severity === 'valid' ? (
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>Valid placement — clear of walls, doors, and collisions.</span>
              </div>
            ) : (
              validation.issues.map((issue, idx) => (
                <div key={`${issue.code}-${idx}`} className="flex items-start gap-1.5">
                  {issue.severity === 'invalid' ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                  ) : (
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  )}
                  <span>{issue.message}</span>
                </div>
              ))
            )}
          </div>
        )}

        {(parentObj || supportedChildren.length > 0) && (
          <div className="space-y-1 rounded-xl border border-neutral-200/80 bg-neutral-50/80 px-2.5 py-2 text-[11px] text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-300">
            {parentObj && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-neutral-500">
                  <Layers className="h-3 w-3 text-emerald-500" />
                  Supported by:
                </span>
                <button
                  type="button"
                  onClick={() => selectFurniture(parentObj.id)}
                  className="truncate font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  {parentObj.name}
                </button>
              </div>
            )}
            {supportedChildren.length > 0 && (
              <div>
                <span className="text-neutral-500">
                  Supporting {supportedChildren.length} item{supportedChildren.length > 1 ? 's' : ''}:{' '}
                </span>
                <span className="font-medium">
                  {supportedChildren.map((c) => c.name).join(', ')}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Exact Position Coordinates (X, Y, Z) */}
      <section className="space-y-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Position ({unit})
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { idx: 0, label: 'X (W/E)' },
              { idx: 1, label: 'Y (Elev)' },
              { idx: 2, label: 'Z (N/S)' },
            ] as const
          ).map(({ idx, label }) => (
            <label key={label} className="space-y-1">
              <span className="text-[10px] text-neutral-500">{label}</span>
              <NumericInput
                disabled={isLocked}
                step={step}
                value={metersToUnit(selected.position[idx], unit)}
                onCommit={(v) => {
                  const nextPos: [number, number, number] = [
                    selected.position[0],
                    selected.position[1],
                    selected.position[2],
                  ];
                  nextPos[idx] = unitToMeters(v, unit);
                  updateFurniture(selected.id, { position: nextPos });
                }}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50/80 px-2 py-1.5 text-xs font-medium text-neutral-800 focus:border-emerald-400 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Rotation */}
      <section className="space-y-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Rotation (°)
          </h3>
          <NumericInput
            disabled={isLocked || selected.surfaceType === 'wall'}
            min={0}
            max={359}
            step={1}
            value={rotationDegrees}
            onCommit={(deg) => {
              updateFurniture(selected.id, { rotationY: degToRad(deg) });
            }}
            aria-label="Exact rotation degrees"
            className="w-18 rounded-lg border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-right font-mono text-xs font-semibold text-neutral-800 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            disabled={isLocked || selected.surfaceType === 'wall'}
            onClick={() => rotateFurnitureBy(selected.id, -Math.PI / 2)}
            className="flex items-center justify-center gap-1 rounded-xl border border-neutral-200 bg-white py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <RotateCcw className="h-3 w-3" /> 90°
          </button>
          <button
            type="button"
            disabled={isLocked || selected.surfaceType === 'wall'}
            onClick={() => rotateFurnitureBy(selected.id, -Math.PI / 12)}
            className="rounded-xl border border-neutral-200 bg-white py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            -15°
          </button>
          <button
            type="button"
            disabled={isLocked || selected.surfaceType === 'wall'}
            onClick={() => rotateFurnitureBy(selected.id, Math.PI / 12)}
            className="rounded-xl border border-neutral-200 bg-white py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            +15°
          </button>
          <button
            type="button"
            disabled={isLocked || selected.surfaceType === 'wall'}
            onClick={() => rotateFurnitureBy(selected.id, Math.PI / 2)}
            className="flex items-center justify-center gap-1 rounded-xl border border-neutral-200 bg-white py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <RotateCw className="h-3 w-3" /> 90°
          </button>
        </div>

        <input
          type="range"
          disabled={isLocked || selected.surfaceType === 'wall'}
          min={0}
          max={359}
          step={1}
          value={rotationDegrees}
          onPointerDown={() => beginHistoryBatch()}
          onPointerUp={() => commitHistoryBatch()}
          onBlur={() => commitHistoryBatch()}
          onChange={(e) =>
            updateFurniture(selected.id, { rotationY: degToRad(Number(e.target.value)) })
          }
          aria-label="Rotation angle slider"
          className="w-full accent-emerald-500 disabled:opacity-45"
        />
      </section>

      {/* Exact Dimensions (Respects commercial allowResize rule) */}
      <section className="space-y-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Dimensions ({unit})
          </h3>
          {catalogItem?.allowResize && (
            <button
              type="button"
              disabled={isLocked}
              onClick={() => updateFurniture(selected.id, { scale: [1, 1, 1] })}
              className="text-[10px] font-medium text-emerald-600 hover:underline disabled:opacity-45 dark:text-emerald-400"
            >
              Reset 100%
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { key: 'width', label: 'Width' },
              { key: 'depth', label: 'Depth' },
              { key: 'height', label: 'Height' },
            ] as const
          ).map(({ key, label }) => (
            <label key={key} className="space-y-1">
              <span className="text-[10px] text-neutral-500">{label}</span>
              <NumericInput
                disabled={isLocked || !catalogItem?.allowResize}
                step={step}
                min={metersToUnit(baseDims[key] * 0.4, unit)}
                max={metersToUnit(baseDims[key] * 2.5, unit)}
                value={metersToUnit(effectiveDims[key], unit)}
                onCommit={(v) => {
                  if (v <= 0) return;
                  resizeFurnitureDimensions(selected.id, { [key]: unitToMeters(v, unit) });
                }}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50/80 px-2 py-1.5 text-xs font-medium text-neutral-800 focus:border-emerald-400 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
          ))}
        </div>

        {!catalogItem?.allowResize && (
          <div className="flex items-start gap-2 rounded-xl bg-neutral-100/80 p-2 text-[10px] text-neutral-500 dark:bg-neutral-800/70 dark:text-neutral-400">
            <Lock className="mt-0.5 h-3 w-3 shrink-0 text-neutral-400" />
            <span>Fixed commercial dimensions locked to guarantee accurate fit validation.</span>
          </div>
        )}
      </section>

      {/* Color Finish */}
      <section className="space-y-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Finish Color
          </h3>
          <input
            type="color"
            disabled={isLocked}
            value={selected.color}
            onChange={(e) =>
              updateFurniture(selected.id, { color: e.target.value.toUpperCase() })
            }
            className="h-5 w-7 cursor-pointer rounded-md border border-neutral-200 bg-transparent disabled:opacity-45 dark:border-neutral-700"
            aria-label="Custom furniture color"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(catalogItem?.allowedColors ?? [selected.color]).map((hex) => (
            <button
              key={hex}
              type="button"
              disabled={isLocked}
              onClick={() => updateFurniture(selected.id, { color: hex })}
              className={cn(
                'h-6 w-6 rounded-full border transition-transform hover:scale-105 disabled:opacity-45',
                selected.color.toUpperCase() === hex.toUpperCase()
                  ? 'border-emerald-500 ring-2 ring-emerald-400/40'
                  : 'border-black/15',
              )}
              style={{ backgroundColor: hex }}
              aria-label={`Select color ${hex}`}
            />
          ))}
        </div>
      </section>

      {/* Wall & Neighbor Spatial Clearances */}
      {wallClearances && (
        <section className="space-y-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Wall & Spacing Clearances
          </h3>
          <div className="grid grid-cols-4 gap-1 text-center">
            {(['north', 'east', 'south', 'west'] as const).map((w) => (
              <div
                key={w}
                className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 px-1.5 py-1 dark:border-neutral-800 dark:bg-neutral-900/60"
              >
                <div className="text-[9px] font-medium uppercase text-neutral-400">{w}</div>
                <div className="font-mono text-[11px] font-semibold text-neutral-800 dark:text-neutral-100">
                  {formatLength(wallClearances[w].distance, unit)}
                </div>
              </div>
            ))}
          </div>

          {nearestClearances.length > 0 && (
            <div className="space-y-1 rounded-xl bg-neutral-100/70 p-2 text-[10px] dark:bg-neutral-900/70">
              {nearestClearances.map((nc) => (
                <div key={nc.neighborId} className="flex items-center justify-between gap-2">
                  <span className="truncate text-neutral-600 dark:text-neutral-300">
                    To {nc.neighborName}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-neutral-800 dark:text-neutral-100">
                    {formatLength(nc.distance, unit)}
                  </span>
                </div>
              ))}
              <p className="pt-0.5 text-[9px] leading-snug text-neutral-400">
                Estimated local gap between bounding footprints only — not a full corridor or building safety check.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Price & Ownership Status */}
      <section className="space-y-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Budget &amp; Ownership
          </h3>
          <div className="flex rounded-lg bg-neutral-100 p-0.5 text-[10px] font-semibold dark:bg-neutral-800">
            <button
              type="button"
              onClick={() => updateFurniture(selected.id, { ownershipStatus: 'planned' })}
              className={cn(
                'rounded-md px-2 py-0.5 transition-colors',
                (selected.ownershipStatus ?? 'planned') === 'planned'
                  ? 'bg-white text-neutral-900 shadow-2xs dark:bg-neutral-700 dark:text-white'
                  : 'text-neutral-500 dark:text-neutral-400',
              )}
            >
              To Buy
            </button>
            <button
              type="button"
              onClick={() => updateFurniture(selected.id, { ownershipStatus: 'owned' })}
              className={cn(
                'rounded-md px-2 py-0.5 transition-colors',
                selected.ownershipStatus === 'owned'
                  ? 'bg-emerald-400 text-neutral-950 shadow-2xs'
                  : 'text-neutral-500 dark:text-neutral-400',
              )}
            >
              Owned
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[11px] text-neutral-500">
            Unit Price ({budgetCurrency})
          </span>
          <input
            type="number"
            min={0}
            step={budgetCurrency === 'VND' ? 50000 : 10}
            placeholder="Unknown price"
            value={selected.customPrice ?? catalogItem?.price ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (!raw) {
                updateFurniture(selected.id, { customPrice: null });
                return;
              }
              const parsed = Number(raw);
              if (Number.isFinite(parsed) && parsed >= 0) {
                updateFurniture(selected.id, { customPrice: parsed });
              }
            }}
            aria-label="Unit price override"
            className="w-32 rounded-xl border border-neutral-200 bg-neutral-50/80 px-2.5 py-1 text-right font-mono text-xs font-semibold text-neutral-800 focus:border-emerald-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
          />
        </label>
      </section>

      {/* Provenance Info */}
      {catalogItem && (
        <section className="space-y-1 border-t border-neutral-200/80 pt-3 text-[10px] text-neutral-400 dark:border-neutral-800">
          <div>Source: {catalogItem.source}</div>
          <div>License: {catalogItem.license}</div>
          <div>
            Price:{' '}
            {selected.customPrice != null
              ? `${formatCurrencyAmount(selected.customPrice, budgetCurrency)} (User estimate)`
              : catalogItem.price != null
                ? `${formatCurrencyAmount(catalogItem.price, catalogItem.currency)} (${catalogItem.priceSource ?? 'Reference'})`
                : 'Unknown price (enter quote above)'}
          </div>
        </section>
      )}

      {/* Actions + Explicit Child-Handling Prompt when Deleting Supporting Parent */}
      {confirmChildDelete && supportedChildren.length > 0 ? (
        <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/40">
          <p className="font-medium text-rose-800 dark:text-rose-200">
            {selected.name} supports {supportedChildren.length} item{supportedChildren.length > 1 ? 's' : ''}. How should they be handled?
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                removeFurniture(selected.id, 'detach-to-floor');
                setConfirmChildDelete(false);
                pushToast(`Removed ${selected.name}`, 'info', 'Placed supported items on the floor.');
              }}
              className="rounded-xl border border-neutral-200 bg-white py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              Keep on Floor
            </button>
            <button
              type="button"
              onClick={() => {
                removeFurniture(selected.id, 'delete-children');
                setConfirmChildDelete(false);
                pushToast(`Removed ${selected.name} & supported items`, 'info');
              }}
              className="rounded-xl bg-rose-600 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              Delete All
            </button>
          </div>
          <button
            type="button"
            onClick={() => setConfirmChildDelete(false)}
            className="w-full text-center text-[11px] text-neutral-500 hover:underline"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 border-t border-neutral-200/80 pt-3.5 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => {
              const dup = duplicateFurniture(selected.id);
              if (dup) pushToast(`Duplicated ${selected.name}`, 'info');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <Copy className="h-3.5 w-3.5" />
            Duplicate
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => {
              if (supportedChildren.length > 0) {
                setConfirmChildDelete(true);
                return;
              }
              const name = selected.name;
              removeFurniture(selected.id, 'detach-to-floor');
              pushToast(`Removed ${name}`, 'info');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-medium text-rose-600 hover:bg-rose-100 disabled:opacity-45 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-950/70"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
