import type {
  CatalogItem,
  Dimensions3D,
  FurnitureInstance,
  RoomConfig,
  SurfaceType,
  WallId,
} from '@/types/scene';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';
import { createOBB2D, isPointInsideOBB2D } from '@/engine/geometry/obb2d';
import { clampNumber, roundTo } from '@/utils/units';

export type SurfaceCatalogLookup = (catalogId: string) => CatalogItem | undefined;

export interface ResolvedSurfacePlacement {
  position: [number, number, number];
  rotationY: number;
  surfaceType: SurfaceType;
  parentId: string | null;
  hostWall: WallId | null;
}

export interface Ray3D {
  origin: readonly [number, number, number];
  direction: readonly [number, number, number];
}

/**
 * Intersects a 3D ray with the 4 interior room walls (`y ∈ [0, room.height]`)
 * or falls back to the nearest wall to `fallbackXZ` (used in 2D top-down plan mode).
 */
export function resolveWallPlacement(params: {
  ray?: Ray3D;
  fallbackXZ: readonly [number, number];
  currentElevation: number;
  itemDimensions: Dimensions3D;
  room: Pick<RoomConfig, 'width' | 'length' | 'height'>;
  gridSize: number;
  snapEnabled: boolean;
}): ResolvedSurfacePlacement {
  const { ray, fallbackXZ, currentElevation, itemDimensions, room, gridSize, snapEnabled } = params;
  const halfW = room.width / 2;
  const halfL = room.length / 2;
  const depthOffset = itemDimensions.depth / 2 + 0.005;

  interface WallHit {
    wall: WallId;
    t: number;
    hitX: number;
    hitY: number;
    hitZ: number;
  }

  let bestHit: WallHit | null = null;

  // In 3D mode (non-vertical ray), intersect ray against interior wall planes facing the camera
  if (ray && Math.abs(ray.direction[1]) < 0.96) {
    const wallPlanes: Array<{
      wall: WallId;
      normal: [number, number, number];
      planeCoord: number;
      axis: 0 | 2;
    }> = [
      { wall: 'north', normal: [0, 0, 1], planeCoord: -halfL, axis: 2 },
      { wall: 'south', normal: [0, 0, -1], planeCoord: halfL, axis: 2 },
      { wall: 'west', normal: [1, 0, 0], planeCoord: -halfW, axis: 0 },
      { wall: 'east', normal: [-1, 0, 0], planeCoord: halfW, axis: 0 },
    ];

    for (const wp of wallPlanes) {
      // Prefer walls whose inward normal faces toward the ray origin (dot < 0 with ray direction)
      const dirDotNormal =
        ray.direction[0] * wp.normal[0] +
        ray.direction[1] * wp.normal[1] +
        ray.direction[2] * wp.normal[2];
      if (dirDotNormal >= -0.05) continue;

      const denom = ray.direction[wp.axis];
      if (Math.abs(denom) < 1e-6) continue;
      const t = (wp.planeCoord - ray.origin[wp.axis]) / denom;
      if (t <= 0) continue;

      const hx = ray.origin[0] + ray.direction[0] * t;
      const hy = ray.origin[1] + ray.direction[1] * t;
      const hz = ray.origin[2] + ray.direction[2] * t;

      const withinSpan =
        wp.axis === 2 ? Math.abs(hx) <= halfW + 0.25 : Math.abs(hz) <= halfL + 0.25;
      const withinHeight = hy >= -0.3 && hy <= room.height + 0.3;

      if (withinSpan && withinHeight && (!bestHit || t < bestHit.t)) {
        bestHit = { wall: wp.wall, t, hitX: hx, hitY: hy, hitZ: hz };
      }
    }
  }

  let chosenWall: WallId;
  let targetX = fallbackXZ[0];
  let targetZ = fallbackXZ[1];
  let targetBottomY = currentElevation;

  if (bestHit) {
    chosenWall = bestHit.wall;
    targetX = bestHit.hitX;
    targetZ = bestHit.hitZ;
    targetBottomY = bestHit.hitY - itemDimensions.height / 2;
  } else {
    // 2D plan view or steep top-down angle: snap to nearest interior wall from cursor XZ
    const dNorth = Math.abs(fallbackXZ[1] - -halfL);
    const dSouth = Math.abs(fallbackXZ[1] - halfL);
    const dWest = Math.abs(fallbackXZ[0] - -halfW);
    const dEast = Math.abs(fallbackXZ[0] - halfW);
    const minDist = Math.min(dNorth, dSouth, dWest, dEast);
    if (minDist === dNorth) chosenWall = 'north';
    else if (minDist === dSouth) chosenWall = 'south';
    else if (minDist === dWest) chosenWall = 'west';
    else chosenWall = 'east';
  }

  if (snapEnabled && gridSize > 0) {
    targetX = Math.round(targetX / gridSize) * gridSize;
    targetZ = Math.round(targetZ / gridSize) * gridSize;
    targetBottomY = Math.round(targetBottomY / gridSize) * gridSize;
  }

  const maxBottomY = Math.max(0.1, room.height - itemDimensions.height - 0.06);
  const clampedY = roundTo(clampNumber(targetBottomY, 0.15, maxBottomY), 4);
  const maxX = Math.max(0, halfW - itemDimensions.width / 2 - 0.06);
  const maxZ = Math.max(0, halfL - itemDimensions.width / 2 - 0.06);

  switch (chosenWall) {
    case 'north':
      return {
        position: [roundTo(clampNumber(targetX, -maxX, maxX), 4), clampedY, roundTo(-halfL + depthOffset, 4)],
        rotationY: 0,
        surfaceType: 'wall',
        parentId: null,
        hostWall: 'north',
      };
    case 'south':
      return {
        position: [roundTo(clampNumber(targetX, -maxX, maxX), 4), clampedY, roundTo(halfL - depthOffset, 4)],
        rotationY: Math.PI,
        surfaceType: 'wall',
        parentId: null,
        hostWall: 'south',
      };
    case 'west':
      return {
        position: [roundTo(-halfW + depthOffset, 4), clampedY, roundTo(clampNumber(targetZ, -maxZ, maxZ), 4)],
        rotationY: Math.PI / 2,
        surfaceType: 'wall',
        parentId: null,
        hostWall: 'west',
      };
    case 'east':
      return {
        position: [roundTo(halfW - depthOffset, 4), clampedY, roundTo(clampNumber(targetZ, -maxZ, maxZ), 4)],
        rotationY: -Math.PI / 2,
        surfaceType: 'wall',
        parentId: null,
        hostWall: 'east',
      };
  }
}

