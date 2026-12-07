import { Activity, Box, Flame, Gauge, RotateCcw, X } from 'lucide-react';
import { useEditorStore } from '@/stores/useEditorStore';
import { useSceneStore } from '@/stores/useSceneStore';
import type { QualityPreset } from '@/types/scene';
import { assessPerformanceMetrics, PERFORMANCE_BUDGETS } from '@/engine/optimization/resourceTracker';
import { cn } from '@/utils/cn';

const QUALITY_OPTIONS: readonly QualityPreset[] = ['auto', 'low', 'medium', 'high'] as const;

export function PerfHudOverlay() {
  const showPerfHud = useEditorStore((s) => s.showPerfHud);
  const togglePerfHud = useEditorStore((s) => s.togglePerfHud);
  const metrics = useEditorStore((s) => s.perfMetrics);
  const qualityPreset = useEditorStore((s) => s.qualityPreset);
  const setQualityPreset = useEditorStore((s) => s.setQualityPreset);
  const continuousBenchmark = useEditorStore((s) => s.continuousBenchmark);
  const setContinuousBenchmark = useEditorStore((s) => s.setContinuousBenchmark);
  const realtimeShadows = useEditorStore((s) => s.realtimeShadows);
  const setRealtimeShadows = useEditorStore((s) => s.setRealtimeShadows);
  const pushToast = useEditorStore((s) => s.pushToast);

  const loadBenchmarkScene = useSceneStore((s) => s.loadBenchmarkScene);
  const loadGlbBenchmarkScene = useSceneStore((s) => s.loadGlbBenchmarkScene);
  const loadDefaultLivingRoom = useSceneStore((s) => s.loadDefaultLivingRoom);
  const furnitureCount = useSceneStore((s) => s.furniture.length);

  if (!showPerfHud) return null;

  const assessment = assessPerformanceMetrics(metrics);

  return (
    <div className="pointer-events-auto absolute top-16 left-4 z-30 w-72 rounded-2xl border border-neutral-200/90 bg-white/95 p-3.5 text-xs shadow-lg backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/95">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
          <Gauge className="h-3.5 w-3.5 text-emerald-500" />
          <span>Performance Telemetry</span>
        </div>
        <button
          type="button"
          onClick={togglePerfHud}
          className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          aria-label="Close Performance Monitor"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Health & Loop status */}
      <div className="mb-3 flex items-center justify-between rounded-xl bg-neutral-100/80 px-2.5 py-1.5 dark:bg-neutral-800/80">
        <span className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              assessment.health === 'optimal' && 'bg-emerald-500',
              assessment.health === 'warning' && 'bg-amber-500',
              assessment.health === 'over-budget' && 'bg-rose-500',
            )}
          />
          {metrics.isIdle && !continuousBenchmark
            ? 'Demand Idle (0% GPU)'
            : `${metrics.activeFps} FPS · ${metrics.frameTimeMs.toFixed(1)} ms`}
        </span>
        <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
          {metrics.effectiveTier} · {metrics.dpr}x
        </span>
      </div>

      {/* Real Three.js renderer.info counters */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-neutral-200/80 px-2.5 py-1.5 dark:border-neutral-800">
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Draw Calls</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {metrics.drawCalls}
            <span className="ml-1 text-[10px] font-normal text-neutral-400">
              / {PERFORMANCE_BUDGETS.maxDrawCalls}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 px-2.5 py-1.5 dark:border-neutral-800">
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Triangles</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {metrics.triangles.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 px-2.5 py-1.5 dark:border-neutral-800">
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Geometries</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {metrics.geometries}
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 px-2.5 py-1.5 dark:border-neutral-800">
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
            Textures / Objects
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {metrics.textures} / {furnitureCount}
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 px-2.5 py-1.5 dark:border-neutral-800">
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
            Median / P95 Frame
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            {metrics.isIdle && !continuousBenchmark
              ? 'Idle'
              : `${(metrics.medianFrameTimeMs ?? metrics.frameTimeMs).toFixed(1)} / ${(metrics.p95FrameTimeMs ?? metrics.frameTimeMs).toFixed(1)} ms`}
          </div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 px-2.5 py-1.5 dark:border-neutral-800">
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Est. GPU Buffers</div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            ~{(metrics.estimatedGpuMemoryMb ?? 0).toFixed(1)} MB
          </div>
        </div>
      </div>

      {metrics.lastAssetLoadMs !== undefined && (
        <div className="mb-2.5 flex items-center justify-between rounded-xl bg-neutral-100/70 px-2.5 py-1 text-[10px] text-neutral-600 dark:bg-neutral-800/70 dark:text-neutral-300">
          <span>Last GLB Load / Parse</span>
          <span className="font-mono font-semibold">
            {metrics.lastAssetLoadMs.toFixed(1)} ms / {(metrics.lastAssetDecodeMs ?? 0).toFixed(1)} ms
          </span>
        </div>
      )}

      {assessment.warnings.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/50 dark:text-amber-200">
          {assessment.warnings[0]}
        </div>
      )}

      {/* Quality Preset Selector */}
      <div className="mb-3">
        <div className="mb-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
          Quality Preset
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-800">
          {QUALITY_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setQualityPreset(opt)}
              className={cn(
                'rounded-lg py-1 text-[11px] font-medium capitalize transition-colors',
                qualityPreset === opt
                  ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-700 dark:text-white'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
              )}
            >
              {opt}
            </button>
          ))}
        </div>

        <label className="mt-2 flex items-center justify-between rounded-xl border border-neutral-200/80 px-2.5 py-1.5 text-[11px] text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
          <span>Real-time Shadows (Opt-in)</span>
          <input
            type="checkbox"
            checked={realtimeShadows}
            onChange={(e) => setRealtimeShadows(e.target.checked)}
            className="accent-emerald-500"
          />
        </label>
      </div>

      {/* Continuous Benchmark & Stress Scene */}
      <div className="space-y-1.5 border-t border-neutral-200/80 pt-2.5 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => setContinuousBenchmark(!continuousBenchmark)}
          className={cn(
            'flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition-colors',
            continuousBenchmark
              ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/70 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700',
          )}
        >
          <span className="flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Continuous FPS Probe
          </span>
          <span>{continuousBenchmark ? 'ON' : 'OFF'}</span>
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              loadBenchmarkScene();
              setContinuousBenchmark(true);
              pushToast('Benchmark scene loaded', 'info', '36 procedural items active for GPU telemetry.');
            }}
            className="flex items-center justify-center gap-1 rounded-xl border border-neutral-200 px-1.5 py-1.5 text-[10px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <Flame className="h-3 w-3 text-amber-500" />
            36-Item
          </button>
          <button
            type="button"
            onClick={() => {
              loadGlbBenchmarkScene();
              setContinuousBenchmark(true);
              pushToast('GLB Stress Scene loaded', 'info', '24 mixed GLB & procedural items active.');
            }}
            className="flex items-center justify-center gap-1 rounded-xl border border-neutral-200 px-1.5 py-1.5 text-[10px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <Box className="h-3 w-3 text-emerald-500" />
            GLB Mix
          </button>
          <button
            type="button"
            onClick={() => {
              loadDefaultLivingRoom();
              setContinuousBenchmark(false);
              pushToast('Default room restored', 'info');
            }}
            className="flex items-center justify-center gap-1 rounded-xl border border-neutral-200 px-1.5 py-1.5 text-[10px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <RotateCcw className="h-3 w-3" />
            Default
          </button>
        </div>
      </div>
    </div>
  );
}
