import type { Dimensions3D, RoomConfig } from '@/types/scene';
import { clampNumber } from '@/utils/units';

export interface FootprintExtents {
  halfX: number;
  halfZ: number;
}

export function getScaledDimensions(
  base: Dimensions3D,
  scale: readonly [number, number, number],
): Dimensions3D {
  return {
    width: Math.max(0.005, base.width * Math.abs(scale[0])),
    height: Math.max(0.005, base.height * Math.abs(scale[1])),
    depth: Math.max(0.005, base.depth * Math.abs(scale[2])),
  };
}

/** Exact 2D axis-aligned half-extents of a box rotated around Y by rotationY radians */
export function getRotatedFootprintHalfExtents(
  width: number,
  depth: number,
  rotationY: number,
): FootprintExtents {
  const cos = Math.abs(Math.cos(rotationY));
  const sin = Math.abs(Math.sin(rotationY));
  return {
    halfX: (width * cos + depth * sin) / 2,
    halfZ: (width * sin + depth * cos) / 2,
  };
}

/** Clamps a furniture item's [x, y, z] position cleanly inside the rectangular room interior */
export function clampFurnitureToRoom(
  position: readonly [number, number, number],
  dimensions: Dimensions3D,
  rotationY: number,
  room: Pick<RoomConfig, 'width' | 'length'>,
  wallMargin = 0.02,
): [number, number, number] {
  const { halfX, halfZ } = getRotatedFootprintHalfExtents(
    dimensions.width,
    dimensions.depth,
    rotationY,
  );

  const maxX = Math.max(0, room.width / 2 - halfX - wallMargin);
  const maxZ = Math.max(0, room.length / 2 - halfZ - wallMargin);

  return [
    clampNumber(position[0], -maxX, maxX),
    Math.max(0, position[1]),
    clampNumber(position[2], -maxZ, maxZ),
  ];
}

/** Returns true if the rotated furniture footprint stays strictly inside the room interior */
export function isFurnitureInsideRoom(
  position: readonly [number, number, number],
  dimensions: Dimensions3D,
  rotationY: number,
  room: Pick<RoomConfig, 'width' | 'length'>,
  tolerance = 0.005,
): boolean {
  const { halfX, halfZ } = getRotatedFootprintHalfExtents(
    dimensions.width,
    dimensions.depth,
    rotationY,
  );
  const limitX = room.width / 2 + tolerance;
  const limitZ = room.length / 2 + tolerance;

  return (
    Math.abs(position[0]) + halfX <= limitX &&
    Math.abs(position[2]) + halfZ <= limitZ
  );
}
