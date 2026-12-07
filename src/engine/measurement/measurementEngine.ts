import type {
  CatalogItem,
  Dimensions3D,
  FurnitureInstance,
  RoomConfig,
  WallId,
} from '@/types/scene';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';
import { computeOBBClearance2D, createOBB2D } from '@/engine/geometry/obb2d';
import { roundTo } from '@/utils/units';

export type MeasurementCatalogLookup = (catalogId: string) => CatalogItem | undefined;

export interface PointToPointMeasurement {
  /** Horizontal floor-projected distance in XZ plane (meters) */
  horizontalDistance: number;
  /** Absolute vertical elevation difference |y2 - y1| (meters) */
  verticalDelta: number;
  /** Exact 3D Euclidean distance (meters) */
  euclideanDistance: number;
  midpoint: [number, number, number];
}

export interface WallClearanceLine {
  wall: WallId;
  /** Shortest orthogonal distance from rotated object footprint to interior wall face (meters) */
  distance: number;
  from: [number, number, number];
  to: [number, number, number];
  midpoint: [number, number, number];
}

export type LocalGapEstimate = 'comfortable-gap' | 'moderate-gap' | 'narrow-gap';

export interface NeighborClearanceInfo {
  neighborId: string;
  neighborName: string;
  /** Shortest XZ distance between the two oriented bounding boxes (meters) */
  distance: number;
  from: [number, number, number];
  to: [number, number, number];
  midpoint: [number, number, number];
  /**
   * Approximate local spacing category based solely on pairwise OBB gap.
   * Explicitly NOT a full room pathfinding or building safety code certification.
   */
  gapEstimate: LocalGapEstimate;
}

export interface RoomSpatialMetrics {
  floorAreaSqM: number;
  perimeterM: number;
  volumeCubicM: number;
}

const FALLBACK_DIMS: Dimensions3D = { width: 0.8, depth: 0.8, height: 0.8 };

/**
 * Pure world-space distance between two 3D points in meters.
 * Completely independent of camera projection, FOV, or viewport zoom.
 */
export function computePointToPointMeasurement(
  start: readonly [number, number, number],
  end: readonly [number, number, number],
): PointToPointMeasurement {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horizontalDistance = roundTo(Math.hypot(dx, dz), 4);
  const verticalDelta = roundTo(Math.abs(dy), 4);
  const euclideanDistance = roundTo(Math.hypot(dx, dy, dz), 4);

  return {
    horizontalDistance,
    verticalDelta,
    euclideanDistance,
    midpoint: [
      roundTo((start[0] + end[0]) / 2, 4),
      roundTo((start[1] + end[1]) / 2, 4),
      roundTo((start[2] + end[2]) / 2, 4),
    ],
  };
}

export function computeRoomSpatialMetrics(
  room: Pick<RoomConfig, 'width' | 'length' | 'height'>,
): RoomSpatialMetrics {
  const floorAreaSqM = roundTo(Math.max(0, room.width * room.length), 3);
  const perimeterM = roundTo(2 * (room.width + room.length), 3);
  const volumeCubicM = roundTo(floorAreaSqM * room.height, 3);
  return { floorAreaSqM, perimeterM, volumeCubicM };
}

/**
 * Computes exact orthogonal clearances from an object's rotated OBB to all 4 interior walls.
 */
