import type {
  Dimensions3D,
  RoomConfig,
  RotationSnapAngle,
  SnapGridSize,
  SnapGuideLine,
} from '@/types/scene';
import { getRotatedFootprintHalfExtents } from '@/engine/geometry/furnitureBounds';
import { clampNumber, degToRad, roundTo } from '@/utils/units';

export interface SnapTargetObject {
  id: string;
  position: readonly [number, number, number];
  dimensions: Dimensions3D;
  rotationY: number;
}

export interface SnapLockAxis {
  /** World X or Z coordinate of the active snap anchor line */
  anchorCoord: number;
  /** Resulting snapped center coordinate of the moving object */
  snappedCenter: number;
  guideStart: [number, number, number];
  guideEnd: [number, number, number];
  kind: 'wall' | 'object';
}

export interface SnapMemoryState {
  lockX: SnapLockAxis | null;
  lockZ: SnapLockAxis | null;
}

export interface SnappingConfig {
  enabled: boolean;
  gridSize: SnapGridSize;
  wallSnapEnabled: boolean;
  /** Desired gap from interior wall face in meters (default 0) */
  wallOffset: number;
  objectSnapEnabled: boolean;
  /** Distance threshold to acquire a snap (meters) */
  enterThreshold?: number;
  /** Distance threshold to release an existing snap lock — prevents jitter near competing lines */
  exitThreshold?: number;
  /** Maximum distance to consider neighbor objects for alignment (meters) */
  neighborRadius?: number;
}

export interface SnapPositionResult {
  position: [number, number, number];
  guides: SnapGuideLine[];
  memory: SnapMemoryState;
  snappedX: boolean;
  snappedZ: boolean;
}

export function createEmptySnapMemory(): SnapMemoryState {
  return { lockX: null, lockZ: null };
}

export function snapValueToGrid(value: number, gridSize: number): number {
  if (!Number.isFinite(gridSize) || gridSize <= 0) return value;
  return roundTo(Math.round(value / gridSize) * gridSize, 4);
}

/**
 * Snaps a rotation angle (in radians) to 15°, 45°, 90°, or leaves free when snapAngleDeg === 0.
 */
export function snapRotationRadians(
  rawRadians: number,
  snapAngleDeg: RotationSnapAngle,
  enabled = true,
): number {
  if (!enabled || snapAngleDeg === 0) {
    return rawRadians;
  }
  const step = degToRad(snapAngleDeg);
  return roundTo(Math.round(rawRadians / step) * step, 6);
}

interface CandidateSnap {
  deltaAbs: number;
  snappedCenter: number;
  anchorCoord: number;
  guideStart: [number, number, number];
  guideEnd: [number, number, number];
  kind: 'wall' | 'object';
}

/**
 * Evaluates Grid, Wall, and Neighbor-Object snapping with anti-jitter hysteresis.
 * Pure TypeScript — zero React or Three.js dependencies.
 */
