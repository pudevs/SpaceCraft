import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GlbRawBounds } from '@/engine/geometry/glbNormalization';
import type { ValidationSeverity } from '@/types/scene';

export const MAX_GLB_CACHE_ASSETS = 24;
export const MAX_GLB_CACHE_BYTES = 16 * 1024 * 1024; // 16 MB binary budget

export interface CachedGlbEntry {
  url: string;
  byteLength: number;
  refCount: number;
  lastAccessedAt: number;
  templateScene: THREE.Group;
  rawBounds: GlbRawBounds;
  geometries: Set<THREE.BufferGeometry>;
  baseMaterials: Set<THREE.Material>;
  derivedMaterials: Map<string, THREE.MeshStandardMaterial>;
  textures: Set<THREE.Texture>;
  loadMs: number;
  decodeMs: number;
}

export interface GlbCacheDiagnostics {
  cachedAssetCount: number;
  totalCachedBytes: number;
  activeReferencedAssets: number;
  totalRefCount: number;
  evictedCount: number;
}

const assetCache = new Map<string, CachedGlbEntry>();
const inFlightLoads = new Map<
  string,
  {
    promise: Promise<CachedGlbEntry>;
    progressListeners: Set<(percent: number) => void>;
    latestProgress: number;
  }
>();
let totalEvictedCount = 0;

/**
 * Peeks into the binary GLB JSON chunk header to detect compression extensions
 * so Draco, Meshopt, and KTX2 decoders are NEVER imported unless actually required.
 */
export function inspectGlbExtensions(arrayBuffer: ArrayBuffer): string[] {
  if (arrayBuffer.byteLength < 20) return [];
  const view = new DataView(arrayBuffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) return [];
  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4e4f534a || 20 + jsonLen > arrayBuffer.byteLength) return [];

  try {
    const decoder = new TextDecoder('utf-8');
    const jsonText = decoder.decode(new Uint8Array(arrayBuffer, 20, jsonLen));
    const parsed = JSON.parse(jsonText) as {
      extensionsUsed?: unknown;
      extensionsRequired?: unknown;
    };
    const used = Array.isArray(parsed.extensionsUsed)
      ? parsed.extensionsUsed.filter((x): x is string => typeof x === 'string')
      : [];
    const req = Array.isArray(parsed.extensionsRequired)
      ? parsed.extensionsRequired.filter((x): x is string => typeof x === 'string')
      : [];
    return Array.from(new Set([...used, ...req]));
  } catch {
    return [];
  }
}

async function createConfiguredGltfLoader(
  extensions: readonly string[],
  renderer?: THREE.WebGLRenderer,
): Promise<{ loader: GLTFLoader; disposeLoaders: () => void }> {
  const loader = new GLTFLoader();
  const cleanups: Array<() => void> = [];

  if (extensions.includes('EXT_meshopt_compression')) {
    const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
    loader.setMeshoptDecoder(MeshoptDecoder);
  }

  if (extensions.includes('KHR_draco_mesh_compression')) {
    const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
    const draco = new DRACOLoader();
    draco.setDecoderPath('/decoders/draco/');
    loader.setDRACOLoader(draco);
    cleanups.push(() => draco.dispose());
  }

  if (extensions.includes('KHR_texture_basisu') && renderer) {
    const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js');
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath('/decoders/basis/');
    ktx2.detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
    cleanups.push(() => ktx2.dispose());
  }

  return {
    loader,
    disposeLoaders: () => {
      for (const fn of cleanups) fn();
    },
  };
}

