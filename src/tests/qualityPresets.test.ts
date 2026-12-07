import { describe, expect, it } from 'vitest';
import {
  evaluateAutoQualityTier,
  resolveQualityConfig,
} from '@/engine/optimization/qualityPresets';
import {
  assessPerformanceMetrics,
  computeFrameTimeStats,
  estimateGpuMemoryMb,
} from '@/engine/optimization/resourceTracker';
import {
  buildWallGlassGeometry,
  buildWallSegmentsGeometry,
  buildWallTrimGeometry,
} from '@/features/room/roomMeshBuilder';
import { computeWallSegments } from '@/engine/geometry/roomGeometry';
import { createDefaultLivingRoomScene } from '@/features/catalog/sampleCatalog';
import type { PerfMetrics } from '@/types/scene';

describe('qualityPresets & resourceTracker', () => {
  it('resolves explicit and auto quality configurations', () => {
    expect(resolveQualityConfig('low', 'high').maxDpr).toBe(1);
    expect(resolveQualityConfig('low', 'high').shadows).toBe(false);
    expect(resolveQualityConfig('auto', 'medium').tier).toBe('medium');
    expect(resolveQualityConfig('high', 'low').maxDpr).toBe(2);
  });

  it('applies hysteresis when auto-scaling quality tier', () => {
    // Insufficient samples -> no change
    expect(evaluateAutoQualityTier('medium', 45, 5)).toBe('medium');
    // Sustained slow frames -> step down
    expect(evaluateAutoQualityTier('high', 34, 25)).toBe('medium');
    expect(evaluateAutoQualityTier('medium', 34, 25)).toBe('low');
    // Sustained fast frames -> step up
    expect(evaluateAutoQualityTier('low', 9, 25)).toBe('medium');
    expect(evaluateAutoQualityTier('medium', 9, 25)).toBe('high');
    // Inside comfort band -> stay steady
    expect(evaluateAutoQualityTier('medium', 18, 30)).toBe('medium');
  });

  it('evaluates GPU performance metrics honestly against budgets', () => {
    const healthy: PerfMetrics = {
      activeFps: 60,
      frameTimeMs: 14.2,
      drawCalls: 42,
      triangles: 18_500,
      geometries: 28,
      textures: 4,
      isIdle: false,
      dpr: 1.5,
      effectiveTier: 'medium',
    };
    expect(assessPerformanceMetrics(healthy).health).toBe('optimal');

    const overCalls: PerfMetrics = { ...healthy, drawCalls: 140 };
    const overRes = assessPerformanceMetrics(overCalls);
    expect(overRes.health).toBe('over-budget');
    expect(overRes.warnings[0]).toContain('Draw calls');
  });

  it('computes accurate median (P50), P95 frame times, and GPU buffer estimates', () => {
    const stats = computeFrameTimeStats([8, 9, 10, 11, 12, 13, 14, 15, 16, 42]);
    expect(stats.medianMs).toBe(12.5);
    expect(stats.p95Ms).toBe(42);
    expect(stats.avgMs).toBe(15);

    const estMb = estimateGpuMemoryMb({
      triangles: 10_000,
      geometries: 25,
      textures: 5,
      textureSize: 512,
      shadowsActive: false,
      shadowMapSize: 1024,
    });
    expect(estMb).toBeGreaterThan(1);
    expect(estMb).toBeLessThan(30);
  });

  it('merges wall segments, architectural trim, and window glass into single geometries per wall', () => {
    const doc = createDefaultLivingRoomScene();
    const { segments, openings } = computeWallSegments(doc.room, 'north');
    const wallGeo = buildWallSegmentsGeometry(segments, doc.room.width, doc.room.wallThickness);
    const trimGeo = buildWallTrimGeometry({
      room: doc.room,
      wallSpan: doc.room.width,
      segments,
      openings,
      is2D: false,
    });
    const glassGeo = buildWallGlassGeometry(openings);

    expect(wallGeo).not.toBeNull();
    expect(trimGeo).not.toBeNull();
    expect(glassGeo).not.toBeNull();
    expect(trimGeo?.getAttribute('color')).toBeDefined();

    wallGeo?.dispose();
    trimGeo?.dispose();
    glassGeo?.dispose();
  });
});