/**
 * Resolves tabletop or shelf support underneath `(worldX, worldZ)` (or via 3D ray height).
 * Returns supporting parent ID, clamped surface-contained coordinates, and exact shelf/top elevation.
 */
export function resolveSupportSurfacePlacement(params: {
  movingId: string;
  itemDimensions: Dimensions3D;
  itemRotationY: number;
  allowedSurfaces: readonly SurfaceType[];
  cursorXZ: readonly [number, number];
  preferredElevation?: number;
  furniture: readonly FurnitureInstance[];
  getCatalogItem: SurfaceCatalogLookup;
}): ResolvedSurfacePlacement | null {
  const {
    movingId,
    itemDimensions,
    itemRotationY,
    allowedSurfaces,
    cursorXZ,
    preferredElevation,
    furniture,
    getCatalogItem,
  } = params;

  const canUseTabletop = allowedSurfaces.includes('tabletop');
  const canUseShelf = allowedSurfaces.includes('shelf');
  if (!canUseTabletop && !canUseShelf) return null;

  let bestHost: {
    instance: FurnitureInstance;
    dims: Dimensions3D;
    surfaceType: 'tabletop' | 'shelf';
    levels: readonly number[];
    edgeInset: number;
    distToCenterSq: number;
  } | null = null;

  for (const cand of furniture) {
    if (cand.id === movingId || cand.parentId === movingId || cand.visible === false) continue;
    const cat = getCatalogItem(cand.catalogId);
    const support = cat?.supportSurface;
    if (!support) continue;
    if (support.type === 'tabletop' && !canUseTabletop) continue;
    if (support.type === 'shelf' && !canUseShelf) continue;

    const hostDims = getScaledDimensions(cat.dimensions, cand.scale);
    const hostOBB = createOBB2D(
      cand.position[0],
      cand.position[2],
      hostDims.width,
      hostDims.depth,
      cand.rotationY,
    );

    // Generous magnetic capture margin (-0.12m = 12cm outside edge) so dragging onto a table/shelf feels natural
    if (!isPointInsideOBB2D(cursorXZ[0], cursorXZ[1], hostOBB, -0.12)) {
      continue;
    }

    const dx = cursorXZ[0] - cand.position[0];
    const dz = cursorXZ[1] - cand.position[2];
    const distSq = dx * dx + dz * dz;

    if (!bestHost || distSq < bestHost.distToCenterSq) {
      bestHost = {
        instance: cand,
        dims: hostDims,
        surfaceType: support.type,
        levels: support.normalizedLevels,
        edgeInset: support.edgeInset,
        distToCenterSq: distSq,
      };
    }
  }

  if (!bestHost) return null;

  const host = bestHost.instance;
  const hostDims = bestHost.dims;
  const levels = bestHost.levels;

  // Select optimal shelf/top level that fits item height cleanly
  let selectedLevelY = host.position[1] + hostDims.height * (levels[levels.length - 1] ?? 1);
  const desiredY = preferredElevation ?? selectedLevelY;
  let bestLevelDiff = Infinity;

  for (let i = 0; i < levels.length; i++) {
    const ratio = levels[i]!;
    const levelY = host.position[1] + hostDims.height * ratio;
    const nextRatio = levels[i + 1];
    const headroom =
      nextRatio !== undefined
        ? hostDims.height * (nextRatio - ratio) - 0.028
        : Infinity;

    if (itemDimensions.height > headroom) {
      continue;
    }

    const diff = Math.abs(levelY - desiredY);
    if (diff < bestLevelDiff) {
      bestLevelDiff = diff;
      selectedLevelY = levelY;
    }
  }

  // Clamp item center inside host's local oriented frame so all 4 corners stay on the surface
  const relRot = itemRotationY - host.rotationY;
  const cosRel = Math.abs(Math.cos(relRot));
  const sinRel = Math.abs(Math.sin(relRot));
  const itemHalfU = (itemDimensions.width * cosRel + itemDimensions.depth * sinRel) / 2;
  const itemHalfV = (itemDimensions.width * sinRel + itemDimensions.depth * cosRel) / 2;

  const usableHalfU = Math.max(0, hostDims.width / 2 - bestHost.edgeInset - itemHalfU);
  const usableHalfV = Math.max(0, hostDims.depth / 2 - bestHost.edgeInset - itemHalfV);

  const cosHost = Math.cos(host.rotationY);
  const sinHost = Math.sin(host.rotationY);
  const axisU: [number, number] = [cosHost, -sinHost];
  const axisV: [number, number] = [sinHost, cosHost];

  const dx = cursorXZ[0] - host.position[0];
  const dz = cursorXZ[1] - host.position[2];
  const clampedU = clampNumber(dx * axisU[0] + dz * axisU[1], -usableHalfU, usableHalfU);
  const clampedV = clampNumber(dx * axisV[0] + dz * axisV[1], -usableHalfV, usableHalfV);

  const worldX = host.position[0] + axisU[0] * clampedU + axisV[0] * clampedV;
  const worldZ = host.position[2] + axisU[1] * clampedU + axisV[1] * clampedV;

  return {
    position: [roundTo(worldX, 4), roundTo(selectedLevelY, 4), roundTo(worldZ, 4)],
    rotationY: itemRotationY,
    surfaceType: bestHost.surfaceType,
    parentId: host.id,
    hostWall: null,
  };
}
