# Asset Pipeline — SpaceCraft 3D

## 1. Hybrid 3D Asset Strategy

SpaceCraft 3D combines two rendering pathways that share **100% of the same Scene Graph, Selection, Transform, Snapping, Collision, Surface Placement, Measurement, Budget, and Undo/Redo engines**:

1. **Binary glTF 2.0 (`.glb`) Models (`modelType: 'glb'`):**
   - Stored under `public/models/*.glb` and loaded lazily on demand via `src/features/furniture/glbLoaderCache.ts` + `GlbFurnitureMesh.tsx`.
   - Used for hero furniture pieces with sculpted silhouettes and multi-material PBR finishes (sofas, ergonomic chairs, gaming chairs, timber beds, media consoles, nightstands, botanical planters).
2. **Vertex-Colored Procedural Geometry (`modelType: 'procedural'`):**
   - Built deterministically at runtime in `src/features/furniture/ProceduralFurnitureMesh.tsx` and merged into a **single `BufferGeometry` per item (1 draw call)** cached in a 96-entry LRU map.
   - Also serves as the exact-metric **fallback renderer** if any `.glb` network request fails or is corrupted.

---

## 2. Coordinate & Normalization Rules (`src/engine/geometry/glbNormalization.ts`)

Every 3D model is normalized to strict SpaceCraft 3D spatial conventions:

- **Units:** Meters (`1.0 = 1 meter`). Uncalibrated `cm` (`> 15`) or `mm` (`> 400`) bounding boxes are auto-detected via `detectAuthoringUnitFactor`.
- **Up Axis:** Right-handed `+Y` up.
- **Origin / Pivot:**
  - Bottom contact plane aligned strictly to `Y = 0`.
  - Horizontal footprint centered at `(X = 0, Z = 0)` so Y-axis rotation pivots cleanly around the object's center.
- **Commercial Proportion Integrity:**
  - Items with `allowResize: false` use **uniform scaling** (`min(rx, ry, rz)`) bounded by declared `CatalogItem.dimensions` so commercial products are **never stretched non-uniformly per axis**.
  - Raw GLB bounding boxes NEVER overwrite verified commercial dimensions in the catalog or collision engine.

---

## 3. Compression & On-Demand Decoder Architecture

- `glbLoaderCache.ts` inspects the binary `.glb` JSON chunk (`inspectGlbExtensions`) **before** instantiating decoders:
  - Uncompressed PBR `.glb` files parse immediately via `GLTFLoader` (`~16.5 KB` gzip lazy chunk) with **0 KB** decoder overhead.
  - `EXT_meshopt_compression` dynamically imports `MeshoptDecoder` (`~7.3 KB` gzip).
  - `KHR_draco_mesh_compression` dynamically imports `DRACOLoader` (`/decoders/draco/`).
  - `KHR_texture_basisu` dynamically imports `KTX2Loader` (`/decoders/basis/`).
- Neither `GLTFLoader` nor any decoder is included in the initial application bundle (`vite.config.ts` splits `three/examples/jsm/(loaders|libs)` out of `vendor-three`).

---

## 4. Reference-Counted GPU Cache

- `acquireGlbAsset(url)` increments `entry.refCount` and deduplicates concurrent in-flight fetches.
- Multiple instances of the same `.glb` model in a room clone only the lightweight `THREE.Object3D` wrapper hierarchy while **sharing** underlying `THREE.BufferGeometry`, `THREE.Texture`, and tinted `THREE.MeshStandardMaterial` instances.
- `releaseGlbAsset(url)` decrements `entry.refCount` on unmount/deletion.
- `evictUnreferencedGlbEntries()` enforces `MAX_GLB_CACHE_ASSETS = 24` and `MAX_GLB_CACHE_BYTES = 16 MB`, strictly **never** disposing resources while `refCount > 0`.

---

## 5. Authoring & Validating Assets

| Command | Purpose |
| --- | --- |
| `node scripts/generate-studio-glbs.mjs` | Regenerates the 8 first-party CC0 binary `.glb` models in `public/models/` |
| `node scripts/generate-thumbnails.mjs` | Regenerates the 47 static SVG product thumbnails in `public/thumbnails/` |
| `npm run validate:assets` | Runs `scripts/validate-assets.mjs` across `catalogData.json`, `public/models/*.glb`, and `public/thumbnails/*.svg` |

### Enforced Asset Budgets (`scripts/validate-assets.mjs`)

| Metric | Warning Threshold | Hard Error Limit |
| --- | --- | --- |
| `.glb` Download Size | `> 350 KB` | **`<= 500 KB`** |
| Triangles / Model | `> 10,000` | **`<= 15,000`** |
| Texture Resolution | `> 512 px` | **`<= 1024 px`** |
| Materials / Model | `> 4` | **`<= 8`** |
| Primitives / Model | `> 6` | **`<= 12`** |
| Scene Triangles | `> 120,000` | **`<= 150,000`** |
| Scene Draw Calls | `> 80` | **`< 100`** |
