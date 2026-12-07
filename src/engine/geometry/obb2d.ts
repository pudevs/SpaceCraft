export type Vec2 = readonly [number, number];

export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OBB2D {
  centerX: number;
  centerZ: number;
  halfWidth: number;
  halfDepth: number;
  rotationY: number;
  /** Unit axis along local +X in world XZ */
  axisU: [number, number];
  /** Unit axis along local +Z in world XZ */
  axisV: [number, number];
  /** 4 world-space XZ corners in CCW order */
  corners: [[number, number], [number, number], [number, number], [number, number]];
  /** Cached axis-aligned bounding box for fast broad-phase rejection */
  aabb: AABB2D;
}

/**
 * Constructs a 2D Oriented Bounding Box in the right-handed Y-up XZ plane.
 * Three.js Y-rotation maps local (x, z) -> (x*cos + z*sin, -x*sin + z*cos).
 */
export function createOBB2D(
  centerX: number,
  centerZ: number,
  width: number,
  depth: number,
  rotationY: number,
): OBB2D {
  const halfWidth = Math.max(0.005, width / 2);
  const halfDepth = Math.max(0.005, depth / 2);
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);

  const axisU: [number, number] = [cos, -sin];
  const axisV: [number, number] = [sin, cos];

  const ux = axisU[0] * halfWidth;
  const uz = axisU[1] * halfWidth;
  const vx = axisV[0] * halfDepth;
  const vz = axisV[1] * halfDepth;

  const c0: [number, number] = [centerX - ux - vx, centerZ - uz - vz];
  const c1: [number, number] = [centerX + ux - vx, centerZ + uz - vz];
  const c2: [number, number] = [centerX + ux + vx, centerZ + uz + vz];
  const c3: [number, number] = [centerX - ux + vx, centerZ - uz + vz];

  const minX = Math.min(c0[0], c1[0], c2[0], c3[0]);
  const maxX = Math.max(c0[0], c1[0], c2[0], c3[0]);
  const minZ = Math.min(c0[1], c1[1], c2[1], c3[1]);
  const maxZ = Math.max(c0[1], c1[1], c2[1], c3[1]);

  return {
    centerX,
    centerZ,
    halfWidth,
    halfDepth,
    rotationY,
    axisU,
    axisV,
    corners: [c0, c1, c2, c3],
    aabb: { minX, maxX, minZ, maxZ },
  };
}

/**
 * Broad-phase AABB intersection check.
 * Uses positive `epsilon` so flush edge-touching boxes (`overlap === 0`) do NOT falsely collide.
 */
export function intersectsAABB2D(a: AABB2D, b: AABB2D, epsilon = 1e-4): boolean {
  return (
    a.maxX - b.minX > epsilon &&
    b.maxX - a.minX > epsilon &&
    a.maxZ - b.minZ > epsilon &&
    b.maxZ - a.minZ > epsilon
  );
}

/**
 * Checks whether vertical intervals `[minY1, maxY1]` and `[minY2, maxY2]` strictly overlap.
 * Flush stacking (`maxY1 === minY2`) yields `0 <= epsilon` -> false.
 */
export function intersectsVerticalRange(
  minY1: number,
  maxY1: number,
  minY2: number,
  maxY2: number,
  epsilon = 1e-4,
): boolean {
  return Math.min(maxY1, maxY2) - Math.max(minY1, minY2) > epsilon;
}

function projectCornersOnAxis(
  corners: readonly Vec2[],
  axis: Vec2,
): [minProj: number, maxProj: number] {
  let minP = Infinity;
  let maxP = -Infinity;
  for (const c of corners) {
    const p = c[0] * axis[0] + c[1] * axis[1];
    if (p < minP) minP = p;
    if (p > maxP) maxP = p;
  }
  return [minP, maxP];
}

export interface OBBIntersectionResult {
  intersects: boolean;
  /** Minimum penetration depth across all separating axes (0 if separated) */
  penetrationDepth: number;
}

/**
 * Narrow-phase 2D OBB intersection using Separating Axis Theorem (SAT).
 * Runs broad-phase AABB test first, then evaluates the 4 box normal axes.
 */
export function intersectsOBB2D(
  a: OBB2D,
  b: OBB2D,
  epsilon = 1e-4,
): OBBIntersectionResult {
  if (!intersectsAABB2D(a.aabb, b.aabb, epsilon)) {
    return { intersects: false, penetrationDepth: 0 };
  }

  const axes: readonly Vec2[] = [a.axisU, a.axisV, b.axisU, b.axisV];
  let minOverlap = Infinity;

  for (const axis of axes) {
    const [minA, maxA] = projectCornersOnAxis(a.corners, axis);
    const [minB, maxB] = projectCornersOnAxis(b.corners, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= epsilon) {
      return { intersects: false, penetrationDepth: 0 };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
    }
  }

  return { intersects: true, penetrationDepth: minOverlap };
}

/**
 * Returns true if every corner of `inner` lies inside `outer` (inset by `edgeInset` meters).
 * Used to verify that tabletop/shelf items do not overhang off their supporting surface.
 */
