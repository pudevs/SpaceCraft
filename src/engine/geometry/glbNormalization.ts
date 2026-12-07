import type { Dimensions3D } from '@/types/scene';

export interface GlbRawBounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface GlbNormalizationResult {
  /** Scale vector [sx, sy, sz] applied to root normalized model */
  scale: [number, number, number];
  /** Local offset [ox, oy, oz] applied AFTER scale so X/Z center = 0 and floor base Y = 0 */
  offset: [number, number, number];
  /** Inferred authoring unit multiplier (1 = meters, 0.01 = cm, 0.001 = mm) */
  inferredUnitFactor: number;
  /** Raw dimensions converted into meters before fitting */
  rawMeterDimensions: Dimensions3D;
  /** Resulting rendered bounding dimensions in meters */
  fittedDimensions: Dimensions3D;
  /** Ratio (>= 1) measuring how much raw aspect ratios differ from catalog target dimensions */
  aspectDiscrepancy: number;
  isDegenerate: boolean;
}

/**
 * Infers authoring unit scale if an uncalibrated mesh was exported in cm or mm.
 * Standard residential furniture rarely exceeds 12 meters on any axis.
 */
export function detectAuthoringUnitFactor(rawSpanMax: number): number {
  if (!Number.isFinite(rawSpanMax) || rawSpanMax <= 0) return 1;
  if (rawSpanMax > 400) return 0.001; // Millimeters -> Meters
  if (rawSpanMax > 15) return 0.01; // Centimeters -> Meters
  return 1; // Already Meters
}

/**
 * Pure metric Y-up normalization for GLB furniture assets:
 * - Aligns bottom-most vertex strictly to `y = 0` (floor/surface contact plane).
 * - Centers X and Z around local `(0, *, 0)` so rotation around Y pivots cleanly.
 * - Preserves commercial proportions (`allowNonUniformFit = false` default) using uniform scale
 *   so commercial sofas, chairs, and monitors are NEVER stretched per-axis to fit a box.
 */
export function computeGlbNormalizationTransform(
  rawBounds: GlbRawBounds,
  targetDimensions: Dimensions3D,
  options?: { allowNonUniformFit?: boolean },
): GlbNormalizationResult {
  const rawW = rawBounds.max[0] - rawBounds.min[0];
  const rawH = rawBounds.max[1] - rawBounds.min[1];
  const rawD = rawBounds.max[2] - rawBounds.min[2];

  if (
    !Number.isFinite(rawW) ||
    !Number.isFinite(rawH) ||
    !Number.isFinite(rawD) ||
    rawW <= 1e-5 ||
    rawH <= 1e-5 ||
    rawD <= 1e-5
  ) {
    return {
      scale: [1, 1, 1],
      offset: [0, 0, 0],
      inferredUnitFactor: 1,
      rawMeterDimensions: { width: 0, depth: 0, height: 0 },
      fittedDimensions: { ...targetDimensions },
      aspectDiscrepancy: 1,
      isDegenerate: true,
    };
  }

  const maxSpan = Math.max(rawW, rawH, rawD);
  const unitFactor = detectAuthoringUnitFactor(maxSpan);

  const meterW = rawW * unitFactor;
  const meterH = rawH * unitFactor;
  const meterD = rawD * unitFactor;

  const rx = targetDimensions.width / meterW;
  const ry = targetDimensions.height / meterH;
  const rz = targetDimensions.depth / meterD;

  const minRatio = Math.min(rx, ry, rz);
  const maxRatio = Math.max(rx, ry, rz);
  const aspectDiscrepancy = minRatio > 1e-6 ? Number((maxRatio / minRatio).toFixed(3)) : 999;

  let sx: number;
  let sy: number;
  let sz: number;

  if (options?.allowNonUniformFit) {
    sx = unitFactor * rx;
    sy = unitFactor * ry;
    sz = unitFactor * rz;
  } else {
    // Uniform scale bounded by target box so commercial models never distort or overflow collision bounds
    const uniformFit = minRatio;
    sx = unitFactor * uniformFit;
    sy = unitFactor * uniformFit;
    sz = unitFactor * uniformFit;
  }

  const centerX = (rawBounds.min[0] + rawBounds.max[0]) * 0.5;
  const centerZ = (rawBounds.min[2] + rawBounds.max[2]) * 0.5;
  const baseY = rawBounds.min[1];

  const offsetX = Number((-centerX * sx).toFixed(5));
  const offsetY = Number((-baseY * sy).toFixed(5));
  const offsetZ = Number((-centerZ * sz).toFixed(5));

  return {
    scale: [Number(sx.toFixed(6)), Number(sy.toFixed(6)), Number(sz.toFixed(6))],
    offset: [offsetX, offsetY, offsetZ],
    inferredUnitFactor: unitFactor,
    rawMeterDimensions: {
      width: Number(meterW.toFixed(4)),
      height: Number(meterH.toFixed(4)),
      depth: Number(meterD.toFixed(4)),
    },
    fittedDimensions: {
      width: Number((rawW * sx).toFixed(4)),
      height: Number((rawH * sy).toFixed(4)),
      depth: Number((rawD * sz).toFixed(4)),
    },
    aspectDiscrepancy,
    isDegenerate: false,
  };
}
