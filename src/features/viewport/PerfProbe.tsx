import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useEditorStore } from '@/stores/useEditorStore';
import { evaluateAutoQualityTier, resolveQualityConfig } from '@/engine/optimization/qualityPresets';
import { computeFrameTimeStats, estimateGpuMemoryMb } from '@/engine/optimization/resourceTracker';

/**
 * Lives inside R3F <Canvas>. Collects authentic Three.js renderer.info counters
 * and active frame deltas (average, median P50, and P95) without per-frame React re-renders.
 * Explicitly separates Demand Idle (0% GPU) from active rendering frames.
 */
export function PerfProbe() {
  const { gl, invalidate } = useThree();
  const frameDeltasRef = useRef<number[]>([]);
  const lastFrameTimestampRef = useRef<number>(0);
  const lastPublishRef = useRef<number>(0);

  const continuousBenchmark = useEditorStore((s) => s.continuousBenchmark);

  useEffect(() => {
    if (continuousBenchmark) {
      frameDeltasRef.current = [];
      lastFrameTimestampRef.current = 0;
      invalidate();
    }
  }, [continuousBenchmark, invalidate]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = performance.now();
      const state = useEditorStore.getState();
      const sinceLastFrame = now - lastFrameTimestampRef.current;

      if (!state.continuousBenchmark && sinceLastFrame > 650 && !state.perfMetrics.isIdle) {
        frameDeltasRef.current = [];
        lastFrameTimestampRef.current = 0;
        state.updatePerfMetrics({
          ...state.perfMetrics,
          isIdle: true,
        });
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  useFrame(() => {
    const now = performance.now();
    const state = useEditorStore.getState();

    if (lastFrameTimestampRef.current > 0) {
      const dt = now - lastFrameTimestampRef.current;
      // Only record consecutive active render intervals (< 250ms), never idle gaps
      if (dt > 0.5 && dt < 250) {
        frameDeltasRef.current.push(dt);
        if (frameDeltasRef.current.length > 60) {
          frameDeltasRef.current.shift();
        }
      }
    }
    lastFrameTimestampRef.current = now;

    if (state.continuousBenchmark) {
      invalidate();
    }

    if (now - lastPublishRef.current >= 350) {
      lastPublishRef.current = now;
      const samples = frameDeltasRef.current;
      const stats = computeFrameTimeStats(samples);
      const activeFps = Math.min(240, Math.round(1000 / Math.max(1, stats.avgMs)));

      if (state.qualityPreset === 'auto' && samples.length >= 20) {
        const nextTier = evaluateAutoQualityTier(state.autoQualityTier, stats.avgMs, samples.length);
        if (nextTier !== state.autoQualityTier) {
          state.setAutoQualityTier(nextTier);
          frameDeltasRef.current = [];
        }
      }

      const resolved = resolveQualityConfig(state.qualityPreset, state.autoQualityTier);
      const shadowsActive = state.realtimeShadows && resolved.shadows;
      const estimatedGpuMemoryMb = estimateGpuMemoryMb({
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        textureSize: resolved.textureSize,
        shadowsActive,
        shadowMapSize: resolved.shadowMapSize,
      });

      state.updatePerfMetrics({
        ...state.perfMetrics,
        activeFps,
        frameTimeMs: Number(stats.avgMs.toFixed(1)),
        medianFrameTimeMs: Number(stats.medianMs.toFixed(1)),
        p95FrameTimeMs: Number(stats.p95Ms.toFixed(1)),
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        estimatedGpuMemoryMb,
        isIdle: !state.continuousBenchmark && samples.length === 0,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
        effectiveTier: resolved.tier,
      });
    }
  });

  return null;
}
