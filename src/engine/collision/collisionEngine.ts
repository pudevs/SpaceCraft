import type {
  CatalogItem,
  FurnitureInstance,
  Opening,
  RoomConfig,
  ValidationIssue,
  ValidationSeverity,
} from '@/types/scene';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';
import {
  computeOBBClearance2D,
  createOBB2D,
  intersectsConvexPolygonOBB,
  intersectsOBB2D,
  intersectsVerticalRange,
  isOBBContainedInOBB,
  type OBB2D,
} from '@/engine/geometry/obb2d';
import {
  clampOpeningToWall,
  computeDoorClearanceZone,
  getWallSpan,
  getWallWorldTransform,
  wallLocalToWorldXZ,
} from '@/engine/geometry/roomGeometry';

export type CatalogLookupFn = (catalogId: string) => CatalogItem | undefined;

export interface PlacementValidationResult {
  severity: ValidationSeverity;
  issues: ValidationIssue[];
}

interface ResolvedVolume {
  instance: FurnitureInstance;
  catalog: CatalogItem | undefined;
  width: number;
  depth: number;
  height: number;
  minY: number;
  maxY: number;
  obb: OBB2D;
}

const FALLBACK_DIMS = { width: 0.8, depth: 0.8, height: 0.8 } as const;

function resolveVolume(instance: FurnitureInstance, getCatalog: CatalogLookupFn): ResolvedVolume {
  const catalog = getCatalog(instance.catalogId);
  const dims = getScaledDimensions(catalog?.dimensions ?? FALLBACK_DIMS, instance.scale);
  const minY = instance.position[1];
  const maxY = minY + dims.height;
  const obb = createOBB2D(
    instance.position[0],
    instance.position[2],
    dims.width,
    dims.depth,
    instance.rotationY,
  );

  return {
    instance,
    catalog,
    width: dims.width,
    depth: dims.depth,
    height: dims.height,
    minY,
    maxY,
    obb,
  };
}

function checkInsideRoomBounds(vol: ResolvedVolume, room: RoomConfig): boolean {
  const halfW = room.width / 2 + 0.006;
  const halfL = room.length / 2 + 0.006;
  for (const [cx, cz] of vol.obb.corners) {
    if (Math.abs(cx) > halfW || Math.abs(cz) > halfL) {
      return false;
    }
  }
  return true;
}

function checkWallMountedOpeningConflict(
  vol: ResolvedVolume,
  room: RoomConfig,
): Opening | null {
  const hostWall = vol.instance.hostWall;
  if (!hostWall) return null;
  if (vol.catalog?.proceduralKind === 'curtains') return null;

  const interiorSpan = getWallSpan(room, hostWall);
  const halfSpan = interiorSpan / 2;
  // Determine wall-local horizontal interval [itemStart, itemEnd] from wall start edge (0..interiorSpan)
  let offsetCenterFromStart: number;
  if (hostWall === 'north') {
    offsetCenterFromStart = vol.instance.position[0] + halfSpan;
  } else if (hostWall === 'south') {
    offsetCenterFromStart = halfSpan - vol.instance.position[0];
  } else if (hostWall === 'west') {
    offsetCenterFromStart = halfSpan - vol.instance.position[2];
  } else {
    offsetCenterFromStart = vol.instance.position[2] + halfSpan;
  }

  const itemStart = offsetCenterFromStart - vol.width / 2;
  const itemEnd = offsetCenterFromStart + vol.width / 2;

  for (const rawOp of room.openings) {
    if (rawOp.wall !== hostWall) continue;
    const op = clampOpeningToWall(rawOp, room);
    const opStart = op.offsetFromStart;
    const opEnd = op.offsetFromStart + op.width;
    const horizOverlap = Math.min(itemEnd, opEnd) - Math.max(itemStart, opStart) > 0.01;
    const vertOverlap = intersectsVerticalRange(
      vol.minY,
      vol.maxY,
      op.sillHeight,
      op.sillHeight + op.height,
      0.01,
    );
    if (horizOverlap && vertOverlap) {
      return op;
    }
  }
  return null;
}

