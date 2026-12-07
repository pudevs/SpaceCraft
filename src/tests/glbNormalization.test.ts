import { describe, expect, it } from 'vitest';
import {
  computeGlbNormalizationTransform,
  detectAuthoringUnitFactor,
} from '@/engine/geometry/glbNormalization';

describe('GLB Normalization & Unit Calibration', () => {
  it('detects meters, centimeters, and millimeters cleanly', () => {
    expect(detectAuthoringUnitFactor(2.15)).toBe(1);
    expect(detectAuthoringUnitFactor(215)).toBe(0.01);
    expect(detectAuthoringUnitFactor(2150)).toBe(0.001);
  });

  it('centers X/Z pivot and aligns floor contact strictly to Y=0 without non-uniform commercial distortion', () => {
    // Raw GLB offset off-center and hovering at y = 0.25..1.05, slightly wider aspect than target
    const res = computeGlbNormalizationTransform(
      {
        min: [1.0, 0.25, -0.5],
        max: [3.0, 1.05, 0.5], // raw W=2.0, H=0.8, D=1.0
      },
      { width: 2.0, depth: 0.9, height: 0.8 },
      { allowNonUniformFit: false },
    );

    expect(res.isDegenerate).toBe(false);
    // Uniform scale uses min(2.0/2.0, 0.8/0.8, 0.9/1.0) = 0.9 on ALL 3 axes (no stretching!)
    expect(res.scale[0]).toBeCloseTo(0.9, 5);
    expect(res.scale[1]).toBeCloseTo(0.9, 5);
    expect(res.scale[2]).toBeCloseTo(0.9, 5);

    // Bottom minY (0.25 * 0.9) + offsetY === 0
    expect(0.25 * res.scale[1] + res.offset[1]).toBeCloseTo(0, 4);
    // Center X (2.0 * 0.9) + offsetX === 0
    expect(2.0 * res.scale[0] + res.offset[0]).toBeCloseTo(0, 4);
    expect(res.aspectDiscrepancy).toBeCloseTo(1 / 0.9, 2);
  });

  it('normalizes centimeter-authored meshes and guards against degenerate zero-volume bounds', () => {
    const cmRes = computeGlbNormalizationTransform(
      { min: [-70, 0, -35], max: [70, 75, 35] },
      { width: 1.4, depth: 0.7, height: 0.75 },
    );
    expect(cmRes.inferredUnitFactor).toBe(0.01);
    expect(cmRes.fittedDimensions.width).toBeCloseTo(1.4, 3);
    expect(cmRes.fittedDimensions.height).toBeCloseTo(0.75, 3);

    const deg = computeGlbNormalizationTransform(
      { min: [0, 0, 0], max: [0, 0, 0] },
      { width: 1, depth: 1, height: 1 },
    );
    expect(deg.isDegenerate).toBe(true);
  });
});
