import { describe, expect, it } from 'vitest';
import {
  clampFurnitureToRoom,
  getRotatedFootprintHalfExtents,
  getScaledDimensions,
  isFurnitureInsideRoom,
} from '@/engine/geometry/furnitureBounds';

describe('furnitureBounds engine', () => {
  const room = { width: 4.0, length: 3.0 };
  const sofaDims = { width: 2.0, depth: 1.0, height: 0.8 };

  it('computes rotated AABB half-extents accurately', () => {
    const unrotated = getRotatedFootprintHalfExtents(2.0, 1.0, 0);
    expect(unrotated.halfX).toBeCloseTo(1.0, 4);
    expect(unrotated.halfZ).toBeCloseTo(0.5, 4);

    const quarterTurn = getRotatedFootprintHalfExtents(2.0, 1.0, Math.PI / 2);
    expect(quarterTurn.halfX).toBeCloseTo(0.5, 4);
    expect(quarterTurn.halfZ).toBeCloseTo(1.0, 4);

    const fortyFive = getRotatedFootprintHalfExtents(2.0, 1.0, Math.PI / 4);
    const expected = (2.0 * Math.SQRT1_2 + 1.0 * Math.SQRT1_2) / 2;
    expect(fortyFive.halfX).toBeCloseTo(expected, 4);
    expect(fortyFive.halfZ).toBeCloseTo(expected, 4);
  });

  it('clamps dragged furniture strictly inside room boundaries', () => {
    const clamped = clampFurnitureToRoom([10, -2, -8], sofaDims, 0, room, 0.02);
    expect(clamped[0]).toBeCloseTo(4.0 / 2 - 1.0 - 0.02, 3);
    expect(clamped[1]).toBe(0);
    expect(clamped[2]).toBeCloseTo(-(3.0 / 2 - 0.5 - 0.02), 3);
    expect(isFurnitureInsideRoom(clamped, sofaDims, 0, room)).toBe(true);
  });

  it('detects out-of-room placement after rotation', () => {
    // At z=1.1 with 0 rotation: 1.1 + 0.5 = 1.6 > 1.5 (outside!)
    expect(isFurnitureInsideRoom([0, 0, 1.1], sofaDims, 0, room)).toBe(false);
    // At center with 90° rotation: halfZ = 1.0 <= 1.5 (inside!)
    expect(isFurnitureInsideRoom([0, 0, 0], sofaDims, Math.PI / 2, room)).toBe(true);
  });

  it('computes scaled dimensions with positive safety floor', () => {
    const scaled = getScaledDimensions(sofaDims, [1.5, 1, 0.5]);
    expect(scaled).toEqual({ width: 3.0, height: 0.8, depth: 0.5 });
  });
});
