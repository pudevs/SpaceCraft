import * as THREE from 'three';
import type { RoomConfig } from '@/types/scene';
import {
  computeDoorClearanceZone,
  type NormalizedOpening,
  type WallBoxSegment,
} from '@/engine/geometry/roomGeometry';
import { adjustHexBrightness } from '@/utils/color';

interface ColoredBoxPart {
  size: [number, number, number];
  /** Optional local translation BEFORE rotationY */
  localOffset?: [number, number, number];
  /** Optional Y rotation in radians */
  rotationY?: number;
  /** Final position in wall-local coordinates */
  position: [number, number, number];
  colorHex: string;
}

/**
 * Merges rectangular wall segments into a single BufferGeometry per wall
 * with continuous world-meter UVs so procedural wall textures never stretch on lintels/sills.
 */
export function buildWallSegmentsGeometry(
  segments: readonly WallBoxSegment[],
  wallSpan: number,
  wallThickness: number,
  uvRepeatScale = 1 / 2.4,
): THREE.BufferGeometry | null {
  if (segments.length === 0) return null;

  const chunks: Array<{ pos: Float32Array; norm: Float32Array; uv: Float32Array }> = [];
  let totalVerts = 0;

  for (const seg of segments) {
    if (seg.width <= 0.001 || seg.height <= 0.001) continue;
    const box = new THREE.BoxGeometry(seg.width, seg.height, wallThickness);
    const uvAttr = box.getAttribute('uv');
    const normAttr = box.getAttribute('normal');

    // Scale UVs cleanly by physical dimensions in meters
    const minU = seg.centerU - seg.width / 2 + wallSpan / 2;
    const minY = seg.centerY - seg.height / 2;
    for (let i = 0; i < uvAttr.count; i++) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      if (Math.abs(ny) > 0.5) {
        uvAttr.setXY(i, (minU + u * seg.width) * uvRepeatScale, v * wallThickness * uvRepeatScale);
      } else if (Math.abs(nx) > 0.5) {
        uvAttr.setXY(i, u * wallThickness * uvRepeatScale, (minY + v * seg.height) * uvRepeatScale);
      } else {
        uvAttr.setXY(
          i,
          (minU + u * seg.width) * uvRepeatScale,
          (minY + v * seg.height) * uvRepeatScale,
        );
      }
    }

    box.translate(seg.centerU, seg.centerY, 0);
    const expanded = box.index ? box.toNonIndexed() : box;
    const ePos = expanded.getAttribute('position');
    const eNorm = expanded.getAttribute('normal');
    const eUv = expanded.getAttribute('uv');
    const count = ePos.count;

    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i2 = i * 2;
      pos[i3] = ePos.getX(i);
      pos[i3 + 1] = ePos.getY(i);
      pos[i3 + 2] = ePos.getZ(i);
      norm[i3] = eNorm.getX(i);
      norm[i3 + 1] = eNorm.getY(i);
      norm[i3 + 2] = eNorm.getZ(i);
      uv[i2] = eUv.getX(i);
      uv[i2 + 1] = eUv.getY(i);
    }

    chunks.push({ pos, norm, uv });
    totalVerts += count;

    if (expanded !== box) expanded.dispose();
    box.dispose();
  }

  if (totalVerts === 0) return null;

  const mergedPos = new Float32Array(totalVerts * 3);
  const mergedNorm = new Float32Array(totalVerts * 3);
  const mergedUv = new Float32Array(totalVerts * 2);

  let cursor3 = 0;
  let cursor2 = 0;
  for (const chunk of chunks) {
    mergedPos.set(chunk.pos, cursor3);
    mergedNorm.set(chunk.norm, cursor3);
    mergedUv.set(chunk.uv, cursor2);
    cursor3 += chunk.pos.length;
    cursor2 += chunk.uv.length;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function mergeColoredBoxes(parts: readonly ColoredBoxPart[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;

  const chunks: Array<{ pos: Float32Array; norm: Float32Array; col: Float32Array }> = [];
  let totalFloats = 0;
  const tmpColor = new THREE.Color();

  for (const part of parts) {
    const [w, h, d] = part.size;
    if (w <= 0.001 || h <= 0.001 || d <= 0.001) continue;
    const box = new THREE.BoxGeometry(w, h, d);
    if (part.localOffset) {
      box.translate(part.localOffset[0], part.localOffset[1], part.localOffset[2]);
    }
    if (part.rotationY) {
      box.rotateY(part.rotationY);
    }
    box.translate(part.position[0], part.position[1], part.position[2]);

    const expanded = box.index ? box.toNonIndexed() : box;
    const ePos = expanded.getAttribute('position');
    const eNorm = expanded.getAttribute('normal');
    const count = ePos.count;

    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    tmpColor.set(part.colorHex);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = ePos.getX(i);
      pos[i3 + 1] = ePos.getY(i);
      pos[i3 + 2] = ePos.getZ(i);
      norm[i3] = eNorm.getX(i);
      norm[i3 + 1] = eNorm.getY(i);
      norm[i3 + 2] = eNorm.getZ(i);
      col[i3] = tmpColor.r;
      col[i3 + 1] = tmpColor.g;
      col[i3 + 2] = tmpColor.b;
    }

    chunks.push({ pos, norm, col });
    totalFloats += count * 3;

    if (expanded !== box) expanded.dispose();
    box.dispose();
  }

  if (totalFloats === 0) return null;

  const mergedPos = new Float32Array(totalFloats);
  const mergedNorm = new Float32Array(totalFloats);
  const mergedCol = new Float32Array(totalFloats);
  let cursor = 0;
  for (const c of chunks) {
    mergedPos.set(c.pos, cursor);
    mergedNorm.set(c.norm, cursor);
    mergedCol.set(c.col, cursor);
    cursor += c.pos.length;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Merges all static architectural wall trim (wall cap, baseboards, window frames & mullions,
 * door jambs, door leaf, and door handle) into 1 vertex-colored BufferGeometry per wall.
 */
export function buildWallTrimGeometry(params: {
  room: RoomConfig;
  wallSpan: number;
  segments: readonly WallBoxSegment[];
  openings: readonly NormalizedOpening[];
  is2D: boolean;
}): THREE.BufferGeometry | null {
  const { room, wallSpan, segments, openings, is2D } = params;
  const parts: ColoredBoxPart[] = [];
  const wallThickness = room.wallThickness;
  const frameDepth = wallThickness + 0.025;
  const frameThick = 0.045;

  if (!is2D) {
    const capColor = adjustHexBrightness(room.wallColor, -0.08);
    const baseboardColor = adjustHexBrightness(room.wallColor, -0.14);

    // Top architectural wall cap
    parts.push({
      size: [wallSpan, 0.016, wallThickness + 0.004],
      position: [0, room.height + 0.008, 0],
      colorHex: capColor,
    });

    // Ground baseboards along solid bottom spans
    for (const seg of segments) {
      if (seg.centerY - seg.height / 2 < 0.05) {
        parts.push({
          size: [seg.width, 0.09, 0.014],
          position: [seg.centerU, 0.045, wallThickness / 2 + 0.007],
          colorHex: baseboardColor,
        });
      }
    }
  }

  for (const opening of openings) {
    const innerW = Math.max(0.2, opening.width - frameThick * 2);
    const innerH = Math.max(0.2, opening.height - frameThick * 2);

    if (opening.type === 'window') {
      const cx = opening.centerU;
      const cy = opening.centerY;
      const mullionCols = opening.width > 1.4 ? 3 : 2;
      const mullionRows = opening.height > 1.2 ? 2 : 1;

      parts.push(
        {
          size: [opening.width, frameThick, frameDepth],
          position: [cx, cy + opening.height / 2 - frameThick / 2, 0],
          colorHex: '#B9966E',
        },
        {
          size: [opening.width + 0.06, frameThick, frameDepth + 0.04],
          position: [cx, cy - opening.height / 2 + frameThick / 2, 0.015],
          colorHex: '#C8A882',
        },
        {
          size: [frameThick, opening.height, frameDepth],
          position: [cx - opening.width / 2 + frameThick / 2, cy, 0],
          colorHex: '#B9966E',
        },
        {
          size: [frameThick, opening.height, frameDepth],
          position: [cx + opening.width / 2 - frameThick / 2, cy, 0],
          colorHex: '#B9966E',
        },
      );

      for (let idx = 0; idx < mullionCols - 1; idx++) {
        const mx = -innerW / 2 + ((idx + 1) * innerW) / mullionCols;
        parts.push({
          size: [0.024, innerH, wallThickness * 0.4],
          position: [cx + mx, cy, 0],
          colorHex: '#E6E1D8',
        });
      }
      for (let idx = 0; idx < mullionRows; idx++) {
        const my = -innerH / 2 + ((idx + 1) * innerH) / (mullionRows + 1);
        parts.push({
          size: [innerW, 0.024, wallThickness * 0.4],
          position: [cx, cy + my, 0],
          colorHex: '#E6E1D8',
        });
      }
    } else {
      const cx = opening.centerU;
      parts.push(
        {
          size: [opening.width, frameThick, frameDepth],
          position: [cx, opening.height - frameThick / 2, 0],
          colorHex: '#9E7C5B',
        },
        {
          size: [frameThick, opening.height, frameDepth],
          position: [cx - opening.width / 2 + frameThick / 2, opening.height / 2, 0],
          colorHex: '#9E7C5B',
        },
        {
          size: [frameThick, opening.height, frameDepth],
          position: [cx + opening.width / 2 - frameThick / 2, opening.height / 2, 0],
          colorHex: '#9E7C5B',
        },
      );

      if (!is2D) {
        const doorZone = computeDoorClearanceZone(opening, room);
        const hingePos: [number, number, number] = [
          cx + (doorZone.hingeSide === 'left' ? -innerW / 2 : innerW / 2),
          (opening.height - frameThick) / 2,
          doorZone.swing === 'inward' ? wallThickness / 2 - 0.02 : -(wallThickness / 2 - 0.02),
        ];
        const leafRotY =
          (doorZone.hingeSide === 'left' ? -1 : 1) *
          (doorZone.swing === 'inward' ? 1 : -1) *
          Math.min(Math.PI * 0.25, ((doorZone.openAngleDeg * Math.PI) / 180) * 0.45);

        parts.push(
          {
            size: [innerW, opening.height - frameThick - 0.01, 0.036],
            localOffset: [doorZone.hingeSide === 'left' ? innerW / 2 : -innerW / 2, 0, 0],
            rotationY: leafRotY,
            position: hingePos,
            colorHex: '#C8A984',
          },
          {
            size: [0.1, 0.02, 0.035],
            localOffset: [
              doorZone.hingeSide === 'left' ? innerW - 0.1 : -(innerW - 0.1),
              -0.05,
              doorZone.swing === 'inward' ? 0.03 : -0.03,
            ],
            rotationY: leafRotY,
            position: hingePos,
            colorHex: '#374151',
          },
        );
      }
    }
  }

  return mergeColoredBoxes(parts);
}

/**
 * Merges all window glass panes on a wall into a single translucent BufferGeometry.
 */
export function buildWallGlassGeometry(openings: readonly NormalizedOpening[]): THREE.BufferGeometry | null {
  const frameThick = 0.045;
  const windows = openings.filter((op) => op.type === 'window');
  if (windows.length === 0) return null;

  const chunks: Array<{ pos: Float32Array; norm: Float32Array }> = [];
  let totalFloats = 0;

  for (const win of windows) {
    const innerW = Math.max(0.2, win.width - frameThick * 2);
    const innerH = Math.max(0.2, win.height - frameThick * 2);
    const box = new THREE.BoxGeometry(innerW, innerH, 0.012);
    box.translate(win.centerU, win.centerY, 0);
    const expanded = box.index ? box.toNonIndexed() : box;
    const ePos = expanded.getAttribute('position');
    const eNorm = expanded.getAttribute('normal');
    const count = ePos.count;

    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = ePos.getX(i);
      pos[i3 + 1] = ePos.getY(i);
      pos[i3 + 2] = ePos.getZ(i);
      norm[i3] = eNorm.getX(i);
      norm[i3 + 1] = eNorm.getY(i);
      norm[i3 + 2] = eNorm.getZ(i);
    }
    chunks.push({ pos, norm });
    totalFloats += count * 3;

    if (expanded !== box) expanded.dispose();
    box.dispose();
  }

  if (totalFloats === 0) return null;

  const mergedPos = new Float32Array(totalFloats);
  const mergedNorm = new Float32Array(totalFloats);
  let cursor = 0;
  for (const c of chunks) {
    mergedPos.set(c.pos, cursor);
    mergedNorm.set(c.norm, cursor);
    cursor += c.pos.length;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
