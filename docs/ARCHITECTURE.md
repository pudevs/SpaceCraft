# Architecture — 3D Living Space Studio

## 1. High-Level Separation of Concerns

The codebase strictly separates UI, ephemeral editor state, persisted Scene Graph + Undo/Redo history, React-independent IndexedDB persistence, pure spatial/budget engines, and R3F WebGL rendering:

```text
+-------------------------------------------------------------------------------+
|  UI Layer (React 19 + Tailwind v4)                                            |
|  ProjectDashboard (Lazy) | TopBar | CatalogPanel | RoomBuilder | Inspector    |
|  BudgetPanel & ShoppingList | ExportDialog | QuickGuideModal | MobileDock     |
+--------------------------------------+----------------------------------------+
                                       | Selective Zustand Subscriptions
                                       v
+-------------------------------------------------------------------------------+
|  State & Session Coordination Layer                                           |
|  useSceneStore (Pure JSON Scene Graph v2 + Budget + 50-step Domain Undo/Redo) |
|  useEditorStore (Screen, Tools, Snapping, Measurements, SaveStatus, Perf HUD) |
|  projectSession.ts (AutoSaveController single-flight queue + Tab Sync)        |
+----------------------+------------------------------------+-------------------+
                       |                                    |
                       v                                    v
+------------------------------------------+  +---------------------------------+
|  Pure Engine Layer (src/engine/)         |  |  Persistence & Validation       |
|  - geometry/roomGeometry.ts              |  |  - schemas/sceneSchema.ts       |
|  - geometry/furnitureBounds.ts           |  |    (v0 -> v1 -> v2 + Zod)       |
|  - geometry/obb2d.ts (AABB + OBB SAT)    |  |  - projectRepository.ts         |
|  - geometry/glbNormalization.ts          |  |    (IndexedDB: projects,        |
|  - snapping/snappingEngine.ts            |  |     thumbnails, preferences,    |
|  - collision/collisionEngine.ts          |  |     catalogMeta + Mem fallback) |
|  - surface/surfacePlacement.ts           |  |  - autoSaveController.ts        |
|  - measurement/measurementEngine.ts      |  |  - projectIO.ts (JSON & CSV)    |
|  - budget/budgetEngine.ts                |  +---------------------------------+
|  - history/historyStack.ts               |
|  - optimization/qualityPresets.ts        |
|  - optimization/resourceTracker.ts       |
+----------------------+-------------------+
                       | Pure Coordinates, Bounds, Costs & Validation
                       v
+-------------------------------------------------------------------------------+
|  3D/2D Viewport Layer (React Three Fiber v9 + Three.js + Drei v10 — Lazy)     |
|  StudioViewport -> CameraRig, Lighting Presets, RoomMesh (roomMeshBuilder),   |
|                    FurnitureLayer -> ProceduralFurnitureMesh | GlbFurnitureMesh|
|                    MeasurementLayer, ViewportBridge (PNG/Thumb), PerfProbe    |
+-------------------------------------------------------------------------------+
```

## 2. Coordinate System & Units

- **Internal Unit:** Meters (`m`).
- **UI Display / Input:** User-selectable `m` or `cm` (converted exclusively via `src/utils/units.ts` and edited via `NumericInput`).
- **World Origin `(0, 0, 0)`:** Center of the room floor (`Y = 0` floor top surface, `X ∈ [-width/2, +width/2]`, `Z ∈ [-length/2, +length/2]`, `Y ∈ [0, height]`).

## 3. Scene Graph JSON (`schemaVersion: 2`)

Validated and migrated via Zod (`src/schemas/sceneSchema.ts`):

- `schemaVersion`: `2` (migrates `v0` and Phase 1 `v1` payloads forward automatically and idempotently).
- `metadata`: `id`, `name`, `createdAt`, `updatedAt`.
- `room`: `width`, `length`, `height`, `wallThickness`, `wallColor`, `wallMaterial`, `wallRoughness?`, `wallTextureRepeat?`, `floorColor`, `floorMaterial`, `floorRoughness?`, `floorTextureRepeat?`, `lightingPreset?`, `openings[]`.
- `furniture[]`: `id`, `catalogId`, `name`, `position: [x, y, z]`, `rotationY`, `scale: [sx, sy, sz]`, `color`, `locked?`, `visible?`, `surfaceType?`, `parentId?`, `hostWall?`, `ownershipStatus?` (`'planned' | 'owned'`), `customPrice?`.
- `camera`: `preset`, `viewMode`, `projection`.
- `budget?`: `targetAmount`, `currency` (`'VND' | 'USD' | 'EUR'`), `includeOwnedInTotal?`.
- `assetCredits?`: Exported provenance manifest (`catalogId`, `name`, `modelType`, `source`, `license`, `attribution`).

## 4. IndexedDB Persistence & Auto-Save Architecture

- **React-Independent Repository (`projectRepository.ts`):** Native IndexedDB (`spacecraft3d_studio_db`) with 4 object stores (`projects`, `thumbnails`, `preferences`, `catalogMeta`) behind an abstract `ProjectStorageDriver` + `InMemoryProjectStorageDriver` fallback for Private Browsing / unit tests.
- **Safe Legacy Migration:** Reads `spacecraft3d.draft.v2` / `v1`, validates via Zod, writes to IndexedDB, and verifies read-back before marking `legacyDraftMigratedV2 = true` (never deleting legacy `localStorage` data prematurely).
- **Strict Save Ordering (`autoSaveController.ts`):** Debounced single-flight queue coalesces rapid edits and runs subsequent saves strictly after any in-flight IndexedDB transaction finishes, preventing out-of-order overwrites.
- **Multi-Tab Awareness:** `BroadcastChannel('spacecraft3d_projects_sync')` alerts open tabs if the active project is modified elsewhere, offering non-destructive reload vs keep-editing choices.

## 5. Rendering, Room Batching & GLB Pipeline

- **`frameloop="demand"` & Opt-in Shadows:** 0% idle GPU usage; real-time directional shadows are disabled by default (`realtimeShadows: false`) to preserve mobile/integrated GPU headroom.
- **Batched Static Room Geometry (`roomMeshBuilder.ts`):** Merges each wall's solid spans/lintels/sills into 1 world-UV mesh, all wall trim/baseboards/door jambs/door leaves/window mullions into 1 vertex-colored mesh, and window panes into 1 glass mesh per wall — cutting Default Room draw calls from `63` (Phase 2) down to **`21`**.
- **Hybrid GLB + Procedural Furniture:** `GlbFurnitureMesh` (lazy chunk) + `glbLoaderCache` normalizes Y-up/floor contact and uniform commercial scale, inspects binary `.glb` headers to lazy-load Draco/Meshopt/KTX2 decoders only when required, and reference-counts shared GPU buffers (`BufferGeometry`, `Texture`, tinted `MeshStandardMaterial`).
