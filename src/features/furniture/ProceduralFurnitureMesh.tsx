import { memo, useMemo } from 'react';
import * as THREE from 'three';
import type { Dimensions3D, ProceduralFurnitureKind, ValidationSeverity } from '@/types/scene';
import { adjustHexBrightness } from '@/utils/color';

interface ProceduralFurnitureMeshProps {
  kind: ProceduralFurnitureKind;
  dimensions: Dimensions3D;
  color: string;
  accentColor: string;
  shadows: boolean;
  validationState?: ValidationSeverity;
}

interface MeshPartSpec {
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  colorHex: string;
}

const MAX_GEOMETRY_CACHE = 96;
const geometryCache = new Map<string, THREE.BufferGeometry>();

function setCachedGeometry(key: string, geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometryCache.size >= MAX_GEOMETRY_CACHE) {
    const oldest = geometryCache.keys().next().value;
    if (oldest) {
      geometryCache.get(oldest)?.dispose();
      geometryCache.delete(oldest);
    }
  }
  geometryCache.set(key, geometry);
  return geometry;
}

/**
 * Merges multiple low-poly parts into a single vertex-colored BufferGeometry.
 * Collapses 6–12 sub-meshes per furniture item into 1 draw call (and 1 shadow pass),
 * keeping even the 36-item stress scene comfortably below the 100 draw-call budget.
 */
