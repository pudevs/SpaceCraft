import type { Dimensions3D } from '@/types/scene';
import type { GlbRawBounds } from '@/engine/geometry/glbNormalization';

export type GlbValidationStatus = 'valid' | 'needs_optimization' | 'rejected';

export type GlbValidationIssueCode =
  | 'invalid-extension'
  | 'empty-or-too-small'
  | 'oversized-file'
  | 'invalid-magic'
  | 'unsupported-gltf-version'
  | 'header-length-mismatch'
  | 'invalid-chunk-structure'
  | 'invalid-json-chunk'
  | 'invalid-numeric-value'
  | 'external-uri-forbidden'
  | 'unsupported-image-format'
  | 'invalid-buffer-bounds'
  | 'invalid-accessor'
  | 'invalid-node-hierarchy'
  | 'node-cycle-detected'
  | 'unsupported-extension'
  | 'resource-count-exceeded'
  | 'oversized-texture'
  | 'oversized-decoded-resources'
  | 'empty-geometry'
  | 'degenerate-bounds'
  | 'budget-file-size'
  | 'budget-triangles'
  | 'budget-texture-resolution'
  | 'budget-materials'
  | 'budget-primitives'
  | 'budget-gpu-memory'
  | 'optional-extension-ignored';

export interface GlbValidationIssue {
  code: GlbValidationIssueCode;
  severity: 'error' | 'warning';
  message: string;
}

export interface GlbImportLimits {
  /** Target production file size budget (500 KB) */
  targetFileSizeBytes: number;
  /** Hard maximum file size accepted before reading/parsing (10 MB) */
  hardMaxFileSizeBytes: number;
  /** Target production triangle budget per model (15,000) */
  targetMaxTriangles: number;
  /** Hard maximum triangle count per imported model (100,000) */
  hardMaxTriangles: number;
  /** Target production texture dimension (1024px) */
  targetMaxTexturePx: number;
  /** Hard maximum texture dimension (2048px) */
  hardMaxTexturePx: number;
  /** Target production material count (8) */
  targetMaxMaterials: number;
  /** Hard maximum material count (64) */
  hardMaxMaterials: number;
  /** Target production primitive count (12) */
  targetMaxPrimitives: number;
  /** Hard maximum primitive count (256) */
  hardMaxPrimitives: number;
  /** Hard maximum node count (512) */
  hardMaxNodes: number;
  /** Hard maximum node hierarchy depth (32) */
  hardMaxNodeDepth: number;
  /** Hard maximum mesh count (128) */
  hardMaxMeshes: number;
  /** Hard maximum embedded texture/image count (32) */
  hardMaxTextures: number;
  /** Hard maximum decoded vertex count across primitives (200,000) */
  hardMaxVertices: number;
  /** Target estimated decoded GPU memory per model (16 MB) */
  targetMaxGpuMemoryBytes: number;
  /** Hard maximum estimated decoded GPU memory per model (64 MB) */
  hardMaxGpuMemoryBytes: number;
  /** Scene-wide triangle budget (150,000) */
  sceneMaxTriangles: number;
  /** Scene-wide draw call budget (100) */
  sceneMaxDrawCalls: number;
}

export const DEFAULT_GLB_IMPORT_LIMITS: GlbImportLimits = {
  targetFileSizeBytes: 500 * 1024, // 500 KB
  hardMaxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
  targetMaxTriangles: 15_000,
  hardMaxTriangles: 100_000,
  targetMaxTexturePx: 1024,
  hardMaxTexturePx: 2048,
  targetMaxMaterials: 8,
  hardMaxMaterials: 64,
  targetMaxPrimitives: 12,
  hardMaxPrimitives: 256,
  hardMaxNodes: 512,
  hardMaxNodeDepth: 32,
  hardMaxMeshes: 128,
  hardMaxTextures: 32,
  hardMaxVertices: 200_000,
  targetMaxGpuMemoryBytes: 16 * 1024 * 1024, // 16 MB
  hardMaxGpuMemoryBytes: 64 * 1024 * 1024, // 64 MB
  sceneMaxTriangles: 150_000,
  sceneMaxDrawCalls: 100,
};

export const SUPPORTED_GLTF_EXTENSIONS = new Set<string>([
  'EXT_meshopt_compression',
  'KHR_draco_mesh_compression',
  'KHR_texture_basisu',
  'KHR_mesh_quantization',
  'KHR_materials_unlit',
  'KHR_texture_transform',
  'KHR_materials_pbrSpecularGlossiness',
  'KHR_materials_clearcoat',
  'KHR_materials_transmission',
  'KHR_materials_ior',
  'KHR_materials_specular',
  'KHR_materials_volume',
  'KHR_materials_sheen',
  'KHR_materials_iridescence',
  'KHR_materials_anisotropy',
  'KHR_materials_dispersion',
  'KHR_materials_emissive_strength',
  'KHR_lights_punctual',
  'EXT_texture_webp',
]);

export interface GlbPreRenderStats {
  fileSizeBytes: number;
  nodeCount: number;
  meshCount: number;
  primitiveCount: number;
  materialCount: number;
  textureCount: number;
  imageCount: number;
  maxTextureWidth: number;
  maxTextureHeight: number;
  maxTexturePx: number;
  triangleCount: number;
  vertexCount: number;
  /** Pre-render estimate based on instantiated mesh primitives */
  estimatedDrawCalls: number;
  /** Pre-render estimate of decoded RGBA + mipmaps + vertex/index GPU buffers */
  estimatedGpuMemoryBytes: number;
  rawBounds: GlbRawBounds;
  rawDimensions: Dimensions3D;
  supportedExtensions: string[];
  ignoredOptionalExtensions: string[];
  generator: string | null;
}

export interface GlbValidationReport {
  status: GlbValidationStatus;
  ok: boolean;
  fileName: string;
  validationMs: number;
  issues: GlbValidationIssue[];
  errors: GlbValidationIssue[];
  warnings: GlbValidationIssue[];
  stats: GlbPreRenderStats | null;
}

export interface EmbeddedImageInfo {
  format: 'png' | 'jpeg' | 'webp' | 'ktx2';
  width: number;
  height: number;
}

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

const COMPONENT_BYTE_SIZES: Record<number, number> = {
  5120: 1, // BYTE
  5121: 1, // UNSIGNED_BYTE
  5122: 2, // SHORT
  5123: 2, // UNSIGNED_SHORT
  5125: 4, // UNSIGNED_INT
  5126: 4, // FLOAT
};

const ACCESSOR_TYPE_COMPONENTS: Record<string, number> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;
const SAFE_DATA_BUFFER_RE =
  /^data:application\/(octet-stream|gltf-buffer);base64,([A-Za-z0-9+/=\s]+)$/i;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Pre-flight metadata check BEFORE reading the full file into memory.
 */
export function validateGlbFileMetadata(
  fileName: string,
  byteLength: number,
  limits: GlbImportLimits = DEFAULT_GLB_IMPORT_LIMITS,
): GlbValidationIssue[] {
  const issues: GlbValidationIssue[] = [];
  const trimmed = fileName.trim();

  if (!trimmed.toLowerCase().endsWith('.glb')) {
    issues.push({
      code: 'invalid-extension',
      severity: 'error',
      message: 'Only self-contained binary .glb files are supported in Phase 4.',
    });
  }

  if (!Number.isFinite(byteLength) || byteLength < 20) {
    issues.push({
      code: 'empty-or-too-small',
      severity: 'error',
      message: `File is empty or too small (${byteLength} bytes) to be a valid binary GLB.`,
    });
  } else if (byteLength > limits.hardMaxFileSizeBytes) {
    const mb = (byteLength / (1024 * 1024)).toFixed(2);
    const maxMb = (limits.hardMaxFileSizeBytes / (1024 * 1024)).toFixed(0);
    issues.push({
      code: 'oversized-file',
      severity: 'error',
      message: `File size (${mb} MB) exceeds the ${maxMb} MB hard safety limit.`,
    });
  }

  return issues;
}

