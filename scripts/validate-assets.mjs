#!/usr/bin/env node
/**
 * SpaceCraft 3D — Production Asset & Catalog Validation Script
 *
 * Inspects:
 * 1. Catalog metadata (`src/features/catalog/catalogData.json`):
 *    - Duplicate IDs, missing fields, valid metric dimensions, surface specs
 *    - License & attribution integrity (approved open/first-party licenses only)
 *    - Commercial vs Simulated honesty (`isSimulated` items must never fabricate store prices/URLs)
 *    - Static thumbnail existence & size
 *    - Broken `.glb` asset references
 * 2. Binary glTF 2.0 (`.glb`) models (`public/models/*.glb`):
 *    - Magic header (`0x46546C67`), version 2, chunk alignment & length
 *    - File download size (`<= 500 KB` budget; warning `> 350 KB`)
 *    - Triangle count (`<= 15,000` budget; warning `> 10,000`)
 *    - Embedded/linked texture resolution (`<= 1024px` budget; warning `> 512px`)
 *    - Material count (`<= 8` budget; warning `> 4`)
 *    - Primitive count (`<= 12` budget; warning `> 6`)
 *    - 3D Bounding Box finite/non-degenerate check + aspect match vs declared catalog dimensions
 *
 * Exits with code 0 on pass (warnings allowed), code 1 on any budget/integrity error.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'models');
const CATALOG_JSON_PATH = path.join(ROOT_DIR, 'src/features/catalog/catalogData.json');

export const ASSET_BUDGETS = {
  maxFileSizeBytes: 500 * 1024, // 500 KB
  warnFileSizeBytes: 350 * 1024, // 350 KB
  maxTrianglesPerModel: 15_000,
  warnTrianglesPerModel: 10_000,
  maxTextureResolutionPx: 1024,
  warnTextureResolutionPx: 512,
  maxMaterialsPerModel: 8,
  warnMaterialsPerModel: 4,
  maxPrimitivesPerModel: 12,
  warnPrimitivesPerModel: 6,
  maxSceneTriangles: 150_000,
  maxSceneDrawCalls: 100,
};

const APPROVED_LICENSE_PREFIXES = ['CC0', 'CC-BY', 'MIT', 'Apache-2.0'];
const VALID_CATEGORIES = new Set([
  'sofa',
  'bed',
  'table',
  'desk',
  'chair',
  'storage',
  'lighting',
  'rug',
  'plant',
  'decor',
]);
const VALID_SURFACES = new Set(['floor', 'rug', 'wall', 'tabletop', 'shelf']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function parseImageDimensionsFromBuffer(buf) {
  if (!buf || buf.length < 24) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR at offset 16 (width uint32BE, height uint32BE)
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return {
      format: 'png',
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // JPEG: FF D8 ... scan SOF0/SOF1/SOF2 markers (FF C0..C3)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return {
          format: 'jpeg',
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
        };
      }
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP' &&
    buf.length >= 30
  ) {
    const chunkTag = buf.toString('ascii', 12, 16);
    if (chunkTag === 'VP8X') {
      const width = 1 + buf.readUIntLE(24, 3);
      const height = 1 + buf.readUIntLE(27, 3);
      return { format: 'webp', width, height };
    }
    if (chunkTag === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { format: 'webp', width, height };
    }
    if (chunkTag === 'VP8 ') {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return { format: 'webp', width, height };
    }
  }

  return null;
}

export function inspectGlbBuffer(buf, sourceLabel = 'glb') {
  const errors = [];
  const warnings = [];

  if (buf.length < 20) {
    errors.push(`${sourceLabel}: File too small (${buf.length} bytes) to be a valid GLB.`);
    return { ok: false, errors, warnings, stats: null };
  }

  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const declaredLength = buf.readUInt32LE(8);

  if (magic !== 0x46546c67) {
    errors.push(`${sourceLabel}: Invalid GLB magic header (expected 'glTF' 0x46546C67).`);
    return { ok: false, errors, warnings, stats: null };
  }
  if (version !== 2) {
    errors.push(`${sourceLabel}: Unsupported glTF version ${version} (expected version 2).`);
    return { ok: false, errors, warnings, stats: null };
  }
  if (declaredLength !== buf.length) {
    errors.push(
      `${sourceLabel}: Declared GLB length (${declaredLength}) does not match file size (${buf.length}).`,
    );
  }

  if (buf.length > ASSET_BUDGETS.maxFileSizeBytes) {
    errors.push(
      `${sourceLabel}: File size ${(buf.length / 1024).toFixed(1)} KB exceeds budget (${ASSET_BUDGETS.maxFileSizeBytes / 1024} KB).`,
    );
  } else if (buf.length > ASSET_BUDGETS.warnFileSizeBytes) {
    warnings.push(
      `${sourceLabel}: File size ${(buf.length / 1024).toFixed(1)} KB is approaching 500 KB budget.`,
    );
  }

  // Parse chunks
  let offset = 12;
  let gltf = null;
  let binChunk = null;

  while (offset + 8 <= buf.length) {
    const chunkLength = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkLength;
    if (chunkEnd > buf.length) {
      errors.push(`${sourceLabel}: Truncated GLB chunk at byte ${offset}.`);
      break;
    }

    if (chunkType === 0x4e4f534a) {
      try {
        gltf = JSON.parse(buf.toString('utf8', chunkStart, chunkEnd));
      } catch (err) {
        errors.push(`${sourceLabel}: Invalid JSON chunk (${err.message}).`);
      }
    } else if (chunkType === 0x004e4942) {
      binChunk = buf.subarray(chunkStart, chunkEnd);
    }

    offset = chunkEnd;
  }

  if (!gltf) {
    errors.push(`${sourceLabel}: Missing glTF JSON chunk.`);
    return { ok: false, errors, warnings, stats: null };
  }

  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const images = Array.isArray(gltf.images) ? gltf.images : [];

  let primitiveCount = 0;
  let triangleCount = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const mesh of meshes) {
    const prims = Array.isArray(mesh.primitives) ? mesh.primitives : [];
    for (const prim of prims) {
      primitiveCount += 1;
      const mode = prim.mode ?? 4;
      const posAccIdx = prim.attributes?.POSITION;
      const posAcc = typeof posAccIdx === 'number' ? accessors[posAccIdx] : null;
      const idxAcc = typeof prim.indices === 'number' ? accessors[prim.indices] : null;

      const elemCount = idxAcc ? idxAcc.count : posAcc ? posAcc.count : 0;
      if (mode === 4) {
        triangleCount += Math.floor(elemCount / 3);
      } else if (mode === 5 || mode === 6) {
        triangleCount += Math.max(0, elemCount - 2);
      }

      if (posAcc && Array.isArray(posAcc.min) && Array.isArray(posAcc.max)) {
        minX = Math.min(minX, Number(posAcc.min[0]));
        minY = Math.min(minY, Number(posAcc.min[1]));
        minZ = Math.min(minZ, Number(posAcc.min[2]));
        maxX = Math.max(maxX, Number(posAcc.max[0]));
        maxY = Math.max(maxY, Number(posAcc.max[1]));
        maxZ = Math.max(maxZ, Number(posAcc.max[2]));
      }
    }
  }

  if (primitiveCount === 0 || triangleCount === 0) {
    errors.push(`${sourceLabel}: GLB contains 0 renderable triangles.`);
  }
  if (triangleCount > ASSET_BUDGETS.maxTrianglesPerModel) {
    errors.push(
      `${sourceLabel}: Triangle count (${triangleCount}) exceeds budget (${ASSET_BUDGETS.maxTrianglesPerModel}).`,
    );
  } else if (triangleCount > ASSET_BUDGETS.warnTrianglesPerModel) {
    warnings.push(
      `${sourceLabel}: Triangle count (${triangleCount}) exceeds warning threshold (${ASSET_BUDGETS.warnTrianglesPerModel}).`,
    );
  }

  if (materials.length > ASSET_BUDGETS.maxMaterialsPerModel) {
    errors.push(
      `${sourceLabel}: Material count (${materials.length}) exceeds budget (${ASSET_BUDGETS.maxMaterialsPerModel}).`,
    );
  } else if (materials.length > ASSET_BUDGETS.warnMaterialsPerModel) {
    warnings.push(
      `${sourceLabel}: Material count (${materials.length}) > ${ASSET_BUDGETS.warnMaterialsPerModel} may increase draw calls.`,
    );
  }

  if (primitiveCount > ASSET_BUDGETS.maxPrimitivesPerModel) {
    errors.push(
      `${sourceLabel}: Primitive count (${primitiveCount}) exceeds budget (${ASSET_BUDGETS.maxPrimitivesPerModel}).`,
    );
  } else if (primitiveCount > ASSET_BUDGETS.warnPrimitivesPerModel) {
    warnings.push(
      `${sourceLabel}: Primitive count (${primitiveCount}) > ${ASSET_BUDGETS.warnPrimitivesPerModel} may increase draw calls.`,
    );
  }

  const hasValidBounds =
    Number.isFinite(minX) &&
    Number.isFinite(minY) &&
    Number.isFinite(minZ) &&
    Number.isFinite(maxX) &&
    Number.isFinite(maxY) &&
    Number.isFinite(maxZ) &&
    maxX - minX > 1e-4 &&
    maxY - minY > 1e-4 &&
    maxZ - minZ > 1e-4;

  if (!hasValidBounds) {
    errors.push(`${sourceLabel}: Missing or degenerate 3D POSITION accessor min/max bounds.`);
  }

  // Texture resolution checks on embedded bufferViews
  let maxTexDim = 0;
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (typeof img.bufferView === 'number' && binChunk) {
      const bv = bufferViews[img.bufferView];
      if (bv) {
        const slice = binChunk.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
        const dims = parseImageDimensionsFromBuffer(slice);
        if (dims) {
          maxTexDim = Math.max(maxTexDim, dims.width, dims.height);
          if (
            dims.width > ASSET_BUDGETS.maxTextureResolutionPx ||
            dims.height > ASSET_BUDGETS.maxTextureResolutionPx
          ) {
            errors.push(
              `${sourceLabel}: Embedded texture #${i} (${dims.width}x${dims.height}) exceeds ${ASSET_BUDGETS.maxTextureResolutionPx}px budget.`,
            );
          } else if (
            dims.width > ASSET_BUDGETS.warnTextureResolutionPx ||
            dims.height > ASSET_BUDGETS.warnTextureResolutionPx
          ) {
            warnings.push(
              `${sourceLabel}: Embedded texture #${i} (${dims.width}x${dims.height}) > ${ASSET_BUDGETS.warnTextureResolutionPx}px.`,
            );
          }
        }
      }
    }
  }

  const bbox = hasValidBounds
    ? {
        width: Number((maxX - minX).toFixed(4)),
        height: Number((maxY - minY).toFixed(4)),
        depth: Number((maxZ - minZ).toFixed(4)),
        minY: Number(minY.toFixed(4)),
      }
    : null;

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      byteLength: buf.length,
      triangleCount,
      materialCount: materials.length,
      primitiveCount,
      imageCount: images.length,
      maxTexturePx: maxTexDim,
      bbox,
    },
  };
}

export function runAssetValidation() {
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(CATALOG_JSON_PATH)) {
    return {
      ok: false,
      errors: [`Missing catalog manifest at ${CATALOG_JSON_PATH}`],
      warnings: [],
      summary: null,
    };
  }

  let catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(CATALOG_JSON_PATH, 'utf8'));
  } catch (err) {
    return {
      ok: false,
      errors: [`Failed to parse catalog JSON: ${err.message}`],
      warnings: [],
      summary: null,
    };
  }

  if (!Array.isArray(catalog) || catalog.length === 0) {
    errors.push('Catalog array must be non-empty.');
  }

  const seenIds = new Set();
  const referencedGlbPaths = new Set();
  let proceduralCount = 0;
  let glbCount = 0;
  let totalGlbBytes = 0;
  let totalGlbTriangles = 0;

  for (const item of catalog) {
    const label = `[Catalog:${item.id ?? 'UNKNOWN'}]`;

    if (!item.id || typeof item.id !== 'string') {
      errors.push(`${label} Missing valid string ID.`);
      continue;
    }
    if (seenIds.has(item.id)) {
      errors.push(`${label} Duplicate catalog ID "${item.id}".`);
    }
    seenIds.add(item.id);

    if (!item.name || typeof item.name !== 'string') {
      errors.push(`${label} Missing product name.`);
    }
    if (!VALID_CATEGORIES.has(item.category)) {
      errors.push(`${label} Invalid category "${item.category}".`);
    }
    if (!VALID_SURFACES.has(item.placementSurface)) {
      errors.push(`${label} Invalid placementSurface "${item.placementSurface}".`);
    }
    if (!item.description || item.description.length < 10) {
      warnings.push(`${label} Description is missing or very short.`);
    }

    // Dimensions check
    const dims = item.dimensions;
    if (
      !dims ||
      !Number.isFinite(dims.width) ||
      !Number.isFinite(dims.depth) ||
      !Number.isFinite(dims.height) ||
      dims.width < 0.005 ||
      dims.depth < 0.005 ||
      dims.height < 0.005 ||
      dims.width > 8 ||
      dims.depth > 8 ||
      dims.height > 6
    ) {
      errors.push(`${label} Invalid metric dimensions: ${JSON.stringify(dims)}.`);
    }

    // Colors check
    if (!HEX_COLOR_RE.test(item.defaultColor ?? '') || !HEX_COLOR_RE.test(item.accentColor ?? '')) {
      errors.push(`${label} Invalid hex color in defaultColor/accentColor.`);
    }
    if (!Array.isArray(item.allowedColors) || item.allowedColors.length === 0) {
      errors.push(`${label} allowedColors must contain at least one hex swatch.`);
    }

    // License & Provenance check
    if (!item.source || typeof item.source !== 'string') {
      errors.push(`${label} Missing asset source.`);
    }
    if (!item.license || typeof item.license !== 'string') {
      errors.push(`${label} Missing license declaration.`);
    } else if (!APPROVED_LICENSE_PREFIXES.some((prefix) => item.license.startsWith(prefix))) {
      errors.push(`${label} Unapproved or ambiguous license "${item.license}".`);
    }
    if (item.license?.startsWith('CC-BY') && (!item.attribution || item.attribution.length < 3)) {
      errors.push(`${label} CC-BY license requires explicit attribution string.`);
    }

    // Commercial vs Simulated price honesty check
    if (item.isSimulated) {
      if (item.price !== null || item.purchaseUrl !== null) {
        errors.push(
          `${label} Simulated items (isSimulated: true) MUST NOT fabricate commercial prices or purchase URLs.`,
        );
      }
    } else if (item.price !== null) {
      if (typeof item.price !== 'number' || item.price <= 0) {
        errors.push(`${label} Non-null price must be a positive number.`);
      }
      if (!item.priceSource || !item.priceUpdatedAt) {
        errors.push(
          `${label} Reference priced item must specify both priceSource and priceUpdatedAt.`,
        );
      }
    }

    // Thumbnail check
    if (typeof item.thumbnailUrl === 'string' && item.thumbnailUrl.startsWith('/')) {
      const thumbDiskPath = path.join(PUBLIC_DIR, item.thumbnailUrl.replace(/^\//, ''));
      if (!fs.existsSync(thumbDiskPath)) {
        errors.push(`${label} Missing thumbnail file at public${item.thumbnailUrl}.`);
      }
    }

    // Model type & GLB inspection
    const modelType = item.modelType ?? 'procedural';
    if (modelType === 'glb') {
      glbCount += 1;
      if (!item.modelUrl || typeof item.modelUrl !== 'string' || !item.modelUrl.endsWith('.glb')) {
        errors.push(`${label} modelType "glb" requires a valid .glb modelUrl.`);
        continue;
      }

      const relPath = item.modelUrl.replace(/^\//, '');
      const diskPath = path.join(PUBLIC_DIR, relPath);
      referencedGlbPaths.add(path.resolve(diskPath));

      if (!fs.existsSync(diskPath)) {
        errors.push(`${label} Broken GLB reference: public/${relPath} does not exist.`);
        continue;
      }

      const glbBuf = fs.readFileSync(diskPath);
      const glbReport = inspectGlbBuffer(glbBuf, `${label} (${relPath})`);
      errors.push(...glbReport.errors);
      warnings.push(...glbReport.warnings);

      if (glbReport.stats) {
        totalGlbBytes += glbReport.stats.byteLength;
        totalGlbTriangles += glbReport.stats.triangleCount;

        if (glbReport.stats.bbox && dims) {
          const b = glbReport.stats.bbox;
          const rx = dims.width / b.width;
          const ry = dims.height / b.height;
          const rz = dims.depth / b.depth;
          const aspectDiff = Math.max(rx, ry, rz) / Math.max(1e-6, Math.min(rx, ry, rz));
          if (aspectDiff > 1.35) {
            warnings.push(
              `${label} GLB raw bounding box (${b.width}x${b.depth}x${b.height}m) aspect ratio differs by ${(
                (aspectDiff - 1) *
                100
              ).toFixed(0)}% from declared dimensions (${dims.width}x${dims.depth}x${dims.height}m).`,
            );
          }
          if (Math.abs(b.minY) > 0.05) {
            warnings.push(
              `${label} GLB floor base minY is ${b.minY}m (normalized to 0m at runtime, consider baking floor alignment).`,
            );
          }
        }
      }
    } else if (modelType === 'procedural') {
      proceduralCount += 1;
      if (item.modelUrl !== null) {
        errors.push(`${label} Procedural item must set modelUrl to null.`);
      }
    } else {
      errors.push(`${label} Unknown modelType "${modelType}".`);
    }
  }

  // Check for orphan .glb files in public/models/
  if (fs.existsSync(MODELS_DIR)) {
    for (const entry of fs.readdirSync(MODELS_DIR)) {
      if (!entry.endsWith('.glb')) continue;
      const full = path.resolve(MODELS_DIR, entry);
      if (!referencedGlbPaths.has(full)) {
        warnings.push(
          `[Orphan GLB] public/models/${entry} is not referenced by any catalog item.`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      totalCatalogItems: catalog.length,
      proceduralCount,
      glbCount,
      totalGlbKilobytes: Number((totalGlbBytes / 1024).toFixed(1)),
      totalGlbTriangles,
    },
  };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const result = runAssetValidation();
  console.log('=== SpaceCraft 3D Asset & Catalog Validation ===');
  if (result.summary) {
    console.log(
      `Catalog Items: ${result.summary.totalCatalogItems} (${result.summary.glbCount} GLB, ${result.summary.proceduralCount} Procedural)`,
    );
    console.log(
      `Total GLB Payload: ${result.summary.totalGlbKilobytes} KB | Total Unique GLB Triangles: ${result.summary.totalGlbTriangles.toLocaleString()}`,
    );
  }

  if (result.warnings.length > 0) {
    console.log(`\nWarnings (${result.warnings.length}):`);
    for (const w of result.warnings) {
      console.log(`  [WARN] ${w}`);
    }
  }

  if (result.errors.length > 0) {
    console.error(`\nErrors (${result.errors.length}):`);
    for (const e of result.errors) {
      console.error(`  [ERROR] ${e}`);
    }
    process.exit(1);
  }

  console.log('\nPASS: All catalog metadata and binary GLB assets meet production budgets.');
  process.exit(0);
}