function checkWindowSillObstruction(
  vol: ResolvedVolume,
  room: RoomConfig,
): Opening | null {
  if (vol.instance.surfaceType === 'wall' || vol.instance.surfaceType === 'rug') {
    return null;
  }

  for (const rawOp of room.openings) {
    if (rawOp.type !== 'window') continue;
    const win = clampOpeningToWall(rawOp, room);
    if (vol.maxY <= win.sillHeight + 0.025) {
      // Fits cleanly beneath window sill!
      continue;
    }

    const transform = getWallWorldTransform(room, win.wall);
    const interiorSpan = getWallSpan(room, win.wall);
    const cornerExtra = (transform.span - interiorSpan) / 2;
    const centerU = cornerExtra + win.offsetFromStart + win.width / 2 - transform.span / 2;
    const stripDepth = 0.22;
    const [wx, wz] = wallLocalToWorldXZ(
      room,
      win.wall,
      centerU,
      room.wallThickness / 2 + stripDepth / 2,
    );
    const winStripOBB = createOBB2D(wx, wz, win.width - 0.04, stripDepth, transform.rotationY);

    if (
      intersectsVerticalRange(vol.minY, vol.maxY, win.sillHeight, win.sillHeight + win.height, 0.02) &&
      intersectsOBB2D(vol.obb, winStripOBB, 0.005).intersects
    ) {
      return win;
    }
  }

  return null;
}

/**
 * Evaluates placement validity (`valid`, `warning`, or `invalid`) for a single furniture item
 * against room walls, ceiling height, door swing zones, windows, support surfaces, and neighbors.
 */