export function isOBBContainedInOBB(
  inner: OBB2D,
  outer: OBB2D,
  edgeInset = 0,
  tolerance = 0.005,
): boolean {
  const maxU = Math.max(0.01, outer.halfWidth - edgeInset) + tolerance;
  const maxV = Math.max(0.01, outer.halfDepth - edgeInset) + tolerance;

  for (const [cx, cz] of inner.corners) {
    const dx = cx - outer.centerX;
    const dz = cz - outer.centerZ;
    const localU = Math.abs(dx * outer.axisU[0] + dz * outer.axisU[1]);
    const localV = Math.abs(dx * outer.axisV[0] + dz * outer.axisV[1]);
    if (localU > maxU || localV > maxV) {
      return false;
    }
  }
  return true;
}

/** Returns true if point `(px, pz)` lies inside `obb` (with optional inset) */
export function isPointInsideOBB2D(
  px: number,
  pz: number,
  obb: OBB2D,
  edgeInset = 0,
): boolean {
  const dx = px - obb.centerX;
  const dz = pz - obb.centerZ;
  const localU = Math.abs(dx * obb.axisU[0] + dz * obb.axisU[1]);
  const localV = Math.abs(dx * obb.axisV[0] + dz * obb.axisV[1]);
  return localU <= obb.halfWidth - edgeInset + 1e-4 && localV <= obb.halfDepth - edgeInset + 1e-4;
}

/**
 * Computes the closest point on `obb` to world point `(px, pz)`.
 */
export function closestPointOnOBB2D(px: number, pz: number, obb: OBB2D): [number, number] {
  const dx = px - obb.centerX;
  const dz = pz - obb.centerZ;
  const localU = Math.max(-obb.halfWidth, Math.min(obb.halfWidth, dx * obb.axisU[0] + dz * obb.axisU[1]));
  const localV = Math.max(-obb.halfDepth, Math.min(obb.halfDepth, dx * obb.axisV[0] + dz * obb.axisV[1]));
  return [
    obb.centerX + obb.axisU[0] * localU + obb.axisV[0] * localV,
    obb.centerZ + obb.axisU[1] * localU + obb.axisV[1] * localV,
  ];
}

function pointToSegmentDistanceSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { distSq: number; closest: [number, number] } {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-12) {
    const dx = px - ax;
    const dz = pz - az;
    return { distSq: dx * dx + dz * dz, closest: [ax, az] };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  const dx = px - cx;
  const dz = pz - cz;
  return { distSq: dx * dx + dz * dz, closest: [cx, cz] };
}

/**
 * Computes exact shortest XZ clearance distance and witness points between two 2D OBBs.
 * Returns `distance = 0` when overlapping.
 */
export function computeOBBClearance2D(
  a: OBB2D,
  b: OBB2D,
): { distance: number; pointA: [number, number]; pointB: [number, number] } {
  if (intersectsOBB2D(a, b, 1e-5).intersects) {
    return {
      distance: 0,
      pointA: [a.centerX, a.centerZ],
      pointB: [b.centerX, b.centerZ],
    };
  }

  let bestDistSq = Infinity;
  let bestA: [number, number] = [a.centerX, a.centerZ];
  let bestB: [number, number] = [b.centerX, b.centerZ];

  for (const cornerA of a.corners) {
    for (let i = 0; i < 4; i++) {
      const e0 = b.corners[i]!;
      const e1 = b.corners[(i + 1) % 4]!;
      const res = pointToSegmentDistanceSq(cornerA[0], cornerA[1], e0[0], e0[1], e1[0], e1[1]);
      if (res.distSq < bestDistSq) {
        bestDistSq = res.distSq;
        bestA = [cornerA[0], cornerA[1]];
        bestB = res.closest;
      }
    }
  }

  for (const cornerB of b.corners) {
    for (let i = 0; i < 4; i++) {
      const e0 = a.corners[i]!;
      const e1 = a.corners[(i + 1) % 4]!;
      const res = pointToSegmentDistanceSq(cornerB[0], cornerB[1], e0[0], e0[1], e1[0], e1[1]);
      if (res.distSq < bestDistSq) {
        bestDistSq = res.distSq;
        bestA = res.closest;
        bestB = [cornerB[0], cornerB[1]];
      }
    }
  }

  return {
    distance: Math.sqrt(bestDistSq),
    pointA: bestA,
    pointB: bestB,
  };
}

/**
 * Convex polygon vs OBB SAT intersection test (used for architectural door swing sectors).
 */
export function intersectsConvexPolygonOBB(
  polygon: readonly Vec2[],
  obb: OBB2D,
  epsilon = 1e-4,
): boolean {
  if (polygon.length < 3) return false;

  const axes: Vec2[] = [obb.axisU, obb.axisV];
  for (let i = 0; i < polygon.length; i++) {
    const p0 = polygon[i]!;
    const p1 = polygon[(i + 1) % polygon.length]!;
    const ex = p1[0] - p0[0];
    const ez = p1[1] - p0[1];
    const len = Math.hypot(ex, ez);
    if (len > 1e-6) {
      axes.push([-ez / len, ex / len]);
    }
  }

  for (const axis of axes) {
    const [minPoly, maxPoly] = projectCornersOnAxis(polygon, axis);
    const [minBox, maxBox] = projectCornersOnAxis(obb.corners, axis);
    if (Math.min(maxPoly, maxBox) - Math.max(minPoly, minBox) <= epsilon) {
      return false;
    }
  }
  return true;
}
