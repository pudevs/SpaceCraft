import type { CatalogItem, SceneDocument } from '@/types/scene';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a lightweight, deterministic 2D architectural floor-plan SVG data URL
 * directly from a SceneDocument so Project Cards NEVER mount extra WebGL canvases.
 */
export function generatePlanPreviewSvgDataUrl(
  doc: SceneDocument,
  lookupCatalog?: (catalogId: string) => CatalogItem | undefined,
): string {
  const viewW = 360;
  const viewH = 225;
  const pad = 26;
  const roomW = Math.max(1.8, doc.room.width);
  const roomL = Math.max(1.8, doc.room.length);

  const scale = Math.min((viewW - pad * 2) / roomW, (viewH - pad * 2) / roomL);
  const rectW = roomW * scale;
  const rectH = roomL * scale;
  const cx = viewW / 2;
  const cy = viewH / 2;
  const rx = cx - rectW / 2;
  const ry = cy - rectH / 2;

  const furnitureShapes = doc.furniture
    .filter((f) => f.visible !== false)
    .slice(0, 60)
    .map((inst) => {
      const cat = lookupCatalog?.(inst.catalogId);
      const baseDims = cat?.dimensions ?? { width: 0.7, depth: 0.7, height: 0.7 };
      const dims = getScaledDimensions(baseDims, inst.scale);
      const fw = Math.max(4, dims.width * scale);
      const fd = Math.max(4, dims.depth * scale);
      const fx = cx + inst.position[0] * scale;
      const fz = cy + inst.position[2] * scale;
      const deg = ((-inst.rotationY * 180) / Math.PI).toFixed(1);
      const isRug = inst.surfaceType === 'rug';
      const opacity = isRug ? '0.45' : '0.92';
      return `<g transform="translate(${fx.toFixed(1)},${fz.toFixed(1)}) rotate(${deg})"><rect x="${(-fw / 2).toFixed(1)}" y="${(-fd / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fd.toFixed(1)}" rx="${isRug ? 3 : 2.5}" fill="${escapeXml(inst.color)}" fill-opacity="${opacity}" stroke="#1F2937" stroke-opacity="0.28" stroke-width="1"/></g>`;
    })
    .join('');

  const dimLabel = `${roomW.toFixed(1)}m × ${roomL.toFixed(1)}m`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW} ${viewH}" width="${viewW}" height="${viewH}">
<defs>
  <pattern id="g" width="18" height="18" patternUnits="userSpaceOnUse">
    <path d="M 18 0 L 0 0 0 18" fill="none" stroke="#CBD5E1" stroke-opacity="0.35" stroke-width="0.7"/>
  </pattern>
</defs>
<rect width="${viewW}" height="${viewH}" fill="#F8FAFC"/>
<rect width="${viewW}" height="${viewH}" fill="url(#g)"/>
<rect x="${(rx - 4).toFixed(1)}" y="${(ry - 4).toFixed(1)}" width="${(rectW + 8).toFixed(1)}" height="${(rectH + 8).toFixed(1)}" rx="6" fill="${escapeXml(doc.room.wallColor)}" stroke="#334155" stroke-width="3"/>
<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rectW.toFixed(1)}" height="${rectH.toFixed(1)}" rx="2" fill="${escapeXml(doc.room.floorColor)}" fill-opacity="0.38"/>
${furnitureShapes}
<rect x="${(viewW - 92).toFixed(0)}" y="${(viewH - 26).toFixed(0)}" width="82" height="18" rx="9" fill="#0F172A" fill-opacity="0.68"/>
<text x="${(viewW - 51).toFixed(0)}" y="${(viewH - 14).toFixed(0)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="600" fill="#F8FAFC">${escapeXml(dimLabel)}</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Downscales a rendered WebGL canvas into a compact 360x225 thumbnail data URL
 * so IndexedDB thumbnail storage stays tiny (< ~25 KB per project).
 */
export function captureCompactCanvasThumbnail(sourceCanvas: HTMLCanvasElement): string | null {
  try {
    if (typeof document === 'undefined' || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
      return null;
    }
    const thumbW = 360;
    const thumbH = 225;
    const offscreen = document.createElement('canvas');
    offscreen.width = thumbW;
    offscreen.height = thumbH;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#F4F5F7';
    ctx.fillRect(0, 0, thumbW, thumbH);

    // Center-crop cover fit
    const srcAspect = sourceCanvas.width / sourceCanvas.height;
    const dstAspect = thumbW / thumbH;
    let sx = 0;
    let sy = 0;
    let sw = sourceCanvas.width;
    let sh = sourceCanvas.height;

    if (srcAspect > dstAspect) {
      sw = sourceCanvas.height * dstAspect;
      sx = (sourceCanvas.width - sw) / 2;
    } else {
      sh = sourceCanvas.width / dstAspect;
      sy = (sourceCanvas.height - sh) / 2;
    }

    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, thumbW, thumbH);
    const webp = offscreen.toDataURL('image/webp', 0.8);
    if (webp.startsWith('data:image/webp')) return webp;
    return offscreen.toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  }
}