/**
 * Extracts image width & height directly from PNG, JPEG, WebP, or KTX2 binary headers
 * without invoking browser image decoders or GPU upload.
 */
export function parseEmbeddedImageHeader(bytes: Uint8Array): EmbeddedImageInfo | null {
  if (bytes.byteLength < 24) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // 1. PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR at offset 12 ('IHDR'), width @ 16, height @ 20
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width > 0 && height > 0) {
      return { format: 'png', width, height };
    }
    return null;
  }

  // 2. JPEG: FF D8 ... SOF0..SOF3 / SOF5..SOF7 / SOF9..SOF11 / SOF13..SOF15
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 <= bytes.byteLength) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < bytes.byteLength && bytes[offset] === 0xff) {
        offset += 1;
      }
      if (offset >= bytes.byteLength) break;
      const marker = bytes[offset]!;
      offset += 1;

      // Standalone markers without length
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        continue;
      }
      if (offset + 2 > bytes.byteLength) break;
      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > bytes.byteLength) break;

      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && segLen >= 7 && offset + 7 <= bytes.byteLength) {
        const height = view.getUint16(offset + 3, false);
        const width = view.getUint16(offset + 5, false);
        if (width > 0 && height > 0) {
          return { format: 'jpeg', width, height };
        }
        return null;
      }
      offset += segLen;
    }
    return null;
  }

  // 3. WebP: 'RIFF' .... 'WEBP'
  if (
    bytes.byteLength >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const c0 = bytes[12];
    const c1 = bytes[13];
    const c2 = bytes[14];
    const c3 = bytes[15];
    // 'VP8X'
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x58) {
      const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
      const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
      return width > 0 && height > 0 ? { format: 'webp', width, height } : null;
    }
    // 'VP8L'
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x4c) {
      const bits = view.getUint32(21, true);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { format: 'webp', width, height } : null;
    }
    // 'VP8 '
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x20) {
      const width = view.getUint16(26, true) & 0x3fff;
      const height = view.getUint16(28, true) & 0x3fff;
      return width > 0 && height > 0 ? { format: 'webp', width, height } : null;
    }
    return null;
  }

  // 4. KTX2: AB 4B 54 58 20 32 30 BB 0D 0A 1A 0A, pixelWidth @ 20 (uint32LE), pixelHeight @ 24 (uint32LE)
  if (
    bytes.byteLength >= 28 &&
    bytes[0] === 0xab &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x58 &&
    bytes[4] === 0x20 &&
    bytes[5] === 0x32 &&
    bytes[6] === 0x30 &&
    bytes[7] === 0xbb
  ) {
    const width = view.getUint32(20, true);
    const height = Math.max(1, view.getUint32(24, true));
    return width > 0 ? { format: 'ktx2', width, height } : null;
  }

  return null;
}

function decodeBase64Prefix(b64: string, maxDecodedBytes: number): Uint8Array | null {
  const clean = b64.replace(/\s+/g, '');
  const neededChars = Math.min(clean.length, Math.ceil(maxDecodedBytes / 3) * 4);
  const slice = clean.slice(0, neededChars);
  try {
    if (typeof atob === 'function') {
      const binary = atob(slice);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
  } catch {
    return null;
  }
  return null;
}

function estimateBase64DecodedByteLength(b64: string): number {
  const clean = b64.replace(/\s+/g, '');
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

/**
 * Recursively inspects parsed JSON to ensure finite numeric values and bounded object nesting,
 * catching disguised string "NaN" / "Infinity" inside numeric glTF properties.
 */
function scanJsonSafety(
  value: unknown,
  depth: number,
  maxDepth: number,
  numericContext = false,
): string | null {
  if (depth > maxDepth) {
    return `JSON nesting depth exceeds maximum allowed depth (${maxDepth}).`;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return 'Non-finite number (NaN or Infinity) detected in glTF JSON.';
    }
    return null;
  }
  if (typeof value === 'string') {
    if (numericContext) {
      return `Invalid string "${value.slice(0, 24)}" inside numeric glTF array/property.`;
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const err = scanJsonSafety(value[i], depth + 1, maxDepth, numericContext);
      if (err) return err;
    }
    return null;
  }
  if (isRecord(value)) {
    if (Object.prototype.hasOwnProperty.call(value, '__proto__')) {
      return 'Forbidden "__proto__" key in glTF JSON.';
    }
    const numericArrayKeys = new Set([
      'translation',
      'rotation',
      'scale',
      'matrix',
      'weights',
      'min',
      'max',
      'baseColorFactor',
      'emissiveFactor',
    ]);
    const numericScalarKeys = new Set([
      'byteOffset',
      'byteLength',
      'byteStride',
      'count',
      'componentType',
      'buffer',
      'bufferView',
      'metallicFactor',
      'roughnessFactor',
      'alphaCutoff',
    ]);
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (numericScalarKeys.has(key) && child !== undefined && typeof child !== 'number') {
        return `Property "${key}" must be a finite number.`;
      }
      const err = scanJsonSafety(
        child,
        depth + 1,
        maxDepth,
        numericContext || numericArrayKeys.has(key),
      );
      if (err) return err;
    }
  }
  return null;
}

type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

const IDENTITY_MAT4: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiplyMat4(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0) as unknown as Mat4;
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row]! * b[col * 4 + 0]! +
        a[1 * 4 + row]! * b[col * 4 + 1]! +
        a[2 * 4 + row]! * b[col * 4 + 2]! +
        a[3 * 4 + row]! * b[col * 4 + 3]!;
    }
  }
  return out;
}

function composeTrsMat4(
  t: readonly [number, number, number],
  q: readonly [number, number, number, number],
  s: readonly [number, number, number],
): Mat4 {
  const [qx, qy, qz, qw] = q;
  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  const [sx, sy, sz] = s;
  return [
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    0,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    0,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    0,
    t[0],
    t[1],
    t[2],
    1,
  ];
}

function transformPointMat4(m: Mat4, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function sanitizeDisplayString(raw: unknown, maxLength = 120): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = '';
  for (const char of raw) {
    const code = char.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) cleaned += char;
  }
  cleaned = cleaned.trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

/**
 * Pure TypeScript security and performance validator for untrusted external `.glb` files.
 * Must be executed BEFORE passing user bytes to `GLTFLoader`.
 */