export function computeSnappedPosition(params: {
  rawPosition: readonly [number, number, number];
  movingId: string;
  dimensions: Dimensions3D;
  rotationY: number;
  room: Pick<RoomConfig, 'width' | 'length'>;
  neighbors: readonly SnapTargetObject[];
  config: SnappingConfig;
  previousMemory?: SnapMemoryState;
}): SnapPositionResult {
  const {
    rawPosition,
    movingId,
    dimensions,
    rotationY,
    room,
    neighbors,
    config,
    previousMemory = createEmptySnapMemory(),
  } = params;

  const { halfX, halfZ } = getRotatedFootprintHalfExtents(
    dimensions.width,
    dimensions.depth,
    rotationY,
  );

  const halfRoomW = room.width / 2;
  const halfRoomL = room.length / 2;
  const minWallClearance = 0.005;
  const maxAllowedX = Math.max(0, halfRoomW - halfX - minWallClearance);
  const maxAllowedZ = Math.max(0, halfRoomL - halfZ - minWallClearance);

  const rawX = rawPosition[0];
  const rawY = Math.max(0, rawPosition[1]);
  const rawZ = rawPosition[2];

  if (!config.enabled) {
    return {
      position: [
        roundTo(clampNumber(rawX, -maxAllowedX, maxAllowedX), 4),
        roundTo(rawY, 4),
        roundTo(clampNumber(rawZ, -maxAllowedZ, maxAllowedZ), 4),
      ],
      guides: [],
      memory: createEmptySnapMemory(),
      snappedX: false,
      snappedZ: false,
    };
  }

  const enterThreshold = config.enterThreshold ?? 0.08;
  const exitThreshold = config.exitThreshold ?? Math.max(enterThreshold * 1.38, enterThreshold + 0.025);
  const neighborRadius = config.neighborRadius ?? 4.0;
  const wallOffset = Math.max(0, config.wallOffset);
  const guideY = rawY + 0.025;

  let lockX: SnapLockAxis | null = null;
  let lockZ: SnapLockAxis | null = null;

  // 1. Check anti-jitter hysteresis on existing X lock
  if (previousMemory.lockX) {
    const drift = Math.abs(rawX - previousMemory.lockX.snappedCenter);
    if (drift <= exitThreshold) {
      lockX = previousMemory.lockX;
    }
  }

  // 2. Check anti-jitter hysteresis on existing Z lock
  if (previousMemory.lockZ) {
    const drift = Math.abs(rawZ - previousMemory.lockZ.snappedCenter);
    if (drift <= exitThreshold) {
      lockZ = previousMemory.lockZ;
    }
  }

  // 3. Evaluate fresh X candidates if not locked
  if (!lockX) {
    const candidatesX: CandidateSnap[] = [];

    if (config.wallSnapEnabled) {
      const westSnappedCenter = -halfRoomW + halfX + Math.max(minWallClearance, wallOffset);
      const eastSnappedCenter = halfRoomW - halfX - Math.max(minWallClearance, wallOffset);

      if (westSnappedCenter <= maxAllowedX + 1e-5) {
        const dWest = Math.abs(rawX - westSnappedCenter);
        if (dWest <= enterThreshold) {
          const wallFaceX = -halfRoomW + wallOffset;
          candidatesX.push({
            deltaAbs: dWest - 0.005, // Slight priority to wall snap
            snappedCenter: westSnappedCenter,
            anchorCoord: wallFaceX,
            guideStart: [wallFaceX, guideY, -halfRoomL],
            guideEnd: [wallFaceX, guideY, halfRoomL],
            kind: 'wall',
          });
        }
      }

      if (eastSnappedCenter >= -maxAllowedX - 1e-5) {
        const dEast = Math.abs(rawX - eastSnappedCenter);
        if (dEast <= enterThreshold) {
          const wallFaceX = halfRoomW - wallOffset;
          candidatesX.push({
            deltaAbs: dEast - 0.005,
            snappedCenter: eastSnappedCenter,
            anchorCoord: wallFaceX,
            guideStart: [wallFaceX, guideY, -halfRoomL],
            guideEnd: [wallFaceX, guideY, halfRoomL],
            kind: 'wall',
          });
        }
      }
    }

    if (config.objectSnapEnabled) {
      const movingAnchorsX = [
        { offset: -halfX }, // left edge
        { offset: 0 }, // center
        { offset: halfX }, // right edge
      ];

      for (const other of neighbors) {
        if (other.id === movingId) continue;
        const distXZ = Math.hypot(rawX - other.position[0], rawZ - other.position[2]);
        if (distXZ > neighborRadius) continue;

        const otherHalf = getRotatedFootprintHalfExtents(
          other.dimensions.width,
          other.dimensions.depth,
          other.rotationY,
        );
        const targetLinesX = [
          other.position[0] - otherHalf.halfX,
          other.position[0],
          other.position[0] + otherHalf.halfX,
        ];

        for (const mAnchor of movingAnchorsX) {
          const movingEdge = rawX + mAnchor.offset;
          for (const targetX of targetLinesX) {
            const diff = Math.abs(movingEdge - targetX);
            if (diff <= enterThreshold) {
              const snappedCenter = targetX - mAnchor.offset;
              if (Math.abs(snappedCenter) <= maxAllowedX + 1e-4) {
                const zMin = Math.min(rawZ - halfZ, other.position[2] - otherHalf.halfZ) - 0.15;
                const zMax = Math.max(rawZ + halfZ, other.position[2] + otherHalf.halfZ) + 0.15;
                candidatesX.push({
                  deltaAbs: diff,
                  snappedCenter,
                  anchorCoord: targetX,
                  guideStart: [targetX, guideY, Math.max(-halfRoomL, zMin)],
                  guideEnd: [targetX, guideY, Math.min(halfRoomL, zMax)],
                  kind: 'object',
                });
              }
            }
          }
        }
      }
    }

    candidatesX.sort((a, b) => a.deltaAbs - b.deltaAbs);
    const bestX = candidatesX[0];
    if (bestX) {
      lockX = {
        anchorCoord: bestX.anchorCoord,
        snappedCenter: bestX.snappedCenter,
        guideStart: bestX.guideStart,
        guideEnd: bestX.guideEnd,
        kind: bestX.kind,
      };
    }
  }

  // 4. Evaluate fresh Z candidates if not locked
  if (!lockZ) {
    const candidatesZ: CandidateSnap[] = [];

    if (config.wallSnapEnabled) {
      const northSnappedCenter = -halfRoomL + halfZ + Math.max(minWallClearance, wallOffset);
      const southSnappedCenter = halfRoomL - halfZ - Math.max(minWallClearance, wallOffset);

      if (northSnappedCenter <= maxAllowedZ + 1e-5) {
        const dNorth = Math.abs(rawZ - northSnappedCenter);
        if (dNorth <= enterThreshold) {
          const wallFaceZ = -halfRoomL + wallOffset;
          candidatesZ.push({
            deltaAbs: dNorth - 0.005,
            snappedCenter: northSnappedCenter,
            anchorCoord: wallFaceZ,
            guideStart: [-halfRoomW, guideY, wallFaceZ],
            guideEnd: [halfRoomW, guideY, wallFaceZ],
            kind: 'wall',
          });
        }
      }

      if (southSnappedCenter >= -maxAllowedZ - 1e-5) {
        const dSouth = Math.abs(rawZ - southSnappedCenter);
        if (dSouth <= enterThreshold) {
          const wallFaceZ = halfRoomL - wallOffset;
          candidatesZ.push({
            deltaAbs: dSouth - 0.005,
            snappedCenter: southSnappedCenter,
            anchorCoord: wallFaceZ,
            guideStart: [-halfRoomW, guideY, wallFaceZ],
            guideEnd: [halfRoomW, guideY, wallFaceZ],
            kind: 'wall',
          });
        }
      }
    }

    if (config.objectSnapEnabled) {
      const movingAnchorsZ = [{ offset: -halfZ }, { offset: 0 }, { offset: halfZ }];

      for (const other of neighbors) {
        if (other.id === movingId) continue;
        const distXZ = Math.hypot(rawX - other.position[0], rawZ - other.position[2]);
        if (distXZ > neighborRadius) continue;

        const otherHalf = getRotatedFootprintHalfExtents(
          other.dimensions.width,
          other.dimensions.depth,
          other.rotationY,
        );
        const targetLinesZ = [
          other.position[2] - otherHalf.halfZ,
          other.position[2],
          other.position[2] + otherHalf.halfZ,
        ];

        for (const mAnchor of movingAnchorsZ) {
          const movingEdge = rawZ + mAnchor.offset;
          for (const targetZ of targetLinesZ) {
            const diff = Math.abs(movingEdge - targetZ);
            if (diff <= enterThreshold) {
              const snappedCenter = targetZ - mAnchor.offset;
              if (Math.abs(snappedCenter) <= maxAllowedZ + 1e-4) {
                const xMin = Math.min(rawX - halfX, other.position[0] - otherHalf.halfX) - 0.15;
                const xMax = Math.max(rawX + halfX, other.position[0] + otherHalf.halfX) + 0.15;
                candidatesZ.push({
                  deltaAbs: diff,
                  snappedCenter,
                  anchorCoord: targetZ,
                  guideStart: [Math.max(-halfRoomW, xMin), guideY, targetZ],
                  guideEnd: [Math.min(halfRoomW, xMax), guideY, targetZ],
                  kind: 'object',
                });
              }
            }
          }
        }
      }
    }

    candidatesZ.sort((a, b) => a.deltaAbs - b.deltaAbs);
    const bestZ = candidatesZ[0];
    if (bestZ) {
      lockZ = {
        anchorCoord: bestZ.anchorCoord,
        snappedCenter: bestZ.snappedCenter,
        guideStart: bestZ.guideStart,
        guideEnd: bestZ.guideEnd,
        kind: bestZ.kind,
      };
    }
  }

  const finalX = clampNumber(
    lockX ? lockX.snappedCenter : snapValueToGrid(rawX, config.gridSize),
    -maxAllowedX,
    maxAllowedX,
  );
  const finalZ = clampNumber(
    lockZ ? lockZ.snappedCenter : snapValueToGrid(rawZ, config.gridSize),
    -maxAllowedZ,
    maxAllowedZ,
  );

  const guides: SnapGuideLine[] = [];
  if (lockX) {
    guides.push({
      axis: lockX.kind === 'wall' ? 'wall' : 'x',
      start: lockX.guideStart,
      end: lockX.guideEnd,
    });
  }
  if (lockZ) {
    guides.push({
      axis: lockZ.kind === 'wall' ? 'wall' : 'z',
      start: lockZ.guideStart,
      end: lockZ.guideEnd,
    });
  }

  return {
    position: [roundTo(finalX, 4), roundTo(rawY, 4), roundTo(finalZ, 4)],
    guides,
    memory: { lockX, lockZ },
    snappedX: lockX !== null,
    snappedZ: lockZ !== null,
  };
}
