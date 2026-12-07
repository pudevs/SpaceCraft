import { describe, expect, it } from 'vitest';
import {
  computeSnappedPosition,
  createEmptySnapMemory,
  snapRotationRadians,
  snapValueToGrid,
  type SnappingConfig,
} from '@/engine/snapping/snappingEngine';

const BASE_CONFIG: SnappingConfig = {
  enabled: true,
  gridSize: 0.1,
  wallSnapEnabled: true,
  wallOffset: 0,
  objectSnapEnabled: true,
  enterThreshold: 0.08,
  exitThreshold: 0.12,
};

describe('Snapping Engine (Grid, Wall, Rotation, Object Alignment & Anti-Jitter)', () => {
  const room = { width: 5.0, length: 4.0 };
  const sofaDims = { width: 2.0, depth: 1.0, height: 0.8 };

  it('snaps coordinates across all 5 supported grid increments (1cm, 5cm, 10cm, 25cm, 50cm)', () => {
    expect(snapValueToGrid(0.123, 0.01)).toBeCloseTo(0.12, 4);
    expect(snapValueToGrid(0.123, 0.05)).toBeCloseTo(0.1, 4);
    expect(snapValueToGrid(0.16, 0.1)).toBeCloseTo(0.2, 4);
    expect(snapValueToGrid(0.39, 0.25)).toBeCloseTo(0.5, 4);
    expect(snapValueToGrid(0.76, 0.5)).toBeCloseTo(1.0, 4);
  });

  it('snaps rotation angles for 15°, 45°, 90°, and leaves free rotation untouched', () => {
    const sixteenDeg = (16 * Math.PI) / 180;
    expect(snapRotationRadians(sixteenDeg, 15, true)).toBeCloseTo((15 * Math.PI) / 180, 4);

    const fortyDeg = (40 * Math.PI) / 180;
    expect(snapRotationRadians(fortyDeg, 45, true)).toBeCloseTo((45 * Math.PI) / 180, 4);

    const eightyTwoDeg = (82 * Math.PI) / 180;
    expect(snapRotationRadians(eightyTwoDeg, 90, true)).toBeCloseTo(Math.PI / 2, 4);

    expect(snapRotationRadians(0.371, 0, true)).toBeCloseTo(0.371, 4);
    expect(snapRotationRadians(0.371, 45, false)).toBeCloseTo(0.371, 4);
  });

  it('snaps rotated furniture footprint flush to walls with configurable wall offset without penetrating', () => {
    // Sofa rotated 90° -> halfX = 0.5, halfZ = 1.0. West wall at x = -2.5.
    // With wallOffset = 0.05m, expected center X = -2.5 + 0.5 + 0.05 = -1.95
    const res = computeSnappedPosition({
      rawPosition: [-1.99, 0, 0],
      movingId: 'sofa-1',
      dimensions: sofaDims,
      rotationY: Math.PI / 2,
      room,
      neighbors: [],
      config: { ...BASE_CONFIG, wallOffset: 0.05 },
    });

    expect(res.snappedX).toBe(true);
    expect(res.position[0]).toBeCloseTo(-1.95, 3);
    expect(res.guides.some((g) => g.axis === 'wall')).toBe(true);

    // Dragging way past wall clamps cleanly inside room interior
    const penetrated = computeSnappedPosition({
      rawPosition: [-9.0, 0, 9.0],
      movingId: 'sofa-1',
      dimensions: sofaDims,
      rotationY: 0,
      room,
      neighbors: [],
      config: { ...BASE_CONFIG, enabled: false },
    });
    expect(penetrated.position[0]).toBeGreaterThanOrEqual(-2.5 + 1.0);
    expect(penetrated.position[2]).toBeLessThanOrEqual(2.0 - 0.5);
  });

  it('aligns edges/centers to nearby objects and prevents jitter via hysteresis lock', () => {
    const neighbors = [
      {
        id: 'table-a',
        position: [0.3, 0, 0] as const,
        dimensions: { width: 1.0, depth: 0.6, height: 0.42 },
        rotationY: 0,
      },
      {
        id: 'table-b',
        position: [0.35, 0, 1.2] as const,
        dimensions: { width: 1.0, depth: 0.6, height: 0.42 },
        rotationY: 0,
      },
    ];

    // Move armchair near table-a center X = 0.30
    const first = computeSnappedPosition({
      rawPosition: [0.31, 0, -0.8],
      movingId: 'chair-1',
      dimensions: { width: 0.8, depth: 0.8, height: 0.8 },
      rotationY: 0,
      room,
      neighbors,
      config: BASE_CONFIG,
      previousMemory: createEmptySnapMemory(),
    });

    expect(first.snappedX).toBe(true);
    expect(first.position[0]).toBeCloseTo(0.3, 3);

    // Slight pointer tremor to 0.34 (closer to table-b at 0.35, but inside exitThreshold 0.12 of table-a)
    // Hysteresis MUST hold 0.30 steady without oscillating to 0.35!
    const steady = computeSnappedPosition({
      rawPosition: [0.34, 0, -0.8],
      movingId: 'chair-1',
      dimensions: { width: 0.8, depth: 0.8, height: 0.8 },
      rotationY: 0,
      room,
      neighbors,
      config: BASE_CONFIG,
      previousMemory: first.memory,
    });
    expect(steady.position[0]).toBeCloseTo(0.3, 3);

    // Moving past exitThreshold (0.30 + 0.15 = 0.45) releases the lock cleanly
    const released = computeSnappedPosition({
      rawPosition: [0.55, 0, -0.8],
      movingId: 'chair-1',
      dimensions: { width: 0.8, depth: 0.8, height: 0.8 },
      rotationY: 0,
      room,
      neighbors,
      config: BASE_CONFIG,
      previousMemory: steady.memory,
    });
    expect(released.position[0]).not.toBeCloseTo(0.3, 2);
  });
});