function mergePartsIntoSingleGeometry(parts: MeshPartSpec[]): THREE.BufferGeometry {
  const nonIndexed: Array<{ pos: Float32Array; norm: Float32Array; col: Float32Array }> = [];
  let totalFloats = 0;
  const tmpColor = new THREE.Color();

  for (const part of parts) {
    part.geometry.translate(part.position[0], part.position[1], part.position[2]);
    const expanded = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const posAttr = expanded.getAttribute('position');
    const normAttr = expanded.getAttribute('normal');

    const count = posAttr.count;
    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);

    tmpColor.set(part.colorHex);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = posAttr.getX(i);
      pos[i3 + 1] = posAttr.getY(i);
      pos[i3 + 2] = posAttr.getZ(i);

      if (normAttr) {
        norm[i3] = normAttr.getX(i);
        norm[i3 + 1] = normAttr.getY(i);
        norm[i3 + 2] = normAttr.getZ(i);
      } else {
        norm[i3 + 1] = 1;
      }

      col[i3] = tmpColor.r;
      col[i3 + 1] = tmpColor.g;
      col[i3 + 2] = tmpColor.b;
    }

    nonIndexed.push({ pos, norm, col });
    totalFloats += count * 3;

    if (expanded !== part.geometry) {
      expanded.dispose();
    }
    part.geometry.dispose();
  }

  const mergedPos = new Float32Array(totalFloats);
  const mergedNorm = new Float32Array(totalFloats);
  const mergedCol = new Float32Array(totalFloats);

  let cursor = 0;
  for (const chunk of nonIndexed) {
    mergedPos.set(chunk.pos, cursor);
    mergedNorm.set(chunk.norm, cursor);
    mergedCol.set(chunk.col, cursor);
    cursor += chunk.pos.length;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function buildProceduralParts(
  kind: ProceduralFurnitureKind,
  dimensions: Dimensions3D,
  color: string,
  accentColor: string,
): MeshPartSpec[] {
  const { width: w, depth: d, height: h } = dimensions;
  const darker = adjustHexBrightness(color, -0.14);
  const lighter = adjustHexBrightness(color, 0.14);
  const parts: MeshPartSpec[] = [];

  switch (kind) {
    case 'sofa-3seat': {
      const legH = Math.min(0.14, h * 0.2);
      const baseH = Math.min(0.24, h * 0.32);
      const seatY = legH + baseH / 2;
      const armW = Math.min(0.14, w * 0.1);
      const backD = Math.min(0.18, d * 0.24);
      for (const [lx, lz] of [
        [-w / 2 + 0.1, -d / 2 + 0.1],
        [w / 2 - 0.1, -d / 2 + 0.1],
        [-w / 2 + 0.1, d / 2 - 0.1],
        [w / 2 - 0.1, d / 2 - 0.1],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.022, 0.016, legH, 8),
          position: [lx ?? 0, legH / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.2, w - armW * 2), baseH, Math.max(0.2, d - 0.06)),
        position: [0, seatY, 0.03],
        colorHex: color,
      });
      const cw = Math.max(0.12, (w - armW * 2 - 0.04) / 3);
      for (const idx of [-1, 0, 1]) {
        parts.push({
          geometry: new THREE.BoxGeometry(Math.max(0.1, cw - 0.01), 0.11, Math.max(0.15, d - backD - 0.04)),
          position: [idx * (cw + 0.012), legH + baseH + 0.055, 0.05],
          colorHex: lighter,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(w, Math.max(0.2, h - legH), backD),
        position: [0, legH + (h - legH) / 2, -d / 2 + backD / 2],
        colorHex: darker,
      });
      for (const side of [-1, 1]) {
        parts.push({
          geometry: new THREE.BoxGeometry(armW, Math.max(0.18, (h - legH) * 0.84), Math.max(0.2, d - 0.04)),
          position: [side * (w / 2 - armW / 2), legH + (h - legH) * 0.42, 0.02],
          colorHex: darker,
        });
      }
      return parts;
    }

    case 'armchair': {
      const legH = Math.min(0.16, h * 0.22);
      const seatH = Math.min(0.2, h * 0.28);
      const armW = Math.min(0.11, w * 0.16);
      for (const [lx, lz] of [
        [-w / 2 + 0.09, -d / 2 + 0.09],
        [w / 2 - 0.09, -d / 2 + 0.09],
        [-w / 2 + 0.09, d / 2 - 0.09],
        [w / 2 - 0.09, d / 2 - 0.09],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.022, 0.015, legH, 8),
          position: [lx ?? 0, legH / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.2, w - armW * 2), seatH, Math.max(0.2, d - 0.12)),
        position: [0, legH + seatH / 2, 0.03],
        colorHex: lighter,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w, Math.max(0.2, h - legH), 0.16),
        position: [0, legH + (h - legH) / 2, -d / 2 + 0.09],
        colorHex: color,
      });
      for (const side of [-1, 1]) {
        parts.push({
          geometry: new THREE.BoxGeometry(armW, Math.max(0.18, (h - legH) * 0.78), Math.max(0.2, d - 0.08)),
          position: [side * (w / 2 - armW / 2), legH + (h - legH) * 0.4, 0.02],
          colorHex: darker,
        });
      }
      return parts;
    }

    case 'coffee-table': {
      const topH = Math.min(0.04, h * 0.15);
      const legH = Math.max(0.08, h - topH);
      parts.push({
        geometry: new THREE.BoxGeometry(w, topH, d),
        position: [0, h - topH / 2, 0],
        colorHex: color,
      });
      for (const [lx, lz] of [
        [-w * 0.36, -d * 0.34],
        [w * 0.36, -d * 0.34],
        [-w * 0.36, d * 0.34],
        [w * 0.36, d * 0.34],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.022, 0.018, legH, 10),
          position: [lx ?? 0, legH / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    case 'queen-bed': {
      const frameH = 0.24;
      const mattressH = 0.24;
      parts.push({
        geometry: new THREE.BoxGeometry(w, frameH, d),
        position: [0, frameH / 2 + 0.06, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, 0.11),
        position: [0, h / 2, -d / 2 + 0.06],
        colorHex: darker,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.3, w - 0.1), mattressH, Math.max(0.3, d - 0.18)),
        position: [0, 0.06 + frameH + mattressH / 2, 0.03],
        colorHex: '#F5F3EE',
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.3, w - 0.06), 0.05, d * 0.56),
        position: [0, 0.06 + frameH + mattressH + 0.015, d * 0.14],
        colorHex: color,
      });
      for (const px of [-w * 0.22, w * 0.22]) {
        parts.push({
          geometry: new THREE.BoxGeometry(w * 0.36, 0.11, 0.38),
          position: [px, 0.06 + frameH + mattressH + 0.06, -d / 2 + 0.34],
          colorHex: '#FFFFFF',
        });
      }
      return parts;
    }

    case 'work-desk': {
      const topH = Math.min(0.036, h * 0.1);
      const legH = Math.max(0.1, h - topH);
      parts.push({
        geometry: new THREE.BoxGeometry(w, topH, d),
        position: [0, h - topH / 2, 0],
        colorHex: color,
      });
      for (const side of [-1, 1]) {
        const lx = side * (w / 2 - 0.06);
        parts.push({
          geometry: new THREE.BoxGeometry(0.035, legH, 0.035),
          position: [lx, legH / 2, -d / 2 + 0.06],
          colorHex: accentColor,
        });
        parts.push({
          geometry: new THREE.BoxGeometry(0.035, legH, 0.035),
          position: [lx, legH / 2, d / 2 - 0.06],
          colorHex: accentColor,
        });
        parts.push({
          geometry: new THREE.BoxGeometry(0.035, 0.03, Math.max(0.1, d - 0.1)),
          position: [lx, 0.03, 0],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    case 'studio-chair': {
      const seatY = Math.min(0.45, h * 0.55);
      for (const [lx, lz] of [
        [-w * 0.36, -d * 0.36],
        [w * 0.36, -d * 0.36],
        [-w * 0.36, d * 0.36],
        [w * 0.36, d * 0.36],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.016, 0.013, seatY, 8),
          position: [lx ?? 0, seatY / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.86, 0.055, d * 0.84),
        position: [0, seatY, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.84, Math.max(0.15, h - seatY), 0.055),
        position: [0, seatY + (h - seatY) / 2, -d * 0.38],
        colorHex: darker,
      });
      return parts;
    }

    case 'wardrobe': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, d),
        position: [0, h / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(0.008, Math.max(0.2, h - 0.08), 0.006),
        position: [0, h / 2, d / 2 + 0.004],
        colorHex: darker,
      });
      for (const hx of [-0.06, 0.06]) {
        parts.push({
          geometry: new THREE.BoxGeometry(0.022, Math.min(0.28, h * 0.2), 0.02),
          position: [hx, h * 0.52, d / 2 + 0.014],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    case 'bookshelf': {
      const shelves = 5;
      const sideT = 0.032;
      for (const side of [-1, 1]) {
        parts.push({
          geometry: new THREE.BoxGeometry(sideT, h, d),
          position: [side * (w / 2 - sideT / 2), h / 2, 0],
          colorHex: color,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.1, w - sideT * 2), Math.max(0.1, h - 0.04), 0.016),
        position: [0, h / 2, -d / 2 + 0.01],
        colorHex: darker,
      });
      for (let idx = 0; idx <= shelves; idx++) {
        const sy = 0.04 + (idx * (h - 0.08)) / shelves;
        parts.push({
          geometry: new THREE.BoxGeometry(Math.max(0.1, w - sideT * 2), 0.026, Math.max(0.1, d - 0.01)),
          position: [0, sy, 0],
          colorHex: color,
        });
      }
      return parts;
    }

    case 'floor-lamp': {
      const baseR = Math.min(w, d) * 0.36;
      const shadeH = Math.min(0.28, h * 0.25);
      const stemH = Math.max(0.2, h - shadeH);
      parts.push({
        geometry: new THREE.CylinderGeometry(baseR, baseR * 1.05, 0.03, 14),
        position: [0, 0.015, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.014, 0.018, stemH, 8),
        position: [0, stemH / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(baseR * 0.72, baseR * 1.12, shadeH, 14),
        position: [0, h - shadeH / 2, 0],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'area-rug': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, d),
        position: [0, h / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.1, w - 0.16), 0.002, Math.max(0.1, d - 0.16)),
        position: [0, h + 0.001, 0],
        colorHex: lighter,
      });
      return parts;
    }

    case 'potted-plant': {
      const potH = h * 0.34;
      const potR = Math.min(w, d) * 0.32;
      parts.push({
        geometry: new THREE.CylinderGeometry(potR, potR * 0.78, potH, 12),
        position: [0, potH / 2, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(potR * 0.9, potR * 0.9, 0.02, 10),
        position: [0, potH - 0.01, 0],
        colorHex: '#4A3C31',
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.016, 0.024, h * 0.42, 8),
        position: [0, potH + h * 0.2, 0],
        colorHex: '#6A533E',
      });
      parts.push({
        geometry: new THREE.DodecahedronGeometry(potR * 1.15, 0),
        position: [0, h * 0.76, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.DodecahedronGeometry(potR * 0.82, 0),
        position: [potR * 0.55, h * 0.64, potR * 0.3],
        colorHex: darker,
      });
      parts.push({
        geometry: new THREE.DodecahedronGeometry(potR * 0.85, 0),
        position: [-potR * 0.5, h * 0.68, -potR * 0.25],
        colorHex: lighter,
      });
      return parts;
    }

    case 'desk-monitor': {
      const baseH = 0.012;
      const standH = h * 0.28;
      const panelH = h * 0.76;
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.34, baseH, d * 0.88),
        position: [0, baseH / 2, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(0.045, standH, 0.022),
        position: [0, standH / 2 + baseH, -d * 0.2],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w, panelH, 0.024),
        position: [0, h - panelH / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w - 0.024, panelH - 0.026, 0.006),
        position: [0, h - panelH / 2 + 0.002, 0.013],
        colorHex: '#111827',
      });
      return parts;
    }

    case 'table-lamp': {
      const baseH = h * 0.48;
      const shadeH = h * 0.44;
      const r = Math.min(w, d) * 0.42;
      parts.push({
        geometry: new THREE.CylinderGeometry(r * 0.52, r * 0.68, baseH, 12),
        position: [0, baseH / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.012, 0.012, h * 0.16, 8),
        position: [0, baseH + h * 0.06, 0],
        colorHex: '#9CA3AF',
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(r * 0.68, r, shadeH, 14),
        position: [0, h - shadeH / 2, 0],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'shelf-decor': {
      // Stacked books + minimalist stoneware vessel
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.54, 0.032, d * 0.8),
        position: [-w * 0.18, 0.016, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.48, 0.028, d * 0.72),
        position: [-w * 0.18, 0.046, 0],
        colorHex: lighter,
      });
      const vaseH = Math.max(0.1, h * 0.85);
      const vaseR = Math.min(w, d) * 0.24;
      parts.push({
        geometry: new THREE.CylinderGeometry(vaseR * 0.65, vaseR, vaseH, 12),
        position: [w * 0.22, vaseH / 2, 0],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'wall-art': {
      const frameT = 0.025;
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, d),
        position: [0, h / 2, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.1, w - frameT * 2), Math.max(0.1, h - frameT * 2), 0.008),
        position: [0, h / 2, d / 2 + 0.002],
        colorHex: '#FAF8F5',
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.08, w * 0.62), Math.max(0.08, h * 0.56), 0.006),
        position: [0, h / 2, d / 2 + 0.006],
        colorHex: color,
      });
      return parts;
    }

    case 'wall-mirror': {
      const frameT = 0.022;
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, d),
        position: [0, h / 2, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.1, w - frameT * 2), Math.max(0.1, h - frameT * 2), 0.008),
        position: [0, h / 2, d / 2 + 0.003],
        colorHex: color,
      });
      return parts;
    }

    case 'single-bed': {
      const frameH = 0.22;
      const mattressH = 0.22;
      parts.push({
        geometry: new THREE.BoxGeometry(w, frameH, d),
        position: [0, frameH / 2 + 0.06, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, 0.09),
        position: [0, h / 2, -d / 2 + 0.045],
        colorHex: darker,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.3, w - 0.08), mattressH, Math.max(0.3, d - 0.14)),
        position: [0, 0.06 + frameH + mattressH / 2, 0.02],
        colorHex: '#F7F5F0',
      });
      parts.push({
        geometry: new THREE.BoxGeometry(Math.max(0.3, w - 0.04), 0.045, d * 0.58),
        position: [0, 0.06 + frameH + mattressH + 0.015, d * 0.14],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.68, 0.11, 0.36),
        position: [0, 0.06 + frameH + mattressH + 0.055, -d / 2 + 0.32],
        colorHex: '#FFFFFF',
      });
      return parts;
    }

    case 'nightstand': {
      const legH = 0.16;
      const bodyH = Math.max(0.18, h - legH);
      for (const [lx, lz] of [
        [-w * 0.38, -d * 0.38],
        [w * 0.38, -d * 0.38],
        [-w * 0.38, d * 0.38],
        [w * 0.38, d * 0.38],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.016, 0.012, legH, 8),
          position: [lx ?? 0, legH / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(w, bodyH, d),
        position: [0, legH + bodyH / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.86, bodyH * 0.42, 0.016),
        position: [0, legH + bodyH * 0.68, d / 2 + 0.004],
        colorHex: lighter,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(0.09, 0.018, 0.02),
        position: [0, legH + bodyH * 0.68, d / 2 + 0.016],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'dresser': {
      const legH = 0.12;
      const bodyH = Math.max(0.3, h - legH);
      parts.push({
        geometry: new THREE.BoxGeometry(w, bodyH, d),
        position: [0, legH + bodyH / 2, 0],
        colorHex: color,
      });
      for (const [lx, lz] of [
        [-w * 0.42, -d * 0.38],
        [w * 0.42, -d * 0.38],
        [-w * 0.42, d * 0.38],
        [w * 0.42, d * 0.38],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.02, 0.014, legH, 8),
          position: [lx ?? 0, legH / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      const rows = 3;
      const dh = (bodyH - 0.08) / rows;
      for (let r = 0; r < rows; r++) {
        const y = legH + 0.04 + dh * (r + 0.5);
        parts.push({
          geometry: new THREE.BoxGeometry(w - 0.06, dh - 0.02, 0.014),
          position: [0, y, d / 2 + 0.005],
          colorHex: lighter,
        });
        parts.push({
          geometry: new THREE.BoxGeometry(0.14, 0.016, 0.02),
          position: [0, y, d / 2 + 0.016],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    case 'standing-desk': {
      const topH = 0.034;
      const colH = Math.max(0.2, h - topH - 0.025);
      parts.push({
        geometry: new THREE.BoxGeometry(w, topH, d),
        position: [0, h - topH / 2, 0],
        colorHex: color,
      });
      for (const side of [-1, 1]) {
        const lx = side * (w / 2 - 0.14);
        parts.push({
          geometry: new THREE.BoxGeometry(0.075, 0.025, d * 0.82),
          position: [lx, 0.0125, 0],
          colorHex: accentColor,
        });
        parts.push({
          geometry: new THREE.BoxGeometry(0.056, colH, 0.056),
          position: [lx, 0.025 + colH / 2, 0],
          colorHex: accentColor,
        });
      }
      parts.push({
        geometry: new THREE.BoxGeometry(0.11, 0.018, 0.045),
        position: [w / 2 - 0.22, h - topH - 0.008, d / 2 - 0.03],
        colorHex: '#111827',
      });
      return parts;
    }

    case 'office-chair':
    case 'gaming-chair': {
      const isGaming = kind === 'gaming-chair';
      const seatY = 0.46;
      const baseR = Math.min(w, d) * 0.45;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const spoke = new THREE.BoxGeometry(0.035, 0.025, baseR);
        spoke.rotateY(a);
        parts.push({
          geometry: spoke,
          position: [Math.sin(a) * baseR * 0.5, 0.05, Math.cos(a) * baseR * 0.5],
          colorHex: '#1F2937',
        });
      }
      parts.push({
        geometry: new THREE.CylinderGeometry(0.026, 0.03, seatY - 0.05, 10),
        position: [0, seatY / 2, 0],
        colorHex: '#1F2937',
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.78, 0.07, d * 0.76),
        position: [0, seatY, 0.02],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * (isGaming ? 0.72 : 0.76), Math.max(0.3, h - seatY), 0.06),
        position: [0, seatY + (h - seatY) / 2, -d * 0.34],
        colorHex: isGaming ? accentColor : darker,
      });
      for (const side of [-1, 1]) {
        parts.push({
          geometry: new THREE.BoxGeometry(0.06, 0.024, d * 0.42),
          position: [side * w * 0.42, seatY + 0.19, 0.02],
          colorHex: '#1F2937',
        });
      }
      return parts;
    }

    case 'tv-cabinet': {
      const legH = 0.14;
      const bodyH = Math.max(0.2, h - legH);
      parts.push({
        geometry: new THREE.BoxGeometry(w, bodyH, d),
        position: [0, legH + bodyH / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.34, bodyH * 0.65, 0.02),
        position: [0, legH + bodyH / 2, d / 2 + 0.002],
        colorHex: darker,
      });
      for (const [lx, lz] of [
        [-w * 0.44, -d * 0.36],
        [w * 0.44, -d * 0.36],
        [-w * 0.44, d * 0.36],
        [w * 0.44, d * 0.36],
      ]) {
        parts.push({
          geometry: new THREE.CylinderGeometry(0.018, 0.012, legH, 8),
          position: [lx ?? 0, legH / 2, lz ?? 0],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    case 'television': {
      const standH = 0.06;
      const panelH = Math.max(0.25, h - standH);
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.42, 0.014, Math.max(0.14, d * 2.2)),
        position: [0, 0.007, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(0.08, standH, 0.03),
        position: [0, standH / 2, -0.01],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w, panelH, Math.min(0.035, d)),
        position: [0, h - panelH / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w - 0.022, panelH - 0.022, 0.006),
        position: [0, h - panelH / 2, Math.min(0.018, d / 2) + 0.002],
        colorHex: '#0F172A',
      });
      return parts;
    }

    case 'side-table': {
      const r = Math.min(w, d) / 2;
      parts.push({
        geometry: new THREE.CylinderGeometry(r, r, 0.03, 18),
        position: [0, h - 0.015, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.035, 0.045, h - 0.05, 12),
        position: [0, (h - 0.05) / 2 + 0.02, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(r * 0.65, r * 0.68, 0.02, 16),
        position: [0, 0.01, 0],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'wall-shelf': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, Math.min(0.04, h), d),
        position: [0, h / 2, 0],
        colorHex: color,
      });
      for (const side of [-w * 0.34, w * 0.34]) {
        parts.push({
          geometry: new THREE.BoxGeometry(0.022, h, 0.022),
          position: [side, h / 2, -d / 2 + 0.015],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    case 'storage-box': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, h * 0.88, d),
        position: [0, (h * 0.88) / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w + 0.012, h * 0.14, d + 0.012),
        position: [0, h - (h * 0.14) / 2, 0],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'curtains': {
      // Rod + two pleated vertical drape panels
      parts.push({
        geometry: new THREE.CylinderGeometry(0.012, 0.012, w, 10).rotateZ(Math.PI / 2),
        position: [0, h - 0.02, 0],
        colorHex: accentColor,
      });
      const panelW = w * 0.34;
      for (const side of [-1, 1]) {
        for (let fold = -1; fold <= 1; fold++) {
          parts.push({
            geometry: new THREE.BoxGeometry(panelW / 3.1, h - 0.04, d * 0.85),
            position: [
              side * (w / 2 - panelW / 2) + fold * (panelW / 3.2),
              (h - 0.04) / 2,
              (fold % 2) * 0.012,
            ],
            colorHex: fold === 0 ? lighter : color,
          });
        }
      }
      return parts;
    }

    case 'monitor-arm': {
      parts.push({
        geometry: new THREE.BoxGeometry(0.09, 0.03, 0.1),
        position: [-w * 0.25, 0.015, -d * 0.3],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.018, 0.018, h * 0.72, 10),
        position: [-w * 0.25, h * 0.36, -d * 0.3],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.45, 0.03, 0.035),
        position: [-w * 0.05, h * 0.65, -d * 0.15],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w, h * 0.68, 0.024),
        position: [0, h - (h * 0.68) / 2, d * 0.18],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w - 0.022, h * 0.68 - 0.022, 0.006),
        position: [0, h - (h * 0.68) / 2, d * 0.18 + 0.014],
        colorHex: '#0F172A',
      });
      return parts;
    }

    case 'pc-case': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, h - 0.02, d),
        position: [0, (h - 0.02) / 2 + 0.02, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(0.008, h * 0.82, d * 0.84),
        position: [-w / 2 - 0.003, h * 0.52, 0],
        colorHex: accentColor,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w * 0.78, h * 0.82, 0.008),
        position: [0, h * 0.52, d / 2 + 0.003],
        colorHex: darker,
      });
      return parts;
    }

    case 'laptop': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, 0.014, d * 0.72),
        position: [0, 0.007, d * 0.12],
        colorHex: color,
      });
      const lid = new THREE.BoxGeometry(w, h * 0.92, 0.009);
      lid.rotateX(-0.22);
      parts.push({
        geometry: lid,
        position: [0, h * 0.48, -d * 0.22],
        colorHex: darker,
      });
      const scr = new THREE.BoxGeometry(w - 0.02, h * 0.84, 0.004);
      scr.rotateX(-0.22);
      parts.push({
        geometry: scr,
        position: [0, h * 0.48, -d * 0.214],
        colorHex: '#111827',
      });
      return parts;
    }

    case 'keyboard': {
      parts.push({
        geometry: new THREE.BoxGeometry(w, h * 0.65, d),
        position: [0, (h * 0.65) / 2, 0],
        colorHex: color,
      });
      parts.push({
        geometry: new THREE.BoxGeometry(w - 0.02, h * 0.35, d - 0.02),
        position: [0, h * 0.8, 0],
        colorHex: accentColor,
      });
      return parts;
    }

    case 'mouse': {
      const body = new THREE.SphereGeometry(0.5, 12, 10);
      body.scale(w, h * 1.4, d);
      parts.push({
        geometry: body,
        position: [0, h * 0.35, 0],
        colorHex: color,
      });
      return parts;
    }

    case 'speakers': {
      const boxW = w * 0.36;
      for (const side of [-1, 1]) {
        const sx = side * (w / 2 - boxW / 2);
        parts.push({
          geometry: new THREE.BoxGeometry(boxW, h, d),
          position: [sx, h / 2, 0],
          colorHex: color,
        });
        parts.push({
          geometry: new THREE.CylinderGeometry(boxW * 0.28, boxW * 0.28, 0.01, 12).rotateX(Math.PI / 2),
          position: [sx, h * 0.38, d / 2 + 0.004],
          colorHex: accentColor,
        });
        parts.push({
          geometry: new THREE.CylinderGeometry(boxW * 0.14, boxW * 0.14, 0.01, 10).rotateX(Math.PI / 2),
          position: [sx, h * 0.72, d / 2 + 0.004],
          colorHex: accentColor,
        });
      }
      return parts;
    }

    default: {
      parts.push({
        geometry: new THREE.BoxGeometry(w, h, d),
        position: [0, h / 2, 0],
        colorHex: color,
      });
      return parts;
    }
  }
}