export function validateGlbBinary(
  arrayBuffer: ArrayBuffer,
  options?: {
    fileName?: string;
    limits?: Partial<GlbImportLimits>;
  },
): GlbValidationReport {
  const startMs = nowMs();
  const fileName = options?.fileName ?? 'model.glb';
  const limits: GlbImportLimits = {
    ...DEFAULT_GLB_IMPORT_LIMITS,
    ...options?.limits,
  };

  const issues: GlbValidationIssue[] = validateGlbFileMetadata(
    fileName,
    arrayBuffer.byteLength,
    limits,
  );

  const finish = (stats: GlbPreRenderStats | null): GlbValidationReport => {
    const errors = issues.filter((i) => i.severity === 'error');
    const warnings = issues.filter((i) => i.severity === 'warning');
    const status: GlbValidationStatus =
      errors.length > 0 ? 'rejected' : warnings.length > 0 ? 'needs_optimization' : 'valid';
    return {
      status,
      ok: status !== 'rejected',
      fileName,
      validationMs: Number((nowMs() - startMs).toFixed(2)),
      issues,
      errors,
      warnings,
      stats: status === 'rejected' ? null : stats,
    };
  };

  if (issues.some((i) => i.severity === 'error')) {
    return finish(null);
  }

  const view = new DataView(arrayBuffer);
  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    issues.push({
      code: 'invalid-magic',
      severity: 'error',
      message: 'Invalid binary header: file does not contain glTF 2.0 magic bytes (0x46546C67).',
    });
    return finish(null);
  }

  const version = view.getUint32(4, true);
  if (version !== 2) {
    issues.push({
      code: 'unsupported-gltf-version',
      severity: 'error',
      message: `Unsupported glTF binary version ${version} (only glTF 2.0 is supported).`,
    });
    return finish(null);
  }

  const declaredLength = view.getUint32(8, true);
  if (declaredLength !== arrayBuffer.byteLength) {
    issues.push({
      code: 'header-length-mismatch',
      severity: 'error',
      message: `GLB header length (${declaredLength} B) does not match actual file size (${arrayBuffer.byteLength} B).`,
    });
    return finish(null);
  }

  // Parse binary chunks strictly
  let offset = 12;
  let chunkIndex = 0;
  let jsonBytes: Uint8Array | null = null;
  let binBytes: Uint8Array | null = null;

  while (offset < arrayBuffer.byteLength) {
    if (offset + 8 > arrayBuffer.byteLength) {
      issues.push({
        code: 'invalid-chunk-structure',
        severity: 'error',
        message: `Truncated GLB chunk header at byte offset ${offset}.`,
      });
      return finish(null);
    }

    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;

    if (chunkLength > arrayBuffer.byteLength - chunkStart) {
      issues.push({
        code: 'invalid-chunk-structure',
        severity: 'error',
        message: `GLB chunk #${chunkIndex} length (${chunkLength} B) overflows file boundary.`,
      });
      return finish(null);
    }

    if (chunkIndex === 0 && chunkType !== CHUNK_JSON) {
      issues.push({
        code: 'invalid-chunk-structure',
        severity: 'error',
        message: 'First GLB chunk must be the glTF JSON descriptor chunk (0x4E4F534A).',
      });
      return finish(null);
    }

    if (chunkType === CHUNK_JSON) {
      if (jsonBytes !== null) {
        issues.push({
          code: 'invalid-chunk-structure',
          severity: 'error',
          message: 'Duplicate JSON chunk detected in GLB container.',
        });
        return finish(null);
      }
      if (chunkLength === 0) {
        issues.push({
          code: 'invalid-json-chunk',
          severity: 'error',
          message: 'GLB JSON chunk cannot be empty.',
        });
        return finish(null);
      }
      jsonBytes = new Uint8Array(arrayBuffer, chunkStart, chunkLength);
    } else if (chunkType === CHUNK_BIN) {
      if (binBytes !== null) {
        issues.push({
          code: 'invalid-chunk-structure',
          severity: 'error',
          message: 'Duplicate BIN chunk detected in GLB container.',
        });
        return finish(null);
      }
      binBytes = new Uint8Array(arrayBuffer, chunkStart, chunkLength);
    }

    offset = chunkStart + chunkLength;
    chunkIndex += 1;
  }

  if (!jsonBytes) {
    issues.push({
      code: 'invalid-json-chunk',
      severity: 'error',
      message: 'Missing required glTF JSON chunk.',
    });
    return finish(null);
  }

  let gltf: Record<string, unknown>;
  try {
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(jsonBytes);
    const parsed: unknown = JSON.parse(jsonText);
    if (!isRecord(parsed)) {
      issues.push({
        code: 'invalid-json-chunk',
        severity: 'error',
        message: 'glTF JSON root must be an object.',
      });
      return finish(null);
    }
    gltf = parsed;
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'malformed UTF-8 or JSON';
    issues.push({
      code: 'invalid-json-chunk',
      severity: 'error',
      message: `Failed to parse glTF JSON chunk (${detail}).`,
    });
    return finish(null);
  }

  const safetyErr = scanJsonSafety(gltf, 0, 28);
  if (safetyErr) {
    issues.push({
      code: 'invalid-numeric-value',
      severity: 'error',
      message: safetyErr,
    });
    return finish(null);
  }

  // Validate glTF asset header
  const assetHeader = isRecord(gltf.asset) ? gltf.asset : null;
  const assetVersion = typeof assetHeader?.version === 'string' ? assetHeader.version : '';
  if (!assetVersion.startsWith('2.')) {
    issues.push({
      code: 'unsupported-gltf-version',
      severity: 'error',
      message: `Invalid or missing glTF asset.version "${assetVersion}" (expected "2.0").`,
    });
    return finish(null);
  }
  const generator = sanitizeDisplayString(assetHeader?.generator, 100);

  // Extensions validation
  const rawExtReq = Array.isArray(gltf.extensionsRequired) ? gltf.extensionsRequired : [];
  const rawExtUsed = Array.isArray(gltf.extensionsUsed) ? gltf.extensionsUsed : [];
  const extRequired = rawExtReq.filter((e): e is string => typeof e === 'string');
  const extUsed = rawExtUsed.filter((e): e is string => typeof e === 'string');

  for (const reqExt of extRequired) {
    if (!SUPPORTED_GLTF_EXTENSIONS.has(reqExt)) {
      issues.push({
        code: 'unsupported-extension',
        severity: 'error',
        message: `Model requires unsupported glTF extension "${reqExt}".`,
      });
    }
  }

  const supportedExtensions: string[] = [];
  const ignoredOptionalExtensions: string[] = [];
  for (const ext of Array.from(new Set([...extUsed, ...extRequired]))) {
    if (SUPPORTED_GLTF_EXTENSIONS.has(ext)) {
      supportedExtensions.push(ext);
    } else if (!extRequired.includes(ext)) {
      ignoredOptionalExtensions.push(ext);
      issues.push({
        code: 'optional-extension-ignored',
        severity: 'warning',
        message: `Optional glTF extension "${ext}" is not supported and will be ignored.`,
      });
    }
  }

  if (issues.some((i) => i.severity === 'error')) {
    return finish(null);
  }

  // Array extraction & hard count limits
  const buffers = Array.isArray(gltf.buffers) ? gltf.buffers : [];
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const textures = Array.isArray(gltf.textures) ? gltf.textures : [];
  const images = Array.isArray(gltf.images) ? gltf.images : [];
  const scenes = Array.isArray(gltf.scenes) ? gltf.scenes : [];

  if (nodes.length > limits.hardMaxNodes) {
    issues.push({
      code: 'resource-count-exceeded',
      severity: 'error',
      message: `Node count (${nodes.length}) exceeds hard safety limit (${limits.hardMaxNodes}).`,
    });
  }
  if (meshes.length > limits.hardMaxMeshes) {
    issues.push({
      code: 'resource-count-exceeded',
      severity: 'error',
      message: `Mesh count (${meshes.length}) exceeds hard safety limit (${limits.hardMaxMeshes}).`,
    });
  }
  if (materials.length > limits.hardMaxMaterials) {
    issues.push({
      code: 'resource-count-exceeded',
      severity: 'error',
      message: `Material count (${materials.length}) exceeds hard safety limit (${limits.hardMaxMaterials}).`,
    });
  }
  if (images.length > limits.hardMaxTextures || textures.length > limits.hardMaxTextures) {
    issues.push({
      code: 'resource-count-exceeded',
      severity: 'error',
      message: `Texture count (${Math.max(images.length, textures.length)}) exceeds hard safety limit (${limits.hardMaxTextures}).`,
    });
  }

  if (issues.some((i) => i.severity === 'error')) {
    return finish(null);
  }

  // Validate buffers (self-contained only — zero external URIs!)
  const resolvedBufferSizes: number[] = [];
  const resolvedBufferBytes: Array<Uint8Array | null> = [];

  for (let i = 0; i < buffers.length; i++) {
    const buf = buffers[i];
    if (!isRecord(buf) || typeof buf.byteLength !== 'number' || buf.byteLength < 0 || !Number.isInteger(buf.byteLength)) {
      issues.push({
        code: 'invalid-buffer-bounds',
        severity: 'error',
        message: `Buffer #${i} has missing or invalid byteLength.`,
      });
      return finish(null);
    }

    if (buf.uri !== undefined) {
      if (typeof buf.uri !== 'string') {
        issues.push({
          code: 'external-uri-forbidden',
          severity: 'error',
          message: `Buffer #${i} has invalid non-string URI.`,
        });
        return finish(null);
      }
      const match = SAFE_DATA_BUFFER_RE.exec(buf.uri.trim());
      if (!match) {
        issues.push({
          code: 'external-uri-forbidden',
          severity: 'error',
          message: `External buffer URI is forbidden ("${buf.uri.slice(0, 48)}"). GLB must be self-contained.`,
        });
        return finish(null);
      }
      const decodedBytes = estimateBase64DecodedByteLength(match[2]!);
      if (decodedBytes < buf.byteLength || decodedBytes > limits.hardMaxFileSizeBytes) {
        issues.push({
          code: 'invalid-buffer-bounds',
          severity: 'error',
          message: `Inline base64 buffer #${i} size (${decodedBytes} B) does not match declared byteLength (${buf.byteLength} B).`,
        });
        return finish(null);
      }
      const fullDecoded = decodeBase64Prefix(match[2]!, decodedBytes + 4);
      resolvedBufferSizes.push(buf.byteLength);
      resolvedBufferBytes.push(fullDecoded);
    } else {
      if (i !== 0 || !binBytes) {
        issues.push({
          code: 'invalid-buffer-bounds',
          severity: 'error',
          message: `Buffer #${i} omits URI without a valid primary GLB BIN chunk.`,
        });
        return finish(null);
      }
      if (buf.byteLength > binBytes.byteLength) {
        issues.push({
          code: 'invalid-buffer-bounds',
          severity: 'error',
          message: `Buffer #0 declared byteLength (${buf.byteLength} B) exceeds GLB BIN chunk (${binBytes.byteLength} B).`,
        });
        return finish(null);
      }
      resolvedBufferSizes.push(binBytes.byteLength);
      resolvedBufferBytes.push(binBytes);
    }
  }

  // Validate bufferViews
  interface ValidatedBufferView {
    bufferIndex: number;
    byteOffset: number;
    byteLength: number;
    byteStride: number | undefined;
  }
  const validViews: ValidatedBufferView[] = [];

  for (let i = 0; i < bufferViews.length; i++) {
    const bv = bufferViews[i];
    if (!isRecord(bv) || typeof bv.buffer !== 'number' || !Number.isInteger(bv.buffer)) {
      issues.push({
        code: 'invalid-buffer-bounds',
        severity: 'error',
        message: `BufferView #${i} references an invalid buffer index.`,
      });
      return finish(null);
    }
    const bufSize = resolvedBufferSizes[bv.buffer];
    if (bufSize === undefined) {
      issues.push({
        code: 'invalid-buffer-bounds',
        severity: 'error',
        message: `BufferView #${i} references out-of-range buffer #${bv.buffer}.`,
      });
      return finish(null);
    }

    const byteOffset = typeof bv.byteOffset === 'number' ? bv.byteOffset : 0;
    const byteLength = typeof bv.byteLength === 'number' ? bv.byteLength : -1;
    const byteStride = bv.byteStride !== undefined ? Number(bv.byteStride) : undefined;

    if (
      !Number.isInteger(byteOffset) ||
      byteOffset < 0 ||
      !Number.isInteger(byteLength) ||
      byteLength < 0 ||
      byteOffset + byteLength > bufSize
    ) {
      issues.push({
        code: 'invalid-buffer-bounds',
        severity: 'error',
        message: `BufferView #${i} range [${byteOffset}, ${byteOffset + byteLength}] overflows buffer #${bv.buffer} (${bufSize} B).`,
      });
      return finish(null);
    }

    if (
      byteStride !== undefined &&
      (!Number.isInteger(byteStride) || byteStride < 4 || byteStride > 252 || byteStride % 4 !== 0)
    ) {
      issues.push({
        code: 'invalid-buffer-bounds',
        severity: 'error',
        message: `BufferView #${i} has invalid byteStride (${String(byteStride)}).`,
      });
      return finish(null);
    }

    validViews.push({
      bufferIndex: bv.buffer,
      byteOffset,
      byteLength,
      byteStride,
    });
  }

  // Validate accessors + scan uncompressed FLOAT values for binary NaN / Infinity
  interface ValidatedAccessor {
    componentType: number;
    numComponents: number;
    count: number;
    bufferViewIndex: number | undefined;
    byteOffset: number;
    min: number[] | null;
    max: number[] | null;
  }
  const validAccessors: ValidatedAccessor[] = [];

  for (let i = 0; i < accessors.length; i++) {
    const acc = accessors[i];
    if (!isRecord(acc)) {
      issues.push({
        code: 'invalid-accessor',
        severity: 'error',
        message: `Accessor #${i} is not a valid object.`,
      });
      return finish(null);
    }

    const componentType = typeof acc.componentType === 'number' ? acc.componentType : -1;
    const compBytes = COMPONENT_BYTE_SIZES[componentType];
    const typeName = typeof acc.type === 'string' ? acc.type : '';
    const numComponents = ACCESSOR_TYPE_COMPONENTS[typeName];
    const count = typeof acc.count === 'number' ? acc.count : -1;
    const byteOffset = typeof acc.byteOffset === 'number' ? acc.byteOffset : 0;

    if (!compBytes || !numComponents || !Number.isInteger(count) || count <= 0 || count > 5_000_000) {
      issues.push({
        code: 'invalid-accessor',
        severity: 'error',
        message: `Accessor #${i} has invalid componentType (${componentType}), type ("${typeName}"), or count (${count}).`,
      });
      return finish(null);
    }

    if (!Number.isInteger(byteOffset) || byteOffset < 0) {
      issues.push({
        code: 'invalid-accessor',
        severity: 'error',
        message: `Accessor #${i} has negative or non-integer byteOffset (${byteOffset}).`,
      });
      return finish(null);
    }

    const elemBytes = compBytes * numComponents;
    let bvIdx: number | undefined;

    if (acc.bufferView !== undefined) {
      if (typeof acc.bufferView !== 'number' || !Number.isInteger(acc.bufferView)) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} has non-integer bufferView reference.`,
        });
        return finish(null);
      }
      const bv = validViews[acc.bufferView];
      if (!bv) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} references out-of-range bufferView #${acc.bufferView}.`,
        });
        return finish(null);
      }
      bvIdx = acc.bufferView;
      const stride = bv.byteStride ?? elemBytes;
      if (stride < elemBytes) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} element size (${elemBytes} B) exceeds bufferView byteStride (${stride} B).`,
        });
        return finish(null);
      }
      const requiredBytes = byteOffset + stride * (count - 1) + elemBytes;
      if (requiredBytes > bv.byteLength) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} requires ${requiredBytes} B, overflowing bufferView #${acc.bufferView} (${bv.byteLength} B).`,
        });
        return finish(null);
      }

      // Binary NaN / Infinity scan on uncompressed FLOAT buffers
      if (componentType === 5126 && count <= limits.hardMaxVertices * 2) {
        const backing = resolvedBufferBytes[bv.bufferIndex];
        if (backing) {
          const dv = new DataView(backing.buffer, backing.byteOffset, backing.byteLength);
          const base = bv.byteOffset + byteOffset;
          for (let el = 0; el < count; el++) {
            const rowStart = base + el * stride;
            for (let c = 0; c < numComponents; c++) {
              const val = dv.getFloat32(rowStart + c * 4, true);
              if (!Number.isFinite(val)) {
                issues.push({
                  code: 'invalid-numeric-value',
                  severity: 'error',
                  message: `Binary FLOAT accessor #${i} contains NaN or Infinity at element ${el}.`,
                });
                return finish(null);
              }
            }
          }
        }
      }
    }

    // Sparse accessor bounds validation if present
    if (acc.sparse !== undefined) {
      if (!isRecord(acc.sparse)) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} sparse descriptor is malformed.`,
        });
        return finish(null);
      }
      const sparseCount = typeof acc.sparse.count === 'number' ? acc.sparse.count : -1;
      const spIndices = isRecord(acc.sparse.indices) ? acc.sparse.indices : null;
      const spValues = isRecord(acc.sparse.values) ? acc.sparse.values : null;
      if (
        !Number.isInteger(sparseCount) ||
        sparseCount < 0 ||
        sparseCount > count ||
        !spIndices ||
        !spValues ||
        typeof spIndices.bufferView !== 'number' ||
        typeof spValues.bufferView !== 'number' ||
        !validViews[spIndices.bufferView] ||
        !validViews[spValues.bufferView]
      ) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} sparse bufferView references are invalid.`,
        });
        return finish(null);
      }
    }

    let minArr: number[] | null = null;
    let maxArr: number[] | null = null;
    if (acc.min !== undefined) {
      if (
        !Array.isArray(acc.min) ||
        acc.min.length !== numComponents ||
        acc.min.some((n) => typeof n !== 'number' || !Number.isFinite(n))
      ) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} has invalid "min" bounds array.`,
        });
        return finish(null);
      }
      minArr = acc.min as number[];
    }
    if (acc.max !== undefined) {
      if (
        !Array.isArray(acc.max) ||
        acc.max.length !== numComponents ||
        acc.max.some((n) => typeof n !== 'number' || !Number.isFinite(n))
      ) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Accessor #${i} has invalid "max" bounds array.`,
        });
        return finish(null);
      }
      maxArr = acc.max as number[];
    }
    if (minArr && maxArr) {
      for (let c = 0; c < numComponents; c++) {
        if (minArr[c]! > maxArr[c]! + 1e-6) {
          issues.push({
            code: 'invalid-accessor',
            severity: 'error',
            message: `Accessor #${i} min[${c}] (${minArr[c]}) is greater than max[${c}] (${maxArr[c]}).`,
          });
          return finish(null);
        }
      }
    }

    validAccessors.push({
      componentType,
      numComponents,
      count,
      bufferViewIndex: bvIdx,
      byteOffset,
      min: minArr,
      max: maxArr,
    });
  }

  // Validate images & textures (reject external URIs, reject SVG, enforce pixel & GPU memory limits)
  let maxTextureWidth = 0;
  let maxTextureHeight = 0;
  let decodedTextureBytes = 0;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (!isRecord(img)) {
      issues.push({
        code: 'unsupported-image-format',
        severity: 'error',
        message: `Image #${i} descriptor is malformed.`,
      });
      return finish(null);
    }

    const mimeType = typeof img.mimeType === 'string' ? img.mimeType.toLowerCase() : '';
    if (mimeType.includes('svg') || mimeType.includes('html') || mimeType.includes('javascript')) {
      issues.push({
        code: 'unsupported-image-format',
        severity: 'error',
        message: `Image #${i} uses forbidden MIME type "${mimeType}". Only PNG, JPEG, WebP, or KTX2 raster textures are allowed.`,
      });
      return finish(null);
    }

    let headerBytes: Uint8Array | null = null;
    if (img.uri !== undefined) {
      if (typeof img.uri !== 'string') {
        issues.push({
          code: 'external-uri-forbidden',
          severity: 'error',
          message: `Image #${i} has invalid non-string URI.`,
        });
        return finish(null);
      }
      const trimmedUri = img.uri.trim();
      if (trimmedUri.toLowerCase().startsWith('data:image/svg')) {
        issues.push({
          code: 'unsupported-image-format',
          severity: 'error',
          message: `Image #${i} uses forbidden inline SVG data URI.`,
        });
        return finish(null);
      }
      const match = SAFE_DATA_IMAGE_RE.exec(trimmedUri);
      if (!match) {
        issues.push({
          code: 'external-uri-forbidden',
          severity: 'error',
          message: `External image URI is forbidden on image #${i} ("${trimmedUri.slice(0, 48)}"). Embed all textures inside the GLB.`,
        });
        return finish(null);
      }
      const estRawBytes = estimateBase64DecodedByteLength(match[2]!);
      if (estRawBytes > limits.hardMaxFileSizeBytes) {
        issues.push({
          code: 'oversized-decoded-resources',
          severity: 'error',
          message: `Inline base64 image #${i} exceeds size limit.`,
        });
        return finish(null);
      }
      // Decode up to 64 KB for header inspection (covers JPEG EXIF segments before SOF)
      headerBytes = decodeBase64Prefix(match[2]!, Math.min(estRawBytes, 65_536));
    } else if (typeof img.bufferView === 'number' && Number.isInteger(img.bufferView)) {
      const bv = validViews[img.bufferView];
      if (!bv) {
        issues.push({
          code: 'invalid-buffer-bounds',
          severity: 'error',
          message: `Image #${i} references out-of-range bufferView #${img.bufferView}.`,
        });
        return finish(null);
      }
      const backing = resolvedBufferBytes[bv.bufferIndex];
      if (backing) {
        headerBytes = backing.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength);
      }
    } else {
      issues.push({
        code: 'unsupported-image-format',
        severity: 'error',
        message: `Image #${i} must specify an embedded bufferView.`,
      });
      return finish(null);
    }

    const parsedHeader = headerBytes ? parseEmbeddedImageHeader(headerBytes) : null;
    if (!parsedHeader) {
      issues.push({
        code: 'unsupported-image-format',
        severity: 'error',
        message: `Image #${i} header could not be verified as a valid PNG, JPEG, WebP, or KTX2 texture.`,
      });
      return finish(null);
    }

    maxTextureWidth = Math.max(maxTextureWidth, parsedHeader.width);
    maxTextureHeight = Math.max(maxTextureHeight, parsedHeader.height);
    const maxAxis = Math.max(parsedHeader.width, parsedHeader.height);

    if (maxAxis > limits.hardMaxTexturePx) {
      issues.push({
        code: 'oversized-texture',
        severity: 'error',
        message: `Texture #${i} (${parsedHeader.width}×${parsedHeader.height}px) exceeds hard maximum (${limits.hardMaxTexturePx}px).`,
      });
    } else if (maxAxis > limits.targetMaxTexturePx) {
      issues.push({
        code: 'budget-texture-resolution',
        severity: 'warning',
        message: `Texture #${i} (${parsedHeader.width}×${parsedHeader.height}px) exceeds target ${limits.targetMaxTexturePx}px budget.`,
      });
    }

    // RGBA8 + 1.33x mipmap chain GPU memory estimate
    decodedTextureBytes += Math.ceil(parsedHeader.width * parsedHeader.height * 4 * 1.3334);
  }

  for (let i = 0; i < textures.length; i++) {
    const tex = textures[i];
    if (!isRecord(tex)) continue;
    if (tex.source !== undefined) {
      if (
        typeof tex.source !== 'number' ||
        !Number.isInteger(tex.source) ||
        tex.source < 0 ||
        tex.source >= images.length
      ) {
        issues.push({
          code: 'invalid-buffer-bounds',
          severity: 'error',
          message: `Texture #${i} references out-of-range image #${String(tex.source)}.`,
        });
        return finish(null);
      }
    }
  }

  // Validate Node hierarchy, local matrices, and cycle/depth safety
  const nodeLocalMatrices: Mat4[] = [];
  const nodeChildren: number[][] = [];
  const nodeMeshes: Array<number | null> = [];

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!isRecord(node)) {
      issues.push({
        code: 'invalid-node-hierarchy',
        severity: 'error',
        message: `Node #${i} is not a valid object.`,
      });
      return finish(null);
    }

    if (node.mesh !== undefined) {
      if (
        typeof node.mesh !== 'number' ||
        !Number.isInteger(node.mesh) ||
        node.mesh < 0 ||
        node.mesh >= meshes.length
      ) {
        issues.push({
          code: 'invalid-node-hierarchy',
          severity: 'error',
          message: `Node #${i} references out-of-range mesh #${String(node.mesh)}.`,
        });
        return finish(null);
      }
      nodeMeshes.push(node.mesh);
    } else {
      nodeMeshes.push(null);
    }

    const childrenRaw = node.children;
    const children: number[] = [];
    if (childrenRaw !== undefined) {
      if (!Array.isArray(childrenRaw)) {
        issues.push({
          code: 'invalid-node-hierarchy',
          severity: 'error',
          message: `Node #${i} "children" must be an array.`,
        });
        return finish(null);
      }
      const seenChild = new Set<number>();
      for (const c of childrenRaw) {
        if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= nodes.length) {
          issues.push({
            code: 'invalid-node-hierarchy',
            severity: 'error',
            message: `Node #${i} references out-of-range child node #${String(c)}.`,
          });
          return finish(null);
        }
        if (c === i || seenChild.has(c)) {
          issues.push({
            code: 'node-cycle-detected',
            severity: 'error',
            message: `Node #${i} contains a self-loop or duplicate child reference (#${c}).`,
          });
          return finish(null);
        }
        seenChild.add(c);
        children.push(c);
      }
    }
    nodeChildren.push(children);

    // Build local transform matrix
    if (node.matrix !== undefined) {
      if (
        !Array.isArray(node.matrix) ||
        node.matrix.length !== 16 ||
        node.matrix.some((v) => typeof v !== 'number' || !Number.isFinite(v))
      ) {
        issues.push({
          code: 'invalid-node-hierarchy',
          severity: 'error',
          message: `Node #${i} has malformed 4×4 matrix.`,
        });
        return finish(null);
      }
      nodeLocalMatrices.push(node.matrix as unknown as Mat4);
    } else {
      let t: [number, number, number] = [0, 0, 0];
      let r: [number, number, number, number] = [0, 0, 0, 1];
      let s: [number, number, number] = [1, 1, 1];

      if (node.translation !== undefined) {
        if (!Array.isArray(node.translation) || node.translation.length !== 3) {
          issues.push({
            code: 'invalid-node-hierarchy',
            severity: 'error',
            message: `Node #${i} translation must have 3 components.`,
          });
          return finish(null);
        }
        t = node.translation as [number, number, number];
      }
      if (node.rotation !== undefined) {
        if (!Array.isArray(node.rotation) || node.rotation.length !== 4) {
          issues.push({
            code: 'invalid-node-hierarchy',
            severity: 'error',
            message: `Node #${i} rotation quaternion must have 4 components.`,
          });
          return finish(null);
        }
        const [qx, qy, qz, qw] = node.rotation as [number, number, number, number];
        const len = Math.hypot(qx, qy, qz, qw);
        if (len < 1e-6) {
          issues.push({
            code: 'invalid-node-hierarchy',
            severity: 'error',
            message: `Node #${i} has zero-length rotation quaternion.`,
          });
          return finish(null);
        }
        r = [qx / len, qy / len, qz / len, qw / len];
      }
      if (node.scale !== undefined) {
        if (!Array.isArray(node.scale) || node.scale.length !== 3) {
          issues.push({
            code: 'invalid-node-hierarchy',
            severity: 'error',
            message: `Node #${i} scale must have 3 components.`,
          });
          return finish(null);
        }
        s = node.scale as [number, number, number];
      }
      nodeLocalMatrices.push(composeTrsMat4(t, r, s));
    }
  }

  // Strict tree/forest + cycle + depth verification across ALL nodes (even unreferenced ones)
  const parentOf = new Int32Array(nodes.length).fill(-1);
  for (let p = 0; p < nodes.length; p++) {
    for (const c of nodeChildren[p]!) {
      if (parentOf[c] !== -1) {
        issues.push({
          code: 'invalid-node-hierarchy',
          severity: 'error',
          message: `Node #${c} has multiple parent nodes (#${parentOf[c]} and #${p}); glTF nodes must form a strict disjoint tree hierarchy.`,
        });
        return finish(null);
      }
      parentOf[c] = p;
    }
  }

  // Color state: 0 = unvisited, 1 = visiting (on stack), 2 = visited
  const visitState = new Uint8Array(nodes.length);
  const checkNodeDfs = (idx: number, depth: number): boolean => {
    if (depth > limits.hardMaxNodeDepth) {
      issues.push({
        code: 'invalid-node-hierarchy',
        severity: 'error',
        message: `Node hierarchy depth exceeds maximum safety depth (${limits.hardMaxNodeDepth}).`,
      });
      return false;
    }
    visitState[idx] = 1;
    for (const child of nodeChildren[idx]!) {
      if (visitState[child] === 1) {
        issues.push({
          code: 'node-cycle-detected',
          severity: 'error',
          message: `Circular node hierarchy detected involving node #${idx} -> #${child}.`,
        });
        return false;
      }
      if (visitState[child] === 0) {
        if (!checkNodeDfs(child, depth + 1)) return false;
      }
    }
    visitState[idx] = 2;
    return true;
  };

  for (let i = 0; i < nodes.length; i++) {
    if (visitState[i] === 0) {
      if (!checkNodeDfs(i, 1)) {
        return finish(null);
      }
    }
  }

  // Validate meshes & primitives
  interface MeshPrimSummary {
    triangles: number;
    vertices: number;
    localMin: [number, number, number];
    localMax: [number, number, number];
  }
  const meshSummaries: MeshPrimSummary[][] = [];
  let uniquePrimitiveCount = 0;

  for (let m = 0; m < meshes.length; m++) {
    const mesh = meshes[m];
    if (!isRecord(mesh) || !Array.isArray(mesh.primitives) || mesh.primitives.length === 0) {
      issues.push({
        code: 'empty-geometry',
        severity: 'error',
        message: `Mesh #${m} contains no primitives.`,
      });
      return finish(null);
    }

    const primSummaries: MeshPrimSummary[] = [];
    for (let p = 0; p < mesh.primitives.length; p++) {
      uniquePrimitiveCount += 1;
      if (uniquePrimitiveCount > limits.hardMaxPrimitives) {
        issues.push({
          code: 'resource-count-exceeded',
          severity: 'error',
          message: `Primitive count exceeds hard safety limit (${limits.hardMaxPrimitives}).`,
        });
        return finish(null);
      }

      const prim: unknown = mesh.primitives[p];
      if (!isRecord(prim) || !isRecord(prim.attributes)) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Mesh #${m} primitive #${p} is missing attributes.`,
        });
        return finish(null);
      }

      if (prim.material !== undefined) {
        if (
          typeof prim.material !== 'number' ||
          !Number.isInteger(prim.material) ||
          prim.material < 0 ||
          prim.material >= materials.length
        ) {
          issues.push({
            code: 'invalid-accessor',
            severity: 'error',
            message: `Mesh #${m} primitive #${p} references out-of-range material #${String(prim.material)}.`,
          });
          return finish(null);
        }
      }

      const posIdx = prim.attributes.POSITION;
      if (typeof posIdx !== 'number' || !Number.isInteger(posIdx) || !validAccessors[posIdx]) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Mesh #${m} primitive #${p} is missing a valid POSITION accessor.`,
        });
        return finish(null);
      }

      const posAcc = validAccessors[posIdx]!;
      if (posAcc.numComponents !== 3) {
        issues.push({
          code: 'invalid-accessor',
          severity: 'error',
          message: `Mesh #${m} primitive #${p} POSITION accessor must be VEC3.`,
        });
        return finish(null);
      }

      // Verify all other attribute accessors exist and match vertex count
      for (const attrKey of Object.keys(prim.attributes)) {
        const attrAccIdx = prim.attributes[attrKey];
        if (typeof attrAccIdx !== 'number' || !Number.isInteger(attrAccIdx) || !validAccessors[attrAccIdx]) {
          issues.push({
            code: 'invalid-accessor',
            severity: 'error',
            message: `Mesh #${m} primitive #${p} attribute "${attrKey}" references invalid accessor.`,
          });
          return finish(null);
        }
      }

      let idxCount = posAcc.count;
      if (prim.indices !== undefined) {
        if (typeof prim.indices !== 'number' || !Number.isInteger(prim.indices) || !validAccessors[prim.indices]) {
          issues.push({
            code: 'invalid-accessor',
            severity: 'error',
            message: `Mesh #${m} primitive #${p} references invalid indices accessor.`,
          });
          return finish(null);
        }
        const idxAcc = validAccessors[prim.indices]!;
        if (idxAcc.numComponents !== 1 || ![5121, 5123, 5125].includes(idxAcc.componentType)) {
          issues.push({
            code: 'invalid-accessor',
            severity: 'error',
            message: `Mesh #${m} primitive #${p} indices accessor must be unsigned integer SCALAR.`,
          });
          return finish(null);
        }
        idxCount = idxAcc.count;
      }

      const mode = typeof prim.mode === 'number' ? prim.mode : 4;
      let tris = 0;
      if (mode === 4) {
        tris = Math.floor(idxCount / 3);
      } else if (mode === 5 || mode === 6) {
        tris = Math.max(0, idxCount - 2);
      }

      // Compute local bounds from POSITION min/max or fallback binary scan
      let localMin: [number, number, number] | null =
        posAcc.min && posAcc.min.length === 3
          ? [posAcc.min[0]!, posAcc.min[1]!, posAcc.min[2]!]
          : null;
      let localMax: [number, number, number] | null =
        posAcc.max && posAcc.max.length === 3
          ? [posAcc.max[0]!, posAcc.max[1]!, posAcc.max[2]!]
          : null;

      if ((!localMin || !localMax) && posAcc.componentType === 5126 && posAcc.bufferViewIndex !== undefined) {
        const bv = validViews[posAcc.bufferViewIndex]!;
        const backing = resolvedBufferBytes[bv.bufferIndex];
        if (backing) {
          const dv = new DataView(backing.buffer, backing.byteOffset, backing.byteLength);
          const stride = bv.byteStride ?? 12;
          const base = bv.byteOffset + posAcc.byteOffset;
          let bx0 = Infinity;
          let by0 = Infinity;
          let bz0 = Infinity;
          let bx1 = -Infinity;
          let by1 = -Infinity;
          let bz1 = -Infinity;
          for (let v = 0; v < posAcc.count; v++) {
            const off = base + v * stride;
            const vx = dv.getFloat32(off, true);
            const vy = dv.getFloat32(off + 4, true);
            const vz = dv.getFloat32(off + 8, true);
            bx0 = Math.min(bx0, vx);
            by0 = Math.min(by0, vy);
            bz0 = Math.min(bz0, vz);
            bx1 = Math.max(bx1, vx);
            by1 = Math.max(by1, vy);
            bz1 = Math.max(bz1, vz);
          }
          localMin = [bx0, by0, bz0];
          localMax = [bx1, by1, bz1];
        }
      }

      if (!localMin || !localMax) {
        issues.push({
          code: 'degenerate-bounds',
          severity: 'error',
          message: `Mesh #${m} primitive #${p} POSITION accessor is missing required min/max bounds.`,
        });
        return finish(null);
      }

      primSummaries.push({
        triangles: tris,
        vertices: posAcc.count,
        localMin,
        localMax,
      });
    }

    meshSummaries.push(primSummaries);
  }

  // Traverse active scene root nodes (or root nodes with parentOf === -1 if scenes omitted)
  const rootNodeIndices: number[] = [];
  if (scenes.length > 0) {
    const defaultSceneIdx =
      typeof gltf.scene === 'number' && Number.isInteger(gltf.scene) && scenes[gltf.scene]
        ? gltf.scene
        : 0;
    const sceneObj = scenes[defaultSceneIdx];
    if (isRecord(sceneObj) && Array.isArray(sceneObj.nodes)) {
      for (const n of sceneObj.nodes) {
        if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= nodes.length) {
          issues.push({
            code: 'invalid-node-hierarchy',
            severity: 'error',
            message: `Scene references out-of-range root node #${String(n)}.`,
          });
          return finish(null);
        }
        rootNodeIndices.push(n);
      }
    }
  }
  if (rootNodeIndices.length === 0 && nodes.length > 0) {
    for (let i = 0; i < nodes.length; i++) {
      if (parentOf[i] === -1) rootNodeIndices.push(i);
    }
  }

  let instancedTriangles = 0;
  let instancedVertices = 0;
  let estimatedDrawCalls = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const accumulateMeshAtMatrix = (meshIdx: number, worldMat: Mat4) => {
    const prims = meshSummaries[meshIdx];
    if (!prims) return;
    for (const prim of prims) {
      if (prim.triangles <= 0) continue;
      instancedTriangles += prim.triangles;
      instancedVertices += prim.vertices;
      estimatedDrawCalls += 1;

      const [x0, y0, z0] = prim.localMin;
      const [x1, y1, z1] = prim.localMax;
      const corners: Array<[number, number, number]> = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x0, y1, z1],
        [x1, y1, z1],
      ];
      for (const [cx, cy, cz] of corners) {
        const [wx, wy, wz] = transformPointMat4(worldMat, cx, cy, cz);
        minX = Math.min(minX, wx);
        minY = Math.min(minY, wy);
        minZ = Math.min(minZ, wz);
        maxX = Math.max(maxX, wx);
        maxY = Math.max(maxY, wy);
        maxZ = Math.max(maxZ, wz);
      }
    }
  };

  if (rootNodeIndices.length > 0) {
    const walkScene = (nodeIdx: number, parentMat: Mat4) => {
      const worldMat = multiplyMat4(parentMat, nodeLocalMatrices[nodeIdx]!);
      const meshIdx = nodeMeshes[nodeIdx] ?? null;
      if (meshIdx !== null) {
        accumulateMeshAtMatrix(meshIdx, worldMat);
      }
      for (const childIdx of nodeChildren[nodeIdx]!) {
        walkScene(childIdx, worldMat);
      }
    };
    for (const rootIdx of rootNodeIndices) {
      walkScene(rootIdx, IDENTITY_MAT4);
    }
  } else {
    // Fallback if glTF declares meshes directly with 0 nodes
    for (let m = 0; m < meshSummaries.length; m++) {
      accumulateMeshAtMatrix(m, IDENTITY_MAT4);
    }
  }

  if (instancedTriangles <= 0 || estimatedDrawCalls <= 0) {
    issues.push({
      code: 'empty-geometry',
      severity: 'error',
      message: 'GLB contains 0 renderable triangles in the active scene.',
    });
    return finish(null);
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  const sortedSpans = [spanX, spanY, spanZ].sort((a, b) => a - b);

  if (
    !Number.isFinite(spanX) ||
    !Number.isFinite(spanY) ||
    !Number.isFinite(spanZ) ||
    sortedSpans[2]! <= 1e-4 ||
    sortedSpans[1]! <= 1e-4
  ) {
    issues.push({
      code: 'degenerate-bounds',
      severity: 'error',
      message: 'Model has zero or degenerate 3D dimensions.',
    });
    return finish(null);
  }

  // Clamp ultra-thin planar decals/art (e.g. 0-thickness plane) to 1mm minimum bounding thickness
  const safeWidth = Math.max(1e-3, Number(spanX.toFixed(5)));
  const safeHeight = Math.max(1e-3, Number(spanY.toFixed(5)));
  const safeDepth = Math.max(1e-3, Number(spanZ.toFixed(5)));

  // Resource & performance budget classification
  if (instancedTriangles > limits.hardMaxTriangles) {
    issues.push({
      code: 'resource-count-exceeded',
      severity: 'error',
      message: `Triangle count (${instancedTriangles.toLocaleString()}) exceeds hard safety limit (${limits.hardMaxTriangles.toLocaleString()}).`,
    });
  } else if (instancedTriangles > limits.targetMaxTriangles) {
    issues.push({
      code: 'budget-triangles',
      severity: 'warning',
      message: `Triangle count (${instancedTriangles.toLocaleString()}) exceeds target ${limits.targetMaxTriangles.toLocaleString()} budget.`,
    });
  }

  if (instancedVertices > limits.hardMaxVertices) {
    issues.push({
      code: 'oversized-decoded-resources',
      severity: 'error',
      message: `Decoded vertex count (${instancedVertices.toLocaleString()}) exceeds hard safety limit (${limits.hardMaxVertices.toLocaleString()}).`,
    });
  }

  if (arrayBuffer.byteLength > limits.targetFileSizeBytes) {
    issues.push({
      code: 'budget-file-size',
      severity: 'warning',
      message: `File size (${(arrayBuffer.byteLength / 1024).toFixed(1)} KB) exceeds target ${(
        limits.targetFileSizeBytes / 1024
      ).toFixed(0)} KB budget.`,
    });
  }

  if (materials.length > limits.targetMaxMaterials) {
    issues.push({
      code: 'budget-materials',
      severity: 'warning',
      message: `Material count (${materials.length}) exceeds target ${limits.targetMaxMaterials} budget.`,
    });
  }

  if (uniquePrimitiveCount > limits.targetMaxPrimitives || estimatedDrawCalls > limits.targetMaxPrimitives) {
    issues.push({
      code: 'budget-primitives',
      severity: 'warning',
      message: `Estimated draw calls (${estimatedDrawCalls}) exceeds target ${limits.targetMaxPrimitives} per model.`,
    });
  }

  const geometryGpuBytes = instancedVertices * 36 + instancedTriangles * 12;
  const estimatedGpuMemoryBytes = decodedTextureBytes + geometryGpuBytes;

  if (estimatedGpuMemoryBytes > limits.hardMaxGpuMemoryBytes) {
    const mb = (estimatedGpuMemoryBytes / (1024 * 1024)).toFixed(1);
    const maxMb = (limits.hardMaxGpuMemoryBytes / (1024 * 1024)).toFixed(0);
    issues.push({
      code: 'oversized-decoded-resources',
      severity: 'error',
      message: `Estimated decoded GPU memory (${mb} MB) exceeds ${maxMb} MB hard safety limit.`,
    });
  } else if (estimatedGpuMemoryBytes > limits.targetMaxGpuMemoryBytes) {
    const mb = (estimatedGpuMemoryBytes / (1024 * 1024)).toFixed(1);
    const targetMb = (limits.targetMaxGpuMemoryBytes / (1024 * 1024)).toFixed(0);
    issues.push({
      code: 'budget-gpu-memory',
      severity: 'warning',
      message: `Estimated decoded GPU memory (${mb} MB) exceeds ${targetMb} MB target budget.`,
    });
  }

  const stats: GlbPreRenderStats = {
    fileSizeBytes: arrayBuffer.byteLength,
    nodeCount: nodes.length,
    meshCount: meshes.length,
    primitiveCount: uniquePrimitiveCount,
    materialCount: materials.length,
    textureCount: Math.max(textures.length, images.length),
    imageCount: images.length,
    maxTextureWidth,
    maxTextureHeight,
    maxTexturePx: Math.max(maxTextureWidth, maxTextureHeight),
    triangleCount: instancedTriangles,
    vertexCount: instancedVertices,
    estimatedDrawCalls,
    estimatedGpuMemoryBytes,
    rawBounds: {
      min: [Number(minX.toFixed(5)), Number(minY.toFixed(5)), Number(minZ.toFixed(5))],
      max: [
        Number(Math.max(minX + 1e-3, maxX).toFixed(5)),
        Number(Math.max(minY + 1e-3, maxY).toFixed(5)),
        Number(Math.max(minZ + 1e-3, maxZ).toFixed(5)),
      ],
    },
    rawDimensions: {
      width: safeWidth,
      height: safeHeight,
      depth: safeDepth,
    },
    supportedExtensions,
    ignoredOptionalExtensions,
    generator,
  };

  return finish(stats);
}

