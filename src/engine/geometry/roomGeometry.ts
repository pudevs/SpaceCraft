import type {
  DoorHingeSide,
  DoorSwingDirection,
  Opening,
  RoomConfig,
  WallId,
} from '@/types/scene';
import { clampNumber, degToRad } from '@/utils/units';

export interface WallBoxSegment {
  /** Center along wall local horizontal axis (meters, centered at 0) */
  centerU: number;
  /** Center along Y axis (meters, 0 = floor) */
  centerY: number;
  /** Width along wall local horizontal axis */
  width: number;
  /** Height along Y axis */
  height: number;
}

export interface NormalizedOpening extends Opening {
  /** Center along wall local horizontal axis (meters, centered at 0) */
  centerU: number;
  /** Center along Y axis (meters, 0 = floor) */
  centerY: number;
}

export interface WallWorldTransform {
  wall: WallId;
  /** World-space center of wall centerline at floor y=0 */
  position: [number, number, number];
  /** Rotation around Y so local +X runs along the wall and local +Z faces inward into room */
  rotationY: number;
  /** Outward-facing unit normal in XZ plane */
  outwardNormal: [number, number, number];
  /** Interior span along wall local X axis */
  span: number;
}

export type WallVisibilityState = 'full' | 'cutaway';

export const WALL_IDS: readonly WallId[] = ['north', 'south', 'west', 'east'] as const;
export const CUTAWAY_CURB_HEIGHT = 0.14;

/** Interior length of a given wall in meters */
export function getWallSpan(room: Pick<RoomConfig, 'width' | 'length'>, wall: WallId): number {
  return wall === 'north' || wall === 'south' ? room.width : room.length;
}

/** Converts a world-space point on a wall to an opening offset from that wall's local start. */
export function getOpeningOffsetFromWorldPoint(
  opening: Pick<Opening, 'wall' | 'width'>,
  point: readonly [number, number, number],
  room: Pick<RoomConfig, 'width' | 'length' | 'wallThickness'>,
): number {
  const transform = getWallWorldTransform(room, opening.wall);
  const dx = point[0] - transform.position[0];
  const dz = point[2] - transform.position[2];
  const localU = Math.cos(transform.rotationY) * dx - Math.sin(transform.rotationY) * dz;
  return localU + getWallSpan(room, opening.wall) / 2 - opening.width / 2;
}

/** World transform and outward normal for each rectangular room wall */
export function getWallWorldTransform(
  room: Pick<RoomConfig, 'width' | 'length' | 'wallThickness'>,
  wall: WallId,
): WallWorldTransform {
  const halfW = room.width / 2;
  const halfL = room.length / 2;
  const halfT = room.wallThickness / 2;

  switch (wall) {
    case 'north':
      return {
        wall,
        position: [0, 0, -(halfL + halfT)],
        rotationY: 0,
        outwardNormal: [0, 0, -1],
        span: room.width + room.wallThickness * 2,
      };
    case 'south':
      return {
        wall,
        position: [0, 0, halfL + halfT],
        rotationY: Math.PI,
        outwardNormal: [0, 0, 1],
        span: room.width + room.wallThickness * 2,
      };
    case 'west':
      return {
        wall,
        position: [-(halfW + halfT), 0, 0],
        rotationY: Math.PI / 2,
        outwardNormal: [-1, 0, 0],
        span: room.length,
      };
    case 'east':
      return {
        wall,
        position: [halfW + halfT, 0, 0],
        rotationY: -Math.PI / 2,
        outwardNormal: [1, 0, 0],
        span: room.length,
      };
  }
}

/** Clamps an opening cleanly inside its host wall's interior bounds and room height */
export function clampOpeningToWall(
  opening: Opening,
  room: Pick<RoomConfig, 'width' | 'length' | 'height'>,
): Opening {
  const interiorSpan = getWallSpan(room, opening.wall);
  const edgeMargin = 0.12;
  const maxOpeningWidth = Math.max(0.45, interiorSpan - edgeMargin * 2);
  const width = clampNumber(opening.width, 0.45, maxOpeningWidth);

  const sillHeight =
    opening.type === 'door' ? 0 : clampNumber(opening.sillHeight, 0.2, Math.max(0.2, room.height - 0.6));

  const maxHeight = Math.max(0.5, room.height - sillHeight - 0.12);
  const height = clampNumber(opening.height, 0.5, maxHeight);

  const maxOffset = Math.max(edgeMargin, interiorSpan - width - edgeMargin);
  const offsetFromStart = clampNumber(opening.offsetFromStart, edgeMargin, maxOffset);

  if (opening.type === 'door') {
    const hinge: DoorHingeSide = opening.hinge === 'right' ? 'right' : 'left';
    const swing: DoorSwingDirection = opening.swing === 'outward' ? 'outward' : 'inward';
    const openAngleDeg = clampNumber(opening.openAngleDeg ?? 90, 30, 120);
    return {
      ...opening,
      width,
      height,
      sillHeight,
      offsetFromStart,
      hinge,
      swing,
      openAngleDeg,
    };
  }

  return {
    ...opening,
    width,
    height,
    sillHeight,
    offsetFromStart,
  };
}