export function validateFurniturePlacement(params: {
  candidate: FurnitureInstance;
  furniture: readonly FurnitureInstance[];
  room: RoomConfig;
  getCatalogItem: CatalogLookupFn;
}): PlacementValidationResult {
  const { candidate, furniture, room, getCatalogItem } = params;
  const issues: ValidationIssue[] = [];
  const vol = resolveVolume(candidate, getCatalogItem);
  const surface = candidate.surfaceType ?? vol.catalog?.placementSurface ?? 'floor';
  const allowedSurfaces = vol.catalog?.allowedSurfaces ?? [vol.catalog?.placementSurface ?? 'floor'];

  // 1. Room boundary & wall penetration check
  if (!checkInsideRoomBounds(vol, room)) {
    issues.push({
      code: 'out-of-bounds',
      severity: 'invalid',
      message: `${candidate.name} extends outside the room walls.`,
      targetId: candidate.id,
    });
  }

  // 2. Ceiling & floor vertical limits
  if (vol.minY < -0.005) {
    issues.push({
      code: 'unsupported-surface',
      severity: 'invalid',
      message: `${candidate.name} cannot be placed below floor elevation.`,
      targetId: candidate.id,
    });
  }
  if (vol.maxY > room.height + 0.005) {
    issues.push({
      code: 'ceiling-exceeded',
      severity: 'invalid',
      message: `${candidate.name} (${vol.maxY.toFixed(2)} m) exceeds room ceiling (${room.height.toFixed(2)} m).`,
      targetId: candidate.id,
    });
  }

  // 3. Surface placement & parent-support check
  if (!allowedSurfaces.includes(surface)) {
    issues.push({
      code: 'unsupported-surface',
      severity: 'invalid',
      message: `${candidate.name} requires a ${allowedSurfaces.join(' or ')} surface.`,
      targetId: candidate.id,
    });
  } else if (surface === 'wall') {
    if (!candidate.hostWall) {
      issues.push({
        code: 'unsupported-surface',
        severity: 'invalid',
        message: `${candidate.name} must be mounted on an interior wall.`,
        targetId: candidate.id,
      });
    } else {
      const openingConflict = checkWallMountedOpeningConflict(vol, room);
      if (openingConflict) {
        issues.push({
          code: 'unsupported-surface',
          severity: 'invalid',
          message: `${candidate.name} overlaps a ${openingConflict.type} opening on the ${candidate.hostWall} wall.`,
          targetId: candidate.id,
          relatedId: openingConflict.id,
        });
      }
    }
  } else if (surface === 'tabletop' || surface === 'shelf') {
    const host = candidate.parentId
      ? furniture.find((f) => f.id === candidate.parentId && f.id !== candidate.id && f.visible !== false)
      : undefined;
    if (!host) {
      issues.push({
        code: 'unsupported-surface',
        severity: 'invalid',
        message: `${candidate.name} must sit on a valid ${surface} surface.`,
        targetId: candidate.id,
      });
    } else {
      const hostVol = resolveVolume(host, getCatalogItem);
      const supportSpec = hostVol.catalog?.supportSurface;
      if (!supportSpec || !allowedSurfaces.includes(supportSpec.type)) {
        issues.push({
          code: 'unsupported-surface',
          severity: 'invalid',
          message: `${host.name} does not provide a compatible ${allowedSurfaces.join('/')} surface.`,
          targetId: candidate.id,
          relatedId: host.id,
        });
      } else {
        // Verify candidate elevation matches one of the host's support levels
        const matchesLevel = supportSpec.normalizedLevels.some((ratio) => {
          const levelY = hostVol.minY + hostVol.height * ratio;
          return Math.abs(vol.minY - levelY) <= 0.045;
        });
        if (!matchesLevel) {
          issues.push({
            code: 'unsupported-surface',
            severity: 'invalid',
            message: `${candidate.name} is not resting on ${host.name}'s surface level.`,
            targetId: candidate.id,
            relatedId: host.id,
          });
        } else if (!isOBBContainedInOBB(vol.obb, hostVol.obb, supportSpec.edgeInset, 0.015)) {
          issues.push({
            code: 'unsupported-surface',
            severity: 'invalid',
            message: `${candidate.name} overhangs past the edge of ${host.name}.`,
            targetId: candidate.id,
            relatedId: host.id,
          });
        }
      }
    }
  } else {
    // Floor or rug item must rest on the floor (y ≈ 0)
    if (vol.minY > 0.03) {
      issues.push({
        code: 'unsupported-surface',
        severity: 'invalid',
        message: `${candidate.name} must rest on the floor (elevation 0 m).`,
        targetId: candidate.id,
      });
    }
  }

  // 4. Door clearance check (inward swing sector + doorway entry threshold)
  const isThinFloorRug = surface === 'rug' && vol.maxY <= 0.03;
  if (!isThinFloorRug) {
    for (const rawOp of room.openings) {
      if (rawOp.type !== 'door') continue;
      const zone = computeDoorClearanceZone(rawOp, room);
      if (!intersectsVerticalRange(vol.minY, vol.maxY, 0, zone.height, 0.01)) {
        continue;
      }

      if (zone.swing === 'inward') {
        if (intersectsConvexPolygonOBB(zone.sectorPolygonWorld, vol.obb, 0.005)) {
          issues.push({
            code: 'door-blocked',
            severity: 'invalid',
            message: `${candidate.name} blocks the ${zone.wall} door swing clearance.`,
            targetId: candidate.id,
            relatedId: zone.openingId,
          });
        }
      } else {
        // Outward-swinging doors still require unobstructed threshold access inside the room
        const transform = getWallWorldTransform(room, zone.wall);
        const clampedDoor = clampOpeningToWall(rawOp, room);
        const interiorSpan = getWallSpan(room, zone.wall);
        const cornerExtra = (transform.span - interiorSpan) / 2;
        const centerU =
          cornerExtra + clampedDoor.offsetFromStart + clampedDoor.width / 2 - transform.span / 2;
        const [tx, tz] = wallLocalToWorldXZ(
          room,
          zone.wall,
          centerU,
          room.wallThickness / 2 + 0.2,
        );
        const thresholdOBB = createOBB2D(tx, tz, clampedDoor.width - 0.06, 0.4, transform.rotationY);
        if (intersectsOBB2D(vol.obb, thresholdOBB, 0.005).intersects) {
          issues.push({
            code: 'door-blocked',
            severity: 'invalid',
            message: `${candidate.name} obstructs access to the ${zone.wall} doorway.`,
            targetId: candidate.id,
            relatedId: zone.openingId,
          });
        }
      }
    }
  }

  // 5. Pairwise furniture overlap & clearance checks
  for (const other of furniture) {
    if (other.id === candidate.id || other.visible === false) continue;

    // Direct parent-child support pair is governed by rule 3 above, not solid collision
    if (candidate.parentId === other.id || other.parentId === candidate.id) {
      continue;
    }

    const otherVol = resolveVolume(other, getCatalogItem);
    const otherSurface = other.surfaceType ?? otherVol.catalog?.placementSurface ?? 'floor';

    const candidateIsRug = surface === 'rug' && vol.height <= 0.035;
    const otherIsRug = otherSurface === 'rug' && otherVol.height <= 0.035;

    // Rug underneath standard floor furniture is explicitly valid!
    if ((candidateIsRug && !otherIsRug) || (!candidateIsRug && otherIsRug)) {
      continue;
    }

    // Two overlapping area rugs -> non-blocking warning
    if (candidateIsRug && otherIsRug) {
      if (intersectsOBB2D(vol.obb, otherVol.obb, 0.005).intersects) {
        issues.push({
          code: 'rug-overlap',
          severity: 'warning',
          message: `${candidate.name} overlaps with ${other.name}.`,
          targetId: candidate.id,
          relatedId: other.id,
        });
      }
      continue;
    }

    // Check 3D vertical interval overlap first (fast scalar check), then AABB + OBB SAT
    if (intersectsVerticalRange(vol.minY, vol.maxY, otherVol.minY, otherVol.maxY, 0.005)) {
      const hit = intersectsOBB2D(vol.obb, otherVol.obb, 0.004);
      if (hit.intersects) {
        issues.push({
          code: 'furniture-overlap',
          severity: 'invalid',
          message: `${candidate.name} collides with ${other.name}.`,
          targetId: candidate.id,
          relatedId: other.id,
        });
        continue;
      }
    }

    // Narrow walkway warning between major floor furniture pieces (excluding chairs tucked into desks/tables, lamps, plants)
    const isMajorFloorPiece =
      surface === 'floor' &&
      otherSurface === 'floor' &&
      vol.catalog?.category !== 'chair' &&
      otherVol.catalog?.category !== 'chair' &&
      vol.catalog?.category !== 'lighting' &&
      otherVol.catalog?.category !== 'lighting' &&
      vol.catalog?.category !== 'plant' &&
      otherVol.catalog?.category !== 'plant' &&
      !(
        (vol.catalog?.category === 'sofa' && otherVol.catalog?.category === 'table') ||
        (vol.catalog?.category === 'table' && otherVol.catalog?.category === 'sofa')
      );

    if (isMajorFloorPiece) {
      const gap = computeOBBClearance2D(vol.obb, otherVol.obb);
      if (gap.distance > 0.08 && gap.distance < 0.52) {
        issues.push({
          code: 'narrow-clearance',
          severity: 'warning',
          message: `Tight gap (${Math.round(gap.distance * 100)} cm) between ${candidate.name} and ${other.name}.`,
          targetId: candidate.id,
          relatedId: other.id,
        });
      }
    }
  }

  // 6. Window sill obstruction warning
  const blockedWin = checkWindowSillObstruction(vol, room);
  if (blockedWin) {
    issues.push({
      code: 'window-obstruction',
      severity: 'warning',
      message: `${candidate.name} rises above the ${blockedWin.wall} window sill (${Math.round(blockedWin.sillHeight * 100)} cm).`,
      targetId: candidate.id,
      relatedId: blockedWin.id,
    });
  }

  const hasInvalid = issues.some((i) => i.severity === 'invalid');
  const hasWarning = issues.some((i) => i.severity === 'warning');

  return {
    severity: hasInvalid ? 'invalid' : hasWarning ? 'warning' : 'valid',
    issues,
  };
}
