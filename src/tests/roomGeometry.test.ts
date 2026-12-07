import { describe, expect, it } from 'vitest';
import {
  clampOpeningToWall,
  computeWallCutaway,
  computeWallSegments,
  getOpeningOffsetFromWorldPoint,
  getWallSpan,
} from '@/engine/geometry/roomGeometry';
import type { Opening, RoomConfig } from '@/types/scene';

const BASE_ROOM: RoomConfig = {
  width: 5.0,
  length: 4.0,
  height: 2.8,
  wallThickness: 0.14,
  wallColor: '#EFECE6',
  wallMaterial: 'matte-plaster',
  floorColor: '#C69F73',
  floorMaterial: 'oak-parquet',
  openings: [],
};

describe('roomGeometry engine', () => {
  it('computes interior wall spans correctly', () => {
    expect(getWallSpan(BASE_ROOM, 'north')).toBe(5.0);
    expect(getWallSpan(BASE_ROOM, 'south')).toBe(5.0);
    expect(getWallSpan(BASE_ROOM, 'east')).toBe(4.0);
    expect(getWallSpan(BASE_ROOM, 'west')).toBe(4.0);
  });

  it('converts world points to offsets along each wall local axis', () => {
    const opening = { wall: 'south', width: 0.9 } as const;
    expect(
      getOpeningOffsetFromWorldPoint(opening, [1, 0, BASE_ROOM.length / 2 + BASE_ROOM.wallThickness / 2], BASE_ROOM),
    ).toBeCloseTo(1.05, 3);

    expect(
      getOpeningOffsetFromWorldPoint(
        { wall: 'west', width: 1.0 },
        [-BASE_ROOM.width / 2 - BASE_ROOM.wallThickness / 2, 0, -0.5],
        BASE_ROOM,
      ),
    ).toBeCloseTo(2.0, 3);
  });

  it('produces a single solid segment for a wall with no openings', () => {
    const { segments, openings } = computeWallSegments(BASE_ROOM, 'north');
    expect(openings).toHaveLength(0);
    expect(segments).toHaveLength(1);
    expect(segments[0]?.width).toBeCloseTo(5.28, 3); // 5.0 + 2 * 0.14 corner overlap
    expect(segments[0]?.height).toBeCloseTo(2.8, 3);
  });

  it('carves left, lintel, and right segments for a door opening', () => {
    const door: Opening = {
      id: 'd1',
      type: 'door',
      wall: 'north',
      offsetFromStart: 2.0,
      width: 0.9,
      height: 2.1,
      sillHeight: 0,
    };
    const { segments, openings } = computeWallSegments(
      { ...BASE_ROOM, openings: [door] },
      'north',
    );
    expect(openings).toHaveLength(1);
    // Left solid + top lintel + right solid = 3 watertight segments
    expect(segments).toHaveLength(3);
    const totalArea = segments.reduce((sum, s) => sum + s.width * s.height, 0);
    const fullWallArea = 5.28 * 2.8;
    expect(totalArea).toBeCloseTo(fullWallArea - 0.9 * 2.1, 3);
  });

  it('carves left, sill, lintel, and right segments for a window opening', () => {
    const win: Opening = {
      id: 'w1',
      type: 'window',
      wall: 'east',
      offsetFromStart: 1.0,
      width: 1.5,
      height: 1.4,
      sillHeight: 0.8,
    };
    const { segments, openings } = computeWallSegments(
      { ...BASE_ROOM, openings: [win] },
      'east',
    );
    expect(openings).toHaveLength(1);
    expect(segments).toHaveLength(4);
    const totalArea = segments.reduce((sum, s) => sum + s.width * s.height, 0);
    expect(totalArea).toBeCloseTo(4.0 * 2.8 - 1.5 * 1.4, 3);
  });

  it('clamps out-of-bounds openings safely inside their host wall', () => {
    const hugeDoor: Opening = {
      id: 'd-clamp',
      type: 'door',
      wall: 'west',
      offsetFromStart: 10,
      width: 10,
      height: 5,
      sillHeight: 0.5, // doors must force sillHeight = 0
    };
    const clamped = clampOpeningToWall(hugeDoor, BASE_ROOM);
    expect(clamped.sillHeight).toBe(0);
    expect(clamped.width).toBeLessThan(BASE_ROOM.length);
    expect(clamped.height).toBeLessThan(BASE_ROOM.height);
    expect(clamped.offsetFromStart + clamped.width).toBeLessThanOrEqual(BASE_ROOM.length);
  });

  it('cuts away front-facing walls based on camera position and shows all when disabled', () => {
    // Camera in South-East quadrant looking toward room center
    const cutaway = computeWallCutaway([7, 6, 7], BASE_ROOM, true);
    expect(cutaway.south).toBe('cutaway');
    expect(cutaway.east).toBe('cutaway');
    expect(cutaway.north).toBe('full');
    expect(cutaway.west).toBe('full');

    const disabled = computeWallCutaway([7, 6, 7], BASE_ROOM, false);
    expect(disabled).toEqual({ north: 'full', south: 'full', east: 'full', west: 'full' });
  });
});
