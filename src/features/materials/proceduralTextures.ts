import * as THREE from 'three';
import type { FloorMaterialType, WallMaterialType } from '@/types/scene';
import { adjustHexBrightness } from '@/utils/color';

const MAX_CACHE_ENTRIES = 24;
const textureCache = new Map<string, THREE.CanvasTexture>();

function setCachedTexture(key: string, texture: THREE.CanvasTexture): THREE.CanvasTexture {
  if (textureCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = textureCache.keys().next().value;
    if (oldestKey) {
      const oldTex = textureCache.get(oldestKey);
      oldTex?.dispose();
      textureCache.delete(oldestKey);
    }
  }
  textureCache.set(key, texture);
  return texture;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

/** Deterministic pseudo-random generator for clean, repeatable textures */
function seededNoise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function getFloorTexture(
  material: FloorMaterialType,
  baseColor: string,
  resolution: number,
): THREE.CanvasTexture | null {
  const size = Math.min(512, Math.max(128, resolution));
  const key = `floor:${material}:${baseColor}:${size}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const created = createCanvas(size);
  if (!created) return null;
  const [canvas, ctx] = created;
  const rand = seededNoise(42);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  if (material === 'oak-parquet') {
    const blocks = 4;
    const cell = size / blocks;
    const strips = 4;
    const stripW = cell / strips;
    for (let r = 0; r < blocks; r++) {
      for (let c = 0; c < blocks; c++) {
        const horizontal = (r + c) % 2 === 0;
        const bx = c * cell;
        const by = r * cell;
        for (let s = 0; s < strips; s++) {
          const tint = (rand() - 0.5) * 0.14;
          ctx.fillStyle = adjustHexBrightness(baseColor, tint);
          if (horizontal) {
            ctx.fillRect(bx, by + s * stripW, cell, stripW);
            ctx.strokeStyle = adjustHexBrightness(baseColor, -0.22);
            ctx.lineWidth = Math.max(1, size / 256);
            ctx.strokeRect(bx, by + s * stripW, cell, stripW);
          } else {
            ctx.fillRect(bx + s * stripW, by, stripW, cell);
            ctx.strokeStyle = adjustHexBrightness(baseColor, -0.22);
            ctx.lineWidth = Math.max(1, size / 256);
            ctx.strokeRect(bx + s * stripW, by, stripW, cell);
          }
        }
      }
    }
    // Subtle wood grain streaks
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = adjustHexBrightness(baseColor, -0.35);
    for (let i = 0; i < 160; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      ctx.fillRect(gx, gy, size * 0.12, 1.5);
    }
    ctx.globalAlpha = 1;
  } else if (material === 'light-oak' || material === 'dark-wood') {
    const planks = 6;
    const plankH = size / planks;
    const grainSpread = material === 'dark-wood' ? 0.16 : 0.12;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const tint = (rand() - 0.5) * grainSpread;
      ctx.fillStyle = adjustHexBrightness(baseColor, tint);
      ctx.fillRect(0, y, size, plankH);

      const seamX = ((i * 0.37) % 1) * size;
      ctx.strokeStyle = adjustHexBrightness(baseColor, -0.22);
      ctx.lineWidth = Math.max(1, size / 256);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.moveTo(seamX, y);
      ctx.lineTo(seamX, y + plankH);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = adjustHexBrightness(baseColor, -0.35);
    for (let i = 0; i < 180; i++) {
      ctx.fillRect(rand() * size, rand() * size, size * 0.18, 1.4);
    }
    ctx.globalAlpha = 1;
  } else if (material === 'vinyl') {
    const planks = 8;
    const plankH = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.06);
      ctx.fillRect(0, y, size, plankH);
      ctx.strokeStyle = adjustHexBrightness(baseColor, -0.14);
      ctx.lineWidth = 1;
      ctx.strokeRect(0, y, size, plankH);
    }
  } else if (material === 'neutral-carpet') {
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.14);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(rand() * size, rand() * size, 3, 3);
    }
    ctx.globalAlpha = 1;
  } else if (material === 'ceramic-tile') {
    const grid = 4;
    const step = size / grid;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const tint = (rand() - 0.5) * 0.06;
        ctx.fillStyle = adjustHexBrightness(baseColor, tint);
        ctx.fillRect(c * step, r * step, step, step);
      }
    }
    ctx.strokeStyle = adjustHexBrightness(baseColor, -0.18);
    ctx.lineWidth = Math.max(1.5, size / 180);
    for (let i = 0; i <= grid; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  } else if (material === 'warm-terrazzo') {
    const chips = [
      adjustHexBrightness(baseColor, -0.22),
      adjustHexBrightness(baseColor, -0.35),
      adjustHexBrightness(baseColor, 0.2),
      '#A6896E',
      '#7E8B82',
    ];
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = chips[Math.floor(rand() * chips.length)] ?? baseColor;
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 2 + rand() * (size / 42);
      ctx.beginPath();
      ctx.moveTo(cx, cy - rad);
      ctx.lineTo(cx + rad * 0.9, cy);
      ctx.lineTo(cx + rad * 0.2, cy + rad * 0.8);
      ctx.lineTo(cx - rad * 0.8, cy + rad * 0.3);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // polished-concrete
    for (let i = 0; i < 650; i++) {
      const delta = (rand() - 0.5) * 0.14;
      ctx.fillStyle = adjustHexBrightness(baseColor, delta);
      ctx.globalAlpha = 0.22;
      const r = 4 + rand() * (size / 14);
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return setCachedTexture(key, finalizeTexture(canvas, 2, 2));
}

export function getWallTexture(
  material: WallMaterialType,
  baseColor: string,
  resolution: number,
): THREE.CanvasTexture | null {
  const size = Math.min(512, Math.max(128, resolution));
  const key = `wall:${material}:${baseColor}:${size}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const created = createCanvas(size);
  if (!created) return null;
  const [canvas, ctx] = created;
  const rand = seededNoise(1337);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  if (material === 'paint') {
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.025);
      ctx.globalAlpha = 0.2;
      ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 12, 8 + rand() * 12);
    }
    ctx.globalAlpha = 1;
  } else if (material === 'matte-plaster') {
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.05);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 14, 6 + rand() * 14);
    }
    ctx.globalAlpha = 1;
  } else if (material === 'warm-lime') {
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.14);
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 12 + rand() * (size / 8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (material === 'wood-slat') {
    const slats = 16;
    const slatW = size / slats;
    for (let i = 0; i < slats; i++) {
      const x = i * slatW;
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.1);
      ctx.fillRect(x, 0, slatW * 0.72, size);
      ctx.fillStyle = adjustHexBrightness(baseColor, -0.35);
      ctx.fillRect(x + slatW * 0.72, 0, slatW * 0.28, size);
    }
  } else if (material === 'concrete') {
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.16);
      ctx.globalAlpha = 0.2;
      ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 20, 4 + rand() * 10);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = adjustHexBrightness(baseColor, -0.15);
    ctx.lineWidth = 1;
    ctx.strokeRect(0, size * 0.5, size, size * 0.5);
  } else if (material === 'wood-panel') {
    const panels = 6;
    const panelW = size / panels;
    for (let i = 0; i < panels; i++) {
      const x = i * panelW;
      ctx.fillStyle = adjustHexBrightness(baseColor, (rand() - 0.5) * 0.08);
      ctx.fillRect(x, 0, panelW - 2, size);
      ctx.fillStyle = adjustHexBrightness(baseColor, -0.26);
      ctx.fillRect(x + panelW - 2, 0, 2, size);
    }
  } else if (material === 'wallpaper') {
    // Subtle woven linen vertical pinstripe wallpaper
    ctx.strokeStyle = adjustHexBrightness(baseColor, -0.07);
    ctx.lineWidth = 1;
    const step = Math.max(6, size / 32);
    for (let x = 0; x < size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.12;
    for (let y = 0; y < size; y += step * 1.5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (material === 'wainscot') {
    // Classic architectural painted lower wainscot paneling
    const railY = size * 0.66;
    ctx.fillStyle = adjustHexBrightness(baseColor, -0.35);
    ctx.fillRect(0, railY, size, size - railY);
    ctx.fillStyle = adjustHexBrightness(baseColor, -0.45);
    ctx.fillRect(0, railY - 4, size, 6);
    const panels = 4;
    const pad = size * 0.03;
    const panelW = size / panels;
    ctx.strokeStyle = adjustHexBrightness(baseColor, -0.2);
    ctx.lineWidth = Math.max(1.5, size / 180);
    for (let i = 0; i < panels; i++) {
      ctx.strokeRect(i * panelW + pad, railY + pad * 1.4, panelW - pad * 2, size - railY - pad * 2.8);
    }
  }

  return setCachedTexture(key, finalizeTexture(canvas, 1, 1));
}
