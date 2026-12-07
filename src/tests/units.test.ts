import { describe, expect, it } from 'vitest';
import {
  clampNumber,
  degToRad,
  formatArea,
  formatDimensions,
  formatLength,
  metersToUnit,
  radToDeg,
  unitToMeters,
} from '@/utils/units';

describe('units utility', () => {
  it('converts accurately between meters and centimeters', () => {
    expect(metersToUnit(2.45, 'cm')).toBe(245);
    expect(metersToUnit(2.45, 'm')).toBe(2.45);
    expect(unitToMeters(245, 'cm')).toBe(2.45);
    expect(unitToMeters(3.2, 'm')).toBe(3.2);
  });

  it('formats lengths, dimensions, and room area cleanly', () => {
    expect(formatLength(4.2, 'm')).toBe('4.20 m');
    expect(formatLength(4.2, 'cm')).toBe('420 cm');
    expect(formatArea(5, 4.2)).toBe('21.0 m²');
    expect(formatDimensions(2.15, 0.92, 0.78, 'cm')).toBe('215 × 92 × 78 cm');
    expect(formatDimensions(2.15, 0.92, 0.78, 'm')).toBe('2.15 × 0.92 × 0.78 m');
  });

  it('clamps non-finite and out-of-range numbers safely', () => {
    expect(clampNumber(Number.NaN, 1, 10)).toBe(1);
    expect(clampNumber(-5, 1, 10)).toBe(1);
    expect(clampNumber(25, 1, 10)).toBe(10);
    expect(clampNumber(4.5, 1, 10)).toBe(4.5);
  });

  it('normalizes radian/degree conversions cleanly', () => {
    expect(radToDeg(degToRad(90))).toBe(90);
    expect(radToDeg(-Math.PI / 2)).toBe(270);
    expect(radToDeg(Math.PI * 2)).toBe(0);
  });
});