async function fetchArrayBufferWithProgress(
  url: string,
  onProgress: (percent: number) => void,
): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} loading GLB "${url}"`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) {
    throw new Error(`Received HTML fallback instead of binary GLB for "${url}"`);
  }

  const totalBytes = Number(response.headers.get('content-length') ?? 0);
  if (!response.body || totalBytes <= 0) {
    const buf = await response.arrayBuffer();
    onProgress(100);
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      onProgress(Math.min(99, Math.round((received / totalBytes) * 100)));
    }
  }

  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onProgress(100);
  return merged.buffer;
}

function collectResourcesAndBounds(root: THREE.Group): {
  rawBounds: GlbRawBounds;
  geometries: Set<THREE.BufferGeometry>;
  baseMaterials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
} {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const geometries = new Set<THREE.BufferGeometry>();
  const baseMaterials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry instanceof THREE.BufferGeometry) {
        geometries.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        baseMaterials.add(m);
        if (m instanceof THREE.MeshStandardMaterial) {
          for (const tex of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap, m.emissiveMap]) {
            if (tex) textures.add(tex);
          }
        }
      }
    }
  });

  const rawBounds: GlbRawBounds = box.isEmpty()
    ? { min: [-0.4, 0, -0.4], max: [0.4, 0.8, 0.4] }
    : {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      };

  return { rawBounds, geometries, baseMaterials, textures };
}

function disposeEntryResources(entry: CachedGlbEntry): void {
  for (const derived of entry.derivedMaterials.values()) {
    derived.dispose();
  }
  entry.derivedMaterials.clear();

  for (const mat of entry.baseMaterials) {
    mat.dispose();
  }
  entry.baseMaterials.clear();

  for (const tex of entry.textures) {
    tex.dispose();
  }
  entry.textures.clear();

  for (const geo of entry.geometries) {
    geo.dispose();
  }
  entry.geometries.clear();
}

/**
 * Evicts unreferenced (`refCount === 0`) LRU entries when cache exceeds asset count or byte budget.
 * Strictly NEVER disposes any geometry, texture, or material while `refCount > 0`.
 */
export function evictUnreferencedGlbEntries(
  maxAssets = MAX_GLB_CACHE_ASSETS,
  maxBytes = MAX_GLB_CACHE_BYTES,
): number {
  let totalBytes = 0;
  for (const entry of assetCache.values()) {
    totalBytes += entry.byteLength;
  }

  if (assetCache.size <= maxAssets && totalBytes <= maxBytes) {
    return 0;
  }

  const unreferenced = Array.from(assetCache.values())
    .filter((e) => e.refCount <= 0)
    .sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

  let evicted = 0;
  for (const candidate of unreferenced) {
    if (assetCache.size <= maxAssets && totalBytes <= maxBytes) break;
    disposeEntryResources(candidate);
    assetCache.delete(candidate.url);
    totalBytes -= candidate.byteLength;
    evicted += 1;
    totalEvictedCount += 1;
  }

  return evicted;
}

export async function acquireGlbAsset(
  url: string,
  options?: {
    renderer?: THREE.WebGLRenderer;
    onProgress?: (percent: number) => void;
  },
): Promise<CachedGlbEntry> {
  const existing = assetCache.get(url);
  if (existing) {
    existing.refCount += 1;
    existing.lastAccessedAt = Date.now();
    options?.onProgress?.(100);
    return existing;
  }

  const inflight = inFlightLoads.get(url);
  if (inflight) {
    if (options?.onProgress) {
      inflight.progressListeners.add(options.onProgress);
      options.onProgress(inflight.latestProgress);
    }
    const loaded = await inflight.promise;
    loaded.refCount += 1;
    loaded.lastAccessedAt = Date.now();
    return loaded;
  }

  const progressListeners = new Set<(percent: number) => void>();
  if (options?.onProgress) {
    progressListeners.add(options.onProgress);
  }

  const tracker = {
    promise: Promise.resolve(null as unknown as CachedGlbEntry),
    progressListeners,
    latestProgress: 5,
  };

  const notifyProgress = (pct: number) => {
    tracker.latestProgress = pct;
    for (const cb of tracker.progressListeners) {
      cb(pct);
    }
  };

  tracker.promise = (async () => {
    const fetchStart = performance.now();
    const arrayBuffer = await fetchArrayBufferWithProgress(url, notifyProgress);
    const loadMs = performance.now() - fetchStart;

    if (arrayBuffer.byteLength < 20) {
      throw new Error(`Invalid GLB file "${url}": payload too small (${arrayBuffer.byteLength} B).`);
    }
    const magic = new DataView(arrayBuffer).getUint32(0, true);
    if (magic !== 0x46546c67) {
      throw new Error(`Invalid GLB file "${url}": missing binary glTF 2.0 header.`);
    }

    const decodeStart = performance.now();
    const extensions = inspectGlbExtensions(arrayBuffer);
    const { loader, disposeLoaders } = await createConfiguredGltfLoader(
      extensions,
      options?.renderer,
    );

    const basePath = url.slice(0, Math.max(0, url.lastIndexOf('/') + 1));
    try {
      const gltf = await loader.parseAsync(arrayBuffer, basePath);
      const decodeMs = performance.now() - decodeStart;
      const { rawBounds, geometries, baseMaterials, textures } = collectResourcesAndBounds(
        gltf.scene,
      );

      const entry: CachedGlbEntry = {
        url,
        byteLength: arrayBuffer.byteLength,
        refCount: 0,
        lastAccessedAt: Date.now(),
        templateScene: gltf.scene,
        rawBounds,
        geometries,
        baseMaterials,
        derivedMaterials: new Map(),
        textures,
        loadMs,
        decodeMs,
      };

      assetCache.set(url, entry);
      evictUnreferencedGlbEntries();
      return entry;
    } finally {
      disposeLoaders();
    }
  })();

  inFlightLoads.set(url, tracker);

  try {
    const entry = await tracker.promise;
    entry.refCount += 1;
    entry.lastAccessedAt = Date.now();
    return entry;
  } finally {
    inFlightLoads.delete(url);
  }
}

export function releaseGlbAsset(url: string): void {
  const entry = assetCache.get(url);
  if (!entry) return;
  entry.refCount = Math.max(0, entry.refCount - 1);
  entry.lastAccessedAt = Date.now();
  if (entry.refCount === 0) {
    evictUnreferencedGlbEntries();
  }
}

/**
 * Clones the lightweight Object3D node hierarchy of a cached GLB while SHARING
 * all GPU BufferGeometries, Textures, and cached color-variant Materials across instances.
 */
export function instantiateSharedGlbClone(
  entry: CachedGlbEntry,
  options: {
    primaryColor: string;
    shadows: boolean;
    validationState: ValidationSeverity;
  },
): THREE.Group {
  const clone = entry.templateScene.clone(true);
  const isInvalid = options.validationState === 'invalid';
  const isWarning = options.validationState === 'warning';
  const colorUpper = options.primaryColor.toUpperCase();

  clone.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = options.shadows;
    node.receiveShadow = options.shadows;

    const applyVariant = (baseMat: THREE.Material): THREE.Material => {
      if (!(baseMat instanceof THREE.MeshStandardMaterial)) return baseMat;
      const isPrimary =
        baseMat.name.toLowerCase().includes('primary') || entry.baseMaterials.size === 1;
      const key = `${baseMat.uuid}:${isPrimary ? colorUpper : 'BASE'}:${options.validationState}`;

      const cached = entry.derivedMaterials.get(key);
      if (cached) return cached;

      const derived = baseMat.clone();
      if (isPrimary && !derived.map) {
        derived.color.set(colorUpper);
      }
      if (isInvalid) {
        derived.emissive.set('#EF4444');
        derived.emissiveIntensity = 0.35;
        derived.transparent = true;
        derived.opacity = 0.82;
      } else if (isWarning) {
        derived.emissive.set('#F59E0B');
        derived.emissiveIntensity = 0.18;
      } else {
        derived.emissive.set('#000000');
        derived.emissiveIntensity = 0;
      }
      entry.derivedMaterials.set(key, derived);
      return derived;
    };

    if (Array.isArray(node.material)) {
      node.material = node.material.map(applyVariant);
    } else if (node.material) {
      node.material = applyVariant(node.material);
    }
  });

  return clone;
}

export function getGlbCacheDiagnostics(): GlbCacheDiagnostics {
  let totalCachedBytes = 0;
  let activeReferencedAssets = 0;
  let totalRefCount = 0;

  for (const entry of assetCache.values()) {
    totalCachedBytes += entry.byteLength;
    if (entry.refCount > 0) {
      activeReferencedAssets += 1;
      totalRefCount += entry.refCount;
    }
  }

  return {
    cachedAssetCount: assetCache.size,
    totalCachedBytes,
    activeReferencedAssets,
    totalRefCount,
    evictedCount: totalEvictedCount,
  };
}
