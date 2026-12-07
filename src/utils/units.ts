import type { UnitSystem } from '@/types/scene';

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Convert internal meters to user-facing unit value */
export function metersToUnit(meters: number, unit: UnitSystem): number {
  return unit === 'cm' ? roundTo(meters * 100, 1) : roundTo(meters, 2);
}

/** Convert user-entered value in active unit back to internal meters */
export function unitToMeters(value: number, unit: UnitSystem): number {
  if (!Number.isFinite(value)) return 0;
  return unit === 'cm' ? roundTo(value / 100, 3) : roundTo(value, 3);
}

/** Format a length stored in meters into readable string with unit suffix */
export function formatLength(meters: number, unit: UnitSystem): string {
  if (unit === 'cm') {
    const cm = Math.round(meters * 100);
    return `${cm} cm`;
  }
  return `${meters.toFixed(2)} m`;
}

/** Format room floor area in square meters */
export function formatArea(widthMeters: number, lengthMeters: number): string {
  const area = Math.max(0, widthMeters * lengthMeters);
  return `${area.toFixed(1)} m²`;
}

/** Format W x D x H in active display unit */
export function formatDimensions(
  widthM: number,
  depthM: number,
  heightM: number,
  unit: UnitSystem,
): string {
  if (unit === 'cm') {
    return `${Math.round(widthM * 100)} × ${Math.round(depthM * 100)} × ${Math.round(heightM * 100)} cm`;
  }
  return `${widthM.toFixed(2)} × ${depthM.toFixed(2)} × ${heightM.toFixed(2)} m`;
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function radToDeg(radians: number): number {
  const raw = ((radians * 180) / Math.PI) % 360;
  const normalized = raw < 0 ? raw + 360 : raw;
  return Math.round(normalized);
}
