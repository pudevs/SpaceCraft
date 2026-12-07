import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { formatArea, formatDimensions } from '@/utils/units';

export function StatusBar() {
  const room = useSceneStore((s) => s.room);
  const furnitureCount = useSceneStore((s) => s.furniture.length);
  const viewMode = useSceneStore((s) => s.camera.viewMode);
  const projection = useSceneStore((s) => s.camera.projection);

  const unit = useEditorStore((s) => s.unit);
  const metrics = useEditorStore((s) => s.perfMetrics);
  const togglePerfHud = useEditorStore((s) => s.togglePerfHud);

  return (
    <footer className="z-20 hidden h-8 shrink-0 items-center justify-between border-t border-neutral-200/80 bg-white/95 px-4 text-[11px] text-neutral-500 md:flex dark:border-neutral-800/90 dark:bg-neutral-950/95 dark:text-neutral-400">
      <div className="flex items-center gap-4">
        <span className="font-medium text-neutral-700 dark:text-neutral-300">
          Room: {formatDimensions(room.width, room.length, room.height, unit)}
        </span>
        <span>Area: {formatArea(room.width, room.length)}</span>
        <span>Openings: {room.openings.length}</span>
        <span>Objects: {furnitureCount}</span>
      </div>

      <div className="flex items-center gap-3">
        <span className="uppercase tracking-wide">
          {viewMode} · {viewMode === '2d' ? 'Plan' : projection}
        </span>
        <button
          type="button"
          onClick={togglePerfHud}
          className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-0.5 font-mono text-[10px] font-medium text-neutral-700 transition-colors hover:bg-neutral-200/80 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
          title="Open Performance Telemetry HUD"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {metrics.isIdle ? 'Idle (demand)' : `${metrics.activeFps} FPS`} · {metrics.drawCalls} DC ·{' '}
          {metrics.effectiveTier.toUpperCase()}
        </button>
      </div>
    </footer>
  );
}
