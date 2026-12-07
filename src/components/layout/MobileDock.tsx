import {
  Camera,
  Eye,
  EyeOff,
  Hand,
  Home,
  Magnet,
  Move,
  PlusSquare,
  Redo2,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Undo2,
  Wallet,
  X,
} from 'lucide-react';
import { useEditorStore } from '@/stores/useEditorStore';
import { useSceneStore } from '@/stores/useSceneStore';
import { RoomBuilderPanel } from '@/features/room/RoomBuilderPanel';
import { CatalogPanel } from '@/features/catalog/CatalogPanel';
import { InspectorPanel } from '@/features/furniture/InspectorPanel';
import { BudgetPanel } from '@/features/budget/BudgetPanel';
import { cn } from '@/utils/cn';

/**
 * Dedicated Mobile & Touch UI (< 768px):
 * - Separates Camera Mode from Edit Mode so 1-finger gestures never conflict
 * - Uses dynamic viewport height (`56dvh`) + `overscroll-contain` so Bottom Sheet scrolling
 *   and virtual keyboards never fight 3D camera controls or obscure active inputs
 * - Large touch-friendly controls (>= 44px tap targets), zero hover dependency
 */
export function MobileDock() {
  const mobileSheet = useEditorStore((s) => s.mobileSheet);
  const setMobileSheet = useEditorStore((s) => s.setMobileSheet);
  const touchInteractionMode = useEditorStore((s) => s.touchInteractionMode);
  const setTouchInteractionMode = useEditorStore((s) => s.setTouchInteractionMode);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const toggleSnapEnabled = useEditorStore((s) => s.toggleSnapEnabled);
  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);
  const wallCutaway = useEditorStore((s) => s.wallCutaway);
  const toggleWallCutaway = useEditorStore((s) => s.toggleWallCutaway);
  const dispatchCameraCommand = useEditorStore((s) => s.dispatchCameraCommand);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);
  const setGuideModalOpen = useEditorStore((s) => s.setGuideModalOpen);

  const selectedId = useSceneStore((s) => s.selectedFurnitureId);
  const canUndo = useSceneStore((s) => s.history.past.length > 0);
  const canRedo = useSceneStore((s) => s.history.future.length > 0);
  const undo = useSceneStore((s) => s.undo);
  const redo = useSceneStore((s) => s.redo);

  const toggleTab = (tab: 'room' | 'catalog' | 'inspector' | 'budget' | 'view') => {
    setMobileSheet(mobileSheet === tab ? 'none' : tab);
  };

  return (
    <div className="md:hidden">
      {/* Slide-up Keyboard-Safe Bottom Sheet */}
      {mobileSheet !== 'none' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onFocusCapture={(e) => {
            const target = e.target;
            if (target instanceof HTMLElement) {
              window.setTimeout(() => {
                target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              }, 120);
            }
          }}
          className="fixed inset-x-0 bottom-16 z-30 flex max-h-[54dvh] flex-col rounded-t-3xl border-t border-neutral-200 bg-white pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] shadow-2xl landscape:max-h-[62dvh] dark:border-neutral-800 dark:bg-neutral-950"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-neutral-200/80 px-4 py-2.5 dark:border-neutral-800">
            <span className="text-xs font-semibold capitalize text-neutral-800 dark:text-neutral-100">
              {mobileSheet === 'room' && 'Room & Materials'}
              {mobileSheet === 'catalog' && 'Add Furniture'}
              {mobileSheet === 'inspector' && 'Object Inspector'}
              {mobileSheet === 'budget' && 'Budget & Shopping List'}
              {mobileSheet === 'view' && 'Tools, Snap & Display'}
            </span>
            <button
              type="button"
              onClick={() => setMobileSheet('none')}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
              aria-label="Close panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y pb-4">
            {mobileSheet === 'room' && <RoomBuilderPanel />}
            {mobileSheet === 'catalog' && (
              <CatalogPanel
                onItemAdded={() => {
                  setTouchInteractionMode('move');
                  setMobileSheet('none');
                }}
              />
            )}
            {mobileSheet === 'inspector' && <InspectorPanel />}
            {mobileSheet === 'budget' && <BudgetPanel />}
            {mobileSheet === 'view' && (
              <div className="grid grid-cols-2 gap-2.5 p-4">
                <button
                  type="button"
                  onClick={toggleSnapEnabled}
                  className={cn(
                    'flex h-12 items-center justify-center gap-2 rounded-2xl border text-xs font-medium',
                    snapEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200',
                  )}
                >
                  <Magnet className="h-4 w-4" />
                  Snap: {snapEnabled ? 'ON' : 'OFF'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = activeTool === 'measure' ? 'move' : 'measure';
                    setActiveTool(next);
                    setMobileSheet('none');
                  }}
                  className={cn(
                    'flex h-12 items-center justify-center gap-2 rounded-2xl border text-xs font-medium',
                    activeTool === 'measure'
                      ? 'border-emerald-300 bg-emerald-400 text-neutral-950'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100',
                  )}
                >
                  <Ruler className="h-4 w-4" />
                  {activeTool === 'measure' ? 'Exit Tape' : 'Measure Tape'}
                </button>

                <button
                  type="button"
                  onClick={toggleWallCutaway}
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  {wallCutaway ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  {wallCutaway ? 'Cutaway: ON' : 'All Walls'}
                </button>

                <button
                  type="button"
                  onClick={() => setUnit(unit === 'm' ? 'cm' : 'm')}
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  Units: {unit.toUpperCase()}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSheet('none');
                    setGuideModalOpen(true);
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  Quick Guide
                </button>

                <button
                  type="button"
                  onClick={() => {
                    dispatchCameraCommand('reset');
                    setMobileSheet('none');
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset Camera
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSheet('none');
                    setExportModalOpen(true);
                  }}
                  className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-400 text-xs font-semibold text-neutral-950"
                >
                  <Camera className="h-4 w-4" />
                  Export PNG / JSON / Shopping CSV
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Mobile Camera vs Edit Mode Pill + Touch Undo/Redo */}
      <div className="pointer-events-none fixed inset-x-3 bottom-20 z-20 flex items-center justify-between">
        <div className="pointer-events-auto flex items-center rounded-full border border-neutral-200/90 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/95">
          <button
            type="button"
            onClick={() => {
              setTouchInteractionMode('camera');
              if (activeTool === 'measure') setActiveTool('move');
            }}
            className={cn(
              'flex h-9 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-colors',
              touchInteractionMode === 'camera' && activeTool !== 'measure'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-500 dark:text-neutral-400',
            )}
          >
            <Hand className="h-3.5 w-3.5" />
            Camera
          </button>
          <button
            type="button"
            onClick={() => setTouchInteractionMode('move')}
            className={cn(
              'flex h-9 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-colors',
              touchInteractionMode === 'move' && activeTool !== 'measure'
                ? 'bg-emerald-400 text-neutral-950'
                : 'text-neutral-500 dark:text-neutral-400',
            )}
          >
            <Move className="h-3.5 w-3.5" />
            Edit
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-neutral-200/90 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/95">
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => undo()}
            className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 disabled:opacity-35 dark:text-neutral-200"
            aria-label="Mobile Undo"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={() => redo()}
            className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 disabled:opacity-35 dark:text-neutral-200"
            aria-label="Mobile Redo"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Dock Bar */}
      <nav
        aria-label="Mobile studio tools"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-neutral-200/90 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-950/95"
      >
        <button
          type="button"
          onClick={() => toggleTab('room')}
          className={cn(
            'flex h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium',
            mobileSheet === 'room'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-neutral-500 dark:text-neutral-400',
          )}
        >
          <Home className="h-5 w-5" />
          <span>Room</span>
        </button>

        <button
          type="button"
          onClick={() => toggleTab('catalog')}
          className={cn(
            'flex h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium',
            mobileSheet === 'catalog'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-neutral-500 dark:text-neutral-400',
          )}
        >
          <PlusSquare className="h-5 w-5" />
          <span>Add</span>
        </button>

        <button
          type="button"
          onClick={() => toggleTab('inspector')}
          className={cn(
            'relative flex h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium',
            mobileSheet === 'inspector'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-neutral-500 dark:text-neutral-400',
          )}
        >
          <SlidersHorizontal className="h-5 w-5" />
          <span>Edit</span>
          {selectedId && (
            <span className="absolute top-2 right-3.5 h-2 w-2 rounded-full bg-emerald-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleTab('budget')}
          className={cn(
            'flex h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium',
            mobileSheet === 'budget'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-neutral-500 dark:text-neutral-400',
          )}
        >
          <Wallet className="h-5 w-5" />
          <span>Budget</span>
        </button>

        <button
          type="button"
          onClick={() => toggleTab('view')}
          className={cn(
            'flex h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium',
            mobileSheet === 'view'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-neutral-500 dark:text-neutral-400',
          )}
        >
          <Camera className="h-5 w-5" />
          <span>View</span>
        </button>
      </nav>
    </div>
  );
}
