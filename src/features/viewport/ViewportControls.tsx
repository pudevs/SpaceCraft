import { useState } from 'react';
import {
  AlertCircle,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  Grid3X3,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  Move,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Scan,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import type { RotationSnapAngle, SnapGridSize } from '@/types/scene';
import { metersToUnit, unitToMeters } from '@/utils/units';
import { cn } from '@/utils/cn';

const GRID_SIZES: ReadonlyArray<{ value: SnapGridSize; label: string }> = [
  { value: 0.01, label: '1 cm' },
  { value: 0.05, label: '5 cm' },
  { value: 0.1, label: '10 cm' },
  { value: 0.25, label: '25 cm' },
  { value: 0.5, label: '50 cm' },
];

const ROTATION_SNAPS: ReadonlyArray<{ value: RotationSnapAngle; label: string }> = [
  { value: 0, label: 'Free' },
  { value: 15, label: '15°' },
  { value: 45, label: '45°' },
  { value: 90, label: '90°' },
];

export function ViewportControls() {
  const [snapPopoverOpen, setSnapPopoverOpen] = useState(false);

  const viewMode = useSceneStore((s) => s.camera.viewMode);
  const projection = useSceneStore((s) => s.camera.projection);
  const selectedId = useSceneStore((s) => s.selectedFurnitureId);
  const furniture = useSceneStore((s) => s.furniture);
  const setViewMode = useSceneStore((s) => s.setViewMode);
  const setProjection = useSceneStore((s) => s.setProjection);
  const setCameraPreset = useSceneStore((s) => s.setCameraPreset);

  const unit = useEditorStore((s) => s.unit);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const wallCutaway = useEditorStore((s) => s.wallCutaway);
  const toggleWallCutaway = useEditorStore((s) => s.toggleWallCutaway);
  const showGrid = useEditorStore((s) => s.showGrid);
  const toggleShowGrid = useEditorStore((s) => s.toggleShowGrid);
  const showDimensions = useEditorStore((s) => s.showDimensions);
  const toggleShowDimensions = useEditorStore((s) => s.toggleShowDimensions);
  const zoomPercent = useEditorStore((s) => s.zoomPercent);
  const dispatchCameraCommand = useEditorStore((s) => s.dispatchCameraCommand);

  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const toggleSnapEnabled = useEditorStore((s) => s.toggleSnapEnabled);
  const gridSnapSize = useEditorStore((s) => s.gridSnapSize);
  const setGridSnapSize = useEditorStore((s) => s.setGridSnapSize);
  const wallSnapEnabled = useEditorStore((s) => s.wallSnapEnabled);
  const setWallSnapEnabled = useEditorStore((s) => s.setWallSnapEnabled);
  const wallSnapOffset = useEditorStore((s) => s.wallSnapOffset);
  const setWallSnapOffset = useEditorStore((s) => s.setWallSnapOffset);
  const objectSnapEnabled = useEditorStore((s) => s.objectSnapEnabled);
  const setObjectSnapEnabled = useEditorStore((s) => s.setObjectSnapEnabled);
  const rotationSnapAngle = useEditorStore((s) => s.rotationSnapAngle);
  const setRotationSnapAngle = useEditorStore((s) => s.setRotationSnapAngle);

  const measurements = useEditorStore((s) => s.measurements);
  const pendingMeasureStart = useEditorStore((s) => s.pendingMeasureStart);
  const clearMeasurements = useEditorStore((s) => s.clearMeasurements);
  const dragPreview = useEditorStore((s) => s.dragPreview);

  const selectedItem = furniture.find((f) => f.id === selectedId);
  const selectedCatalog = selectedItem ? getCatalogItem(selectedItem.catalogId) : undefined;
  const canScaleSelected = !selectedItem || Boolean(selectedCatalog?.allowResize);

  return (
    <>
      {/* Top-center floating 2D / 3D toggle pill + live mode/validation banner */}
      <div className="pointer-events-none absolute top-3.5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <div
            className="pointer-events-auto flex items-center rounded-full border border-neutral-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/95"
            role="group"
            aria-label="Viewport dimension mode"
          >
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={cn(
                'rounded-full px-3.5 py-1 text-xs font-semibold transition-colors',
                viewMode === '2d'
                  ? 'bg-emerald-400 text-neutral-950 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
              )}
            >
              2D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={cn(
                'rounded-full px-3.5 py-1 text-xs font-semibold transition-colors',
                viewMode === '3d'
                  ? 'bg-emerald-400 text-neutral-950 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
              )}
            >
              3D
            </button>
          </div>

          {viewMode === '3d' && (
            <div className="pointer-events-auto hidden items-center rounded-full border border-neutral-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-md sm:flex dark:border-neutral-800 dark:bg-neutral-900/95">
              <button
                type="button"
                onClick={() => setProjection('perspective')}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                  projection === 'perspective'
                    ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                    : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400',
                )}
                title="Perspective Camera"
              >
                Persp
              </button>
              <button
                type="button"
                onClick={() => setProjection('orthographic')}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                  projection === 'orthographic'
                    ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                    : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400',
                )}
                title="Orthographic Isometric Camera"
              >
                Ortho
              </button>
            </div>
          )}
        </div>

        {/* Contextual Measure Tool hint bar */}
        {activeTool === 'measure' && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-emerald-300/80 bg-white/95 px-3 py-1 text-[11px] font-medium text-neutral-700 shadow-sm backdrop-blur-md dark:border-emerald-800 dark:bg-neutral-900/95 dark:text-neutral-200">
            <Ruler className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              {pendingMeasureStart
                ? 'Click second point to complete measurement (Esc to cancel)'
                : 'Click any floor or wall point to start measuring'}
            </span>
            {measurements.length > 0 && (
              <button
                type="button"
                onClick={clearMeasurements}
                className="ml-1 inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-neutral-800 dark:text-neutral-300"
              >
                <Trash2 className="h-2.5 w-2.5" />
                Clear ({measurements.length})
              </button>
            )}
          </div>
        )}

        {/* Accessible Live Placement Feedback Pill (Icon + Severity Label + Message, never color alone) */}
        {dragPreview && dragPreview.severity !== 'valid' && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'pointer-events-none flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium shadow-sm backdrop-blur-md',
              dragPreview.severity === 'invalid'
                ? 'border-rose-300 bg-rose-50/95 text-rose-800 dark:border-rose-800 dark:bg-rose-950/90 dark:text-rose-200'
                : 'border-amber-300 bg-amber-50/95 text-amber-900 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-200',
            )}
          >
            {dragPreview.severity === 'invalid' ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <strong className="uppercase tracking-wide">
              {dragPreview.severity === 'invalid' ? 'Blocked:' : 'Caution:'}
            </strong>
            <span>{dragPreview.message}</span>
          </div>
        )}
      </div>

      {/* Floating Left Vertical Tool Rail (Desktop & Tablet) */}
      <div className="pointer-events-auto absolute top-1/2 left-3.5 z-20 hidden -translate-y-1/2 flex-col items-center gap-1 rounded-full border border-neutral-200/90 bg-white/95 p-1.5 shadow-sm backdrop-blur-md md:flex dark:border-neutral-800 dark:bg-neutral-900/95">
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            activeTool === 'select'
              ? 'bg-emerald-400 text-neutral-950 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title="Select Object (V)"
          aria-label="Select tool"
        >
          <MousePointer2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTool('move')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            activeTool === 'move'
              ? 'bg-emerald-400 text-neutral-950 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title="Move Object (G)"
          aria-label="Move tool"
        >
          <Move className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTool('rotate')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            activeTool === 'rotate'
              ? 'bg-emerald-400 text-neutral-950 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title="Rotate Object (R)"
          aria-label="Rotate tool"
        >
          <RotateCw className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={!canScaleSelected}
          onClick={() => setActiveTool('scale')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-35',
            activeTool === 'scale'
              ? 'bg-emerald-400 text-neutral-950 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title={
            canScaleSelected
              ? 'Scale Resizable Object (S)'
              : 'Selected item has fixed real-world commercial dimensions'
          }
          aria-label="Scale tool"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTool(activeTool === 'measure' ? 'move' : 'measure')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            activeTool === 'measure'
              ? 'bg-emerald-400 text-neutral-950 shadow-xs'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title="Measure Distance Tape (M)"
          aria-label="Measure tool"
        >
          <Ruler className="h-4 w-4" />
        </button>

        <div className="my-0.5 h-px w-5 bg-neutral-200 dark:bg-neutral-800" />

        {/* Snap toggle + settings trigger */}
        <div className="relative flex flex-col items-center">
          <button
            type="button"
            onClick={() => setSnapPopoverOpen((v) => !v)}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
              snapEnabled
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800'
                : 'text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800',
            )}
            title={`Snapping: ${snapEnabled ? 'ON' : 'OFF'} (Click to configure)`}
            aria-label="Configure snapping"
          >
            <Magnet className="h-4 w-4" />
          </button>

          {snapPopoverOpen && (
            <div className="absolute top-0 left-12 z-30 w-60 space-y-3 rounded-2xl border border-neutral-200/95 bg-white/98 p-3 text-xs shadow-xl backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/98">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                  Precision Snapping
                </span>
                <button
                  type="button"
                  onClick={toggleSnapEnabled}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors',
                    snapEnabled
                      ? 'bg-emerald-400 text-neutral-950'
                      : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
                  )}
                >
                  {snapEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-medium text-neutral-500">Grid Step</div>
                <div className="grid grid-cols-5 gap-1">
                  {GRID_SIZES.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setGridSnapSize(g.value)}
                      className={cn(
                        'rounded-lg py-1 text-[10px] font-medium transition-colors',
                        gridSnapSize === g.value
                          ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300',
                      )}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-medium text-neutral-500">Rotation Snap</div>
                <div className="grid grid-cols-4 gap-1">
                  {ROTATION_SNAPS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setRotationSnapAngle(r.value)}
                      className={cn(
                        'rounded-lg py-1 text-[10px] font-medium transition-colors',
                        rotationSnapAngle === r.value
                          ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300',
                      )}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-neutral-200/80 pt-2 dark:border-neutral-800">
                <label className="flex items-center justify-between text-[11px] text-neutral-700 dark:text-neutral-300">
                  <span>Snap to Walls</span>
                  <input
                    type="checkbox"
                    checked={wallSnapEnabled}
                    onChange={(e) => setWallSnapEnabled(e.target.checked)}
                    className="accent-emerald-500"
                  />
                </label>

                {wallSnapEnabled && (
                  <label className="flex items-center justify-between text-[10px] text-neutral-500">
                    <span>Wall Gap ({unit})</span>
                    <input
                      type="number"
                      min={0}
                      max={metersToUnit(0.5, unit)}
                      step={unit === 'cm' ? 1 : 0.01}
                      value={metersToUnit(wallSnapOffset, unit)}
                      onChange={(e) => {
                        const v = Number.parseFloat(e.target.value);
                        if (Number.isFinite(v)) {
                          setWallSnapOffset(unitToMeters(v, unit));
                        }
                      }}
                      className="w-16 rounded-md border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-right text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    />
                  </label>
                )}

                <label className="flex items-center justify-between text-[11px] text-neutral-700 dark:text-neutral-300">
                  <span>Align to Objects</span>
                  <input
                    type="checkbox"
                    checked={objectSnapEnabled}
                    onChange={(e) => setObjectSnapEnabled(e.target.checked)}
                    className="accent-emerald-500"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleWallCutaway}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            wallCutaway
              ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title={wallCutaway ? 'Auto Cutaway Walls: ON' : 'Auto Cutaway Walls: OFF (Show All)'}
          aria-label="Toggle automatic wall cutaway"
        >
          {wallCutaway ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={toggleShowGrid}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            showGrid
              ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white'
              : 'text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800',
          )}
          title="Toggle Floor Grid"
          aria-label="Toggle floor grid"
        >
          <Grid3X3 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={toggleShowDimensions}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            showDimensions
              ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white'
              : 'text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800',
          )}
          title="Toggle Room & Clearance Dimensions"
          aria-label="Toggle dimensions"
        >
          <Scan className="h-4 w-4" />
        </button>

        <div className="my-0.5 h-px w-5 bg-neutral-200 dark:bg-neutral-800" />

        <button
          type="button"
          disabled={!selectedId}
          onClick={() => dispatchCameraCommand('focusSelected')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-neutral-800"
          title="Focus Selected Object (F)"
          aria-label="Focus selected object"
        >
          <Crosshair className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('3d');
            setCameraPreset('isometric');
            dispatchCameraCommand('isometric');
          }}
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          title="Isometric 3D View"
          aria-label="Isometric camera view"
        >
          <Box className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => dispatchCameraCommand('reset')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          title="Reset Camera"
          aria-label="Reset camera"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom-Left Camera Navigation & Zoom Pad */}
      <div className="pointer-events-auto absolute bottom-4 left-3.5 z-20 hidden items-end gap-2 md:flex">
        <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-0.5 rounded-2xl border border-neutral-200/90 bg-white/95 p-1.5 shadow-sm backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/95">
          <div />
          <button
            type="button"
            onClick={() => dispatchCameraCommand('orbitUp')}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            title={viewMode === '3d' ? 'Tilt Camera Up' : 'Pan North'}
            aria-label="Camera up"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <div />

          <button
            type="button"
            onClick={() => dispatchCameraCommand('orbitLeft')}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            title={viewMode === '3d' ? 'Orbit Left' : 'Pan West'}
            aria-label="Camera left"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => dispatchCameraCommand('reset')}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:border-emerald-400 hover:text-emerald-700 dark:border-neutral-700 dark:text-neutral-200"
            title="Click to reset camera zoom & angle"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            onClick={() => dispatchCameraCommand('orbitRight')}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            title={viewMode === '3d' ? 'Orbit Right' : 'Pan East'}
            aria-label="Camera right"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <div />
          <button
            type="button"
            onClick={() => dispatchCameraCommand('orbitDown')}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            title={viewMode === '3d' ? 'Tilt Camera Down' : 'Pan South'}
            aria-label="Camera down"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <div />
        </div>

        {/* Compact Zoom In / Out stack */}
        <div className="flex flex-col gap-1 rounded-2xl border border-neutral-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/95">
          <button
            type="button"
            onClick={() => dispatchCameraCommand('zoomIn')}
            className="flex h-7 w-7 items-center justify-center rounded-xl text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            title="Zoom In"
            aria-label="Zoom in"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => dispatchCameraCommand('zoomOut')}
            className="flex h-7 w-7 items-center justify-center rounded-xl text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            title="Zoom Out"
            aria-label="Zoom out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </>
  );
}