function getMergedProceduralGeometry(
  kind: ProceduralFurnitureKind,
  dimensions: Dimensions3D,
  color: string,
  accentColor: string,
): THREE.BufferGeometry {
  const key = `${kind}:${dimensions.width.toFixed(3)}:${dimensions.depth.toFixed(3)}:${dimensions.height.toFixed(3)}:${color.toUpperCase()}:${accentColor.toUpperCase()}`;
  const cached = geometryCache.get(key);
  if (cached) return cached;

  const parts = buildProceduralParts(kind, dimensions, color, accentColor);
  const merged = mergePartsIntoSingleGeometry(parts);
  return setCachedGeometry(key, merged);
}

/**
 * Architectural procedural furniture placeholders with exact metric dimensions.
 * Merged into 1 vertex-colored mesh per object to minimize GPU draw calls & raycast cost.
 */
export const ProceduralFurnitureMesh = memo(function ProceduralFurnitureMesh({
  kind,
  dimensions,
  color,
  accentColor,
  shadows,
  validationState = 'valid',
}: ProceduralFurnitureMeshProps) {
  const geometry = useMemo(
    () => getMergedProceduralGeometry(kind, dimensions, color, accentColor),
    [kind, dimensions, color, accentColor],
  );

  const isInvalid = validationState === 'invalid';
  const isWarning = validationState === 'warning';
  const castItemShadow = shadows && kind !== 'area-rug';

  return (
    <mesh
      geometry={geometry}
      castShadow={castItemShadow}
      receiveShadow={shadows}
    >
      <meshStandardMaterial
        vertexColors
        roughness={kind === 'wall-mirror' ? 0.18 : kind === 'area-rug' ? 0.96 : 0.74}
        metalness={kind === 'wall-mirror' ? 0.55 : 0.06}
        emissive={isInvalid ? '#EF4444' : isWarning ? '#F59E0B' : '#000000'}
        emissiveIntensity={isInvalid ? 0.35 : isWarning ? 0.18 : 0}
        transparent={isInvalid}
        opacity={isInvalid ? 0.82 : 1}
      />
    </mesh>
  );
});