export function computeObjectWallClearances(
  instance: FurnitureInstance,
  room: Pick<RoomConfig, 'width' | 'length'>,
  getCatalogItem: MeasurementCatalogLookup,
): Record<WallId, WallClearanceLine> {
  const cat = getCatalogItem(instance.catalogId);
  const dims = getScaledDimensions(cat?.dimensions ?? FALLBACK_DIMS, instance.scale);
  const obb = createOBB2D(
    instance.position[0],
    instance.position[2],
    dims.width,
    dims.depth,
    instance.rotationY,
  );

  const halfW = room.width / 2;
  const halfL = room.length / 2;
  const lineY = Math.max(0.03, instance.position[1] + 0.03);

  const cx = instance.position[0];
  const cz = instance.position[2];

  const distWest = roundTo(Math.max(0, obb.aabb.minX - -halfW), 4);
  const distEast = roundTo(Math.max(0, halfW - obb.aabb.maxX), 4);
  const distNorth = roundTo(Math.max(0, obb.aabb.minZ - -halfL), 4);
  const distSouth = roundTo(Math.max(0, halfL - obb.aabb.maxZ), 4);

  return {
    north: {
      wall: 'north',
      distance: distNorth,
      from: [cx, lineY, obb.aabb.minZ],
      to: [cx, lineY, -halfL],
      midpoint: [cx, lineY, (obb.aabb.minZ + -halfL) / 2],
    },
    south: {
      wall: 'south',
      distance: distSouth,
      from: [cx, lineY, obb.aabb.maxZ],
      to: [cx, lineY, halfL],
      midpoint: [cx, lineY, (obb.aabb.maxZ + halfL) / 2],
    },
    west: {
      wall: 'west',
      distance: distWest,
      from: [obb.aabb.minX, lineY, cz],
      to: [-halfW, lineY, cz],
      midpoint: [(obb.aabb.minX + -halfW) / 2, lineY, cz],
    },
    east: {
      wall: 'east',
      distance: distEast,
      from: [obb.aabb.maxX, lineY, cz],
      to: [halfW, lineY, cz],
      midpoint: [(obb.aabb.maxX + halfW) / 2, lineY, cz],
    },
  };
}

function classifyLocalGap(distanceMeters: number): LocalGapEstimate {
  if (distanceMeters >= 0.75) return 'comfortable-gap';
  if (distanceMeters >= 0.5) return 'moderate-gap';
  return 'narrow-gap';
}

/**
 * Computes shortest local gaps between `instance` and nearby visible furniture items.
 * Note: Returns pairwise local clearance estimates only — never claims full walkway or building-code compliance.
 */
export function computeNearestObjectClearances(
  instance: FurnitureInstance,
  furniture: readonly FurnitureInstance[],
  getCatalogItem: MeasurementCatalogLookup,
  maxCount = 2,
): NeighborClearanceInfo[] {
  const cat = getCatalogItem(instance.catalogId);
  const dims = getScaledDimensions(cat?.dimensions ?? FALLBACK_DIMS, instance.scale);
  const obbA = createOBB2D(
    instance.position[0],
    instance.position[2],
    dims.width,
    dims.depth,
    instance.rotationY,
  );
  const lineY = Math.max(0.035, instance.position[1] + 0.035);

  const results: NeighborClearanceInfo[] = [];

  for (const other of furniture) {
    if (
      other.id === instance.id ||
      other.visible === false ||
      other.parentId === instance.id ||
      instance.parentId === other.id ||
      other.surfaceType === 'rug' ||
      other.surfaceType === 'wall'
    ) {
      continue;
    }

    const otherCat = getCatalogItem(other.catalogId);
    const otherDims = getScaledDimensions(otherCat?.dimensions ?? FALLBACK_DIMS, other.scale);
    const obbB = createOBB2D(
      other.position[0],
      other.position[2],
      otherDims.width,
      otherDims.depth,
      other.rotationY,
    );

    const clearance = computeOBBClearance2D(obbA, obbB);
    if (clearance.distance <= 0.005 || clearance.distance > 3.5) {
      continue;
    }

    const d = roundTo(clearance.distance, 4);
    results.push({
      neighborId: other.id,
      neighborName: other.name,
      distance: d,
      from: [clearance.pointA[0], lineY, clearance.pointA[1]],
      to: [clearance.pointB[0], lineY, clearance.pointB[1]],
      midpoint: [
        (clearance.pointA[0] + clearance.pointB[0]) / 2,
        lineY,
        (clearance.pointA[1] + clearance.pointB[1]) / 2,
      ],
      gapEstimate: classifyLocalGap(d),
    });
  }

  results.sort((a, b) => a.distance - b.distance);
  return results.slice(0, maxCount);
}