/**
 * Splits a rectangular wall into exact watertight rectangular segments around doors and windows.
 * Avoids heavy CSG operations while keeping triangle counts minimal.
 */
export function computeWallSegments(
  room: Pick<RoomConfig, 'width' | 'length' | 'height' | 'wallThickness' | 'openings'>,
  wall: WallId,
): { segments: WallBoxSegment[]; openings: NormalizedOpening[] } {
  const transform = getWallWorldTransform(room, wall);
  const totalSpan = transform.span;
  const interiorSpan = getWallSpan(room, wall);
  const cornerExtra = (totalSpan - interiorSpan) / 2;

  const wallOpenings = room.openings
    .filter((o) => o.wall === wall)
    .map((o) => clampOpeningToWall(o, room))
    .sort((a, b) => a.offsetFromStart - b.offsetFromStart);

  // De-overlap openings monotonically along the wall span
  const nonOverlapping: Opening[] = [];
  let minAllowedStart = 0.1;
  for (const op of wallOpenings) {
    const start = Math.max(op.offsetFromStart, minAllowedStart);
    const end = Math.min(start + op.width, interiorSpan - 0.1);
    if (end - start >= 0.35) {
      nonOverlapping.push({
        ...op,
        offsetFromStart: start,
        width: end - start,
      });
      minAllowedStart = end + 0.08;
    }
  }

  const segments: WallBoxSegment[] = [];
  const normalizedOpenings: NormalizedOpening[] = [];
  let cursor = 0; // 0 .. totalSpan along wall left->right

  for (const op of nonOverlapping) {
    const opStart = cornerExtra + op.offsetFromStart;
    const opEnd = opStart + op.width;

    // Solid full-height span before this opening
    if (opStart - cursor > 0.005) {
      const segW = opStart - cursor;
      segments.push({
        centerU: cursor + segW / 2 - totalSpan / 2,
        centerY: room.height / 2,
        width: segW,
        height: room.height,
      });
    }

    const opCenterU = opStart + op.width / 2 - totalSpan / 2;

    // Sill segment below window
    if (op.sillHeight > 0.01) {
      segments.push({
        centerU: opCenterU,
        centerY: op.sillHeight / 2,
        width: op.width,
        height: op.sillHeight,
      });
    }

    // Lintel segment above opening
    const topEdge = op.sillHeight + op.height;
    const lintelHeight = room.height - topEdge;
    if (lintelHeight > 0.01) {
      segments.push({
        centerU: opCenterU,
        centerY: topEdge + lintelHeight / 2,
        width: op.width,
        height: lintelHeight,
      });
    }

    normalizedOpenings.push({
      ...op,
      centerU: opCenterU,
      centerY: op.sillHeight + op.height / 2,
    });

    cursor = opEnd;
  }

  // Trailing solid span after last opening
  if (totalSpan - cursor > 0.005) {
    const segW = totalSpan - cursor;
    segments.push({
      centerU: cursor + segW / 2 - totalSpan / 2,
      centerY: room.height / 2,
      width: segW,
      height: room.height,
    });
  }

  return { segments, openings: normalizedOpenings };
}

/**
 * Determines which walls should drop to cutaway height so the camera always has an
 * unobstructed architectural diorama view of the room interior.
 */
export function computeWallCutaway(
  cameraPosition: readonly [number, number, number],
  room: Pick<RoomConfig, 'width' | 'length' | 'wallThickness'>,
  enabled: boolean,
): Record<WallId, WallVisibilityState> {
  if (!enabled) {
    return { north: 'full', south: 'full', west: 'full', east: 'full' };
  }

  const result: Record<WallId, WallVisibilityState> = {
    north: 'full',
    south: 'full',
    west: 'full',
    east: 'full',
  };

  for (const wall of WALL_IDS) {
    const { position, outwardNormal } = getWallWorldTransform(room, wall);
    const dx = cameraPosition[0] - position[0];
    const dz = cameraPosition[2] - position[2];
    const dot = dx * outwardNormal[0] + dz * outwardNormal[2];
    // If the camera lies on the outside side of this wall, cut it away cleanly
    if (dot > 0.25) {
      result[wall] = 'cutaway';
    }
  }

  return result;
}

