import { describe, expect, it } from 'vitest';
import {
  computeNearestObjectClearances,
  computeObjectWallClearances,
  computePointToPointMeasurement,
  computeRoomSpatialMetrics,
} from '@/engine/measurement/measurementEngine';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import type { FurnitureInstance } from '@/types/scene';

describe('Measurement System Engine', () => {
  const room = { width: 5.0, length: 4.0, height: 2.8 };

  it('computes exact 2-point horizontal, vertical, and 3D Euclidean distances independent of camera', () => {
    const m = computePointToPointMeasurement([-1.5, 0, -2.0], [1.5, 0, 2.0]);
    expect(m.horizontalDistance).toBeCloseTo(5.0, 4); // 3-4-5 right triangle!
    expect(m.verticalDelta).toBe(0);
    expect(m.euclideanDistance).toBeCloseTo(5.0, 4);
    expect(m.midpoint).toEqual([0, 0, 0]);

    const elevated = computePointToPointMeasurement([0, 0, 0], [0, 1.2, 1.6]);
    expect(elevated.horizontalDistance).toBeCloseTo(1.6, 4);
    expect(elevated.verticalDelta).toBeCloseTo(1.2, 4);
    expect(elevated.euclideanDistance).toBeCloseTo(2.0, 4);
  });

  it('computes exact room floor area, perimeter, and volume', () => {
    const metrics = computeRoomSpatialMetrics(room);
    expect(metrics.floorAreaSqM).toBeCloseTo(20.0, 3);
    expect(metrics.perimeterM).toBeCloseTo(18.0, 3);
    expect(metrics.volumeCubicM).toBeCloseTo(56.0, 3);
  });

  it('computes orthogonal clearances from rotated furniture to all 4 walls and local gaps to neighbors', () => {
    // Work desk: 1.40 x 0.70 x 0.75m at [0.5, 0, -1.0], rotationY = 0
    const desk: FurnitureInstance = {
      id: 'desk-1',
      catalogId: 'sim-work-desk',
      name: 'Studio Work Desk',
      position: [0.5, 0, -1.0],
      rotationY: 0,
      scale: [1, 1, 1],
      color: '#C5A27B',
      surfaceType: 'floor',
    };

    const walls = computeObjectWallClearances(desk, room, getCatalogItem);
    // East wall at +2.5, desk maxX = 0.5 + 0.7 = 1.2 -> east clearance = 1.3m
    expect(walls.east.distance).toBeCloseTo(1.3, 3);
    // West wall at -2.5, desk minX = 0.5 - 0.7 = -0.2 -> west clearance = 2.3m
    expect(walls.west.distance).toBeCloseTo(2.3, 3);
    // North wall at -2.0, desk minZ = -1.0 - 0.35 = -1.35 -> north clearance = 0.65m
    expect(walls.north.distance).toBeCloseTo(0.65, 3);
    // South wall at +2.0, desk maxZ = -1.0 + 0.35 = -0.65 -> south clearance = 2.65m
    expect(walls.south.distance).toBeCloseTo(2.65, 3);

    // Coffee table: 1.15 x 0.65m at [0.5, 0, 0.3] -> minZ = 0.3 - 0.325 = -0.025
    // Gap between desk maxZ (-0.65) and table minZ (-0.025) = 0.625m ('moderate-gap')
    const table: FurnitureInstance = {
      id: 'table-1',
      catalogId: 'sim-coffee-table',
      name: 'Organic Coffee Table',
      position: [0.5, 0, 0.3],
      rotationY: 0,
      scale: [1, 1, 1],
      color: '#DFD7CA',
      surfaceType: 'floor',
    };

    const gaps = computeNearestObjectClearances(desk, [desk, table], getCatalogItem, 2);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]?.distance).toBeCloseTo(0.625, 3);
    expect(gaps[0]?.gapEstimate).toBe('moderate-gap');
  });
});