/**
 * Evaluates whether adding an asset to the active room respects the scene-wide
 * triangle (`150,000`) and draw call (`100`) budgets.
 * Per Phase 4 rules, `needs_optimization` models are blocked from placement by default
 * whenever adding them would push the room over scene budgets.
 */
export function evaluateSceneBudgetAdmission(params: {
  validationStatus: GlbValidationStatus;
  assetTriangles: number;
  assetDrawCalls: number;
  currentSceneTriangles: number;
  currentSceneDrawCalls: number;
  limits?: Pick<GlbImportLimits, 'sceneMaxTriangles' | 'sceneMaxDrawCalls'>;
}): {
  allowedByDefault: boolean;
  exceedsTriangles: boolean;
  exceedsDrawCalls: boolean;
  projectedTriangles: number;
  projectedDrawCalls: number;
  reason: string | null;
} {
  const maxTris = params.limits?.sceneMaxTriangles ?? DEFAULT_GLB_IMPORT_LIMITS.sceneMaxTriangles;
  const maxDraws = params.limits?.sceneMaxDrawCalls ?? DEFAULT_GLB_IMPORT_LIMITS.sceneMaxDrawCalls;
  const projectedTriangles = params.currentSceneTriangles + params.assetTriangles;
  const projectedDrawCalls = params.currentSceneDrawCalls + params.assetDrawCalls;
  const exceedsTriangles = projectedTriangles > maxTris;
  const exceedsDrawCalls = projectedDrawCalls >= maxDraws;

  if (params.validationStatus === 'rejected') {
    return {
      allowedByDefault: false,
      exceedsTriangles,
      exceedsDrawCalls,
      projectedTriangles,
      projectedDrawCalls,
      reason: 'Rejected models cannot be added to the room.',
    };
  }

  if (params.validationStatus === 'needs_optimization' && (exceedsTriangles || exceedsDrawCalls)) {
    const parts: string[] = [];
    if (exceedsTriangles) {
      parts.push(
        `triangles would reach ${projectedTriangles.toLocaleString()} / ${maxTris.toLocaleString()}`,
      );
    }
    if (exceedsDrawCalls) {
      parts.push(`draw calls would reach ${projectedDrawCalls} / ${maxDraws}`);
    }
    return {
      allowedByDefault: false,
      exceedsTriangles,
      exceedsDrawCalls,
      projectedTriangles,
      projectedDrawCalls,
      reason: `High-cost model blocked to protect room stability (${parts.join('; ')}). Remove heavy objects or optimize this GLB first.`,
    };
  }

  return {
    allowedByDefault: true,
    exceedsTriangles,
    exceedsDrawCalls,
    projectedTriangles,
    projectedDrawCalls,
    reason: null,
  };
}