/**
 * Converts wall-local coordinates `(localU, localZ)` into world `(x, z)`.
 * `localU`: horizontal position along wall (`0` = wall midpoint).
 * `localZ`: signed offset along wall's inward normal (`+wallThickness/2` = interior room face).
 */
export function wallLocalToWorldXZ(
  room: Pick<RoomConfig, 'width' | 'length' | 'wallThickness'>,
  wall: WallId,
  localU: number,
  localZ: number,
): [number, number] {
  const transform = getWallWorldTransform(room, wall);
  const cos = Math.cos(transform.rotationY);
  const sin = Math.sin(transform.rotationY);
  return [
    transform.position[0] + localU * cos + localZ * sin,
    transform.position[2] - localU * sin + localZ * cos,
  ];
}

export interface DoorClearanceZone {
  openingId: string;
  wall: WallId;
  hingeSide: DoorHingeSide;
  swing: DoorSwingDirection;
  openAngleDeg: number;
  leafRadius: number;
  height: number;
  /** World XZ hinge pivot point */
  hingeWorld: [number, number];
  /** World XZ convex polygon approximating the swept door leaf sector (for SAT collision) */
  sectorPolygonWorld: Array<[number, number]>;
  /** Wall-local 3D polyline points `[u, y, z]` relative to OpeningAssembly origin for rendering */
  localArcPoints: Array<[number, number, number]>;
}

/**
 * Computes exact world-space and wall-local door swing clearance geometry
 * from hinge side (`left` | `right`), swing direction (`inward` | `outward`), and opening angle.
 */
export function computeDoorClearanceZone(
  opening: Opening,
  room: Pick<RoomConfig, 'width' | 'length' | 'height' | 'wallThickness'>,
): DoorClearanceZone {
  const clamped = clampOpeningToWall(opening, room);
  const transform = getWallWorldTransform(room, clamped.wall);
  const interiorSpan = getWallSpan(room, clamped.wall);
  const cornerExtra = (transform.span - interiorSpan) / 2;
  const centerU = cornerExtra + clamped.offsetFromStart + clamped.width / 2 - transform.span / 2;

  const hingeSide: DoorHingeSide = clamped.hinge === 'right' ? 'right' : 'left';
  const swing: DoorSwingDirection = clamped.swing === 'outward' ? 'outward' : 'inward';
  const openAngleDeg = clampNumber(clamped.openAngleDeg ?? 90, 30, 120);
  const angleRad = degToRad(openAngleDeg);

  const frameThick = 0.045;
  const leafRadius = Math.max(0.25, clamped.width - frameThick * 2);

  // Relative to OpeningAssembly origin [centerU, 0, 0]
  const relHingeU = hingeSide === 'left' ? -leafRadius / 2 : leafRadius / 2;
  const relFaceZ = swing === 'inward' ? room.wallThickness / 2 : -room.wallThickness / 2;
  const dirU = hingeSide === 'left' ? 1 : -1;
  const dirZ = swing === 'inward' ? 1 : -1;

  const steps = 12;
  const localArcPoints: Array<[number, number, number]> = [[relHingeU, 0.02, relFaceZ]];
  const sectorPolygonWorld: Array<[number, number]> = [
    wallLocalToWorldXZ(room, clamped.wall, centerU + relHingeU, relFaceZ),
  ];

  // Sample arc points cleanly (<= 120° means hinge + arc vertices form a strictly convex sector!)
  const polySteps = 8;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * angleRad;
    const u = relHingeU + dirU * Math.cos(a) * leafRadius;
    const z = relFaceZ + dirZ * Math.sin(a) * leafRadius;
    localArcPoints.push([u, 0.02, z]);
  }
  localArcPoints.push([relHingeU, 0.02, relFaceZ]);

  for (let i = 0; i <= polySteps; i++) {
    const a = (i / polySteps) * angleRad;
    const u = centerU + relHingeU + dirU * Math.cos(a) * leafRadius;
    const z = relFaceZ + dirZ * Math.sin(a) * leafRadius;
    sectorPolygonWorld.push(wallLocalToWorldXZ(room, clamped.wall, u, z));
  }

  return {
    openingId: clamped.id,
    wall: clamped.wall,
    hingeSide,
    swing,
    openAngleDeg,
    leafRadius,
    height: clamped.height,
    hingeWorld: wallLocalToWorldXZ(room, clamped.wall, centerU + relHingeU, relFaceZ),
    sectorPolygonWorld,
    localArcPoints,
  };
}
