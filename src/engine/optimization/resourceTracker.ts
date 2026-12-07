import type { PerfMetrics } from '@/types/scene';

export const PERFORMANCE_BUDGETS = {
  maxDrawCalls: 100,
  maxTriangles: 150_000,
  targetDesktopFrameTimeMs: 16.7,
  minAcceptableFrameTimeMs: 33.3,
} as const;

export type BudgetHealth = 'optimal' | 'warning' | 'over-budget';

export interface PerformanceAssessment {
  health: BudgetHealth;
  warnings: string[];
}

export interface FrameTimeStats {
  avgMs: number;
  medianMs: number;
  p95Ms: number;
}

/**
 * Computes average, median (P50), and P95 frame times in milliseconds from rolling samples.
 */
export function computeFrameTimeStats(samples: readonly number[]): FrameTimeStats {
  if (samples.length === 0) {
    return { avgMs: 16.6, medianMs: 16.6, p95Ms: 16.6 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const avgMs = sum / sorted.length;

  const mid = Math.floor(sorted.length / 2);
  const medianMs =
    sorted.length % 2 === 0
      ? ((sorted[mid - 1] ?? avgMs) + (sorted[mid] ?? avgMs)) / 2
      : (sorted[mid] ?? avgMs);

  const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  const p95Ms = sorted[Math.max(0, p95Index)] ?? avgMs;

  return {
    avgMs: Number(avgMs.toFixed(2)),
    medianMs: Number(medianMs.toFixed(2)),
    p95Ms: Number(p95Ms.toFixed(2)),
  };
}

/**
 * Rough heuristic estimate of resident GPU vertex + texture memory in MB
 * for relative budget tracking (WebGL does not expose exact driver VRAM).
 */
export function estimateGpuMemoryMb(params: {
  triangles: number;
  geometries: number;
  textures: number;
  textureSize: number;
  shadowsActive: boolean;
  shadowMapSize: number;
}): number {
  const vertexBytes = params.triangles * 3 * 36 + params.geometries * 4096;
  const bytesPerTex = params.textureSize * params.textureSize * 4 * 1.33;
  const textureBytes = params.textures * bytesPerTex;
  const shadowBytes = params.shadowsActive ? params.shadowMapSize * params.shadowMapSize * 4 : 0;
  return Number(((vertexBytes + textureBytes + shadowBytes) / (1024 * 1024)).toFixed(2));
}

export function assessPerformanceMetrics(metrics: PerfMetrics): PerformanceAssessment {
  const warnings: string[] = [];

  if (metrics.drawCalls > PERFORMANCE_BUDGETS.maxDrawCalls) {
    warnings.push(`Draw calls (${metrics.drawCalls}) exceed budget (${PERFORMANCE_BUDGETS.maxDrawCalls})`);
  }

  if (metrics.triangles > PERFORMANCE_BUDGETS.maxTriangles) {
    warnings.push(
      `Triangles (${metrics.triangles.toLocaleString()}) exceed budget (${PERFORMANCE_BUDGETS.maxTriangles.toLocaleString()})`,
    );
  }

  if (!metrics.isIdle && metrics.frameTimeMs > PERFORMANCE_BUDGETS.minAcceptableFrameTimeMs) {
    warnings.push(`Frame time (${metrics.frameTimeMs.toFixed(1)} ms) below 30 FPS target`);
  }

  if (warnings.length === 0) {
    if (
      metrics.drawCalls > PERFORMANCE_BUDGETS.maxDrawCalls * 0.8 ||
      metrics.triangles > PERFORMANCE_BUDGETS.maxTriangles * 0.8
    ) {
      return { health: 'warning', warnings: ['Approaching GPU draw call or triangle budget'] };
    }
    return { health: 'optimal', warnings: [] };
  }

  return { health: 'over-budget', warnings };
}
