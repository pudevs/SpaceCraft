# Architecture Decision Records (ADRs)

## ADR-001: Pin TypeScript `~5.9.3` with ESLint 10 & Vite 8
- **Context:** Latest `typescript` on npm is `7.0.2`, while `typescript-eslint@8.74.0` declares peer compatibility `>=4.8.4 <6.1.0`.
- **Decision:** Pin `"typescript": "~5.9.3"` alongside `vite@8`, `react@19`, `@react-three/fiber@9`, `@react-three/drei@10`, `eslint@10`, `vitest@5`, and `tailwindcss@4`.
- **Consequences:** Zero peer dependency conflicts, rock-solid IDE/typecheck compatibility, full strict mode support.

## ADR-002: Pure Parametric Wall Segmentation Instead of Runtime CSG
- **Context:** Rectangular rooms need real door and window cutouts without heavy dependencies or triangulation glitches.
- **Decision:** Compute exact rectangular wall segments (solid spans, sills, lintels) purely in `src/engine/geometry/roomGeometry.ts`.
- **Consequences:** Ultra-low triangle count (~12 triangles per wall segment), zero runtime CSG library weight, 100% deterministic and unit-testable in Node without WebGL.

## ADR-003: Unified 2D/3D Viewport via Orthographic Top-Down Projection
- **Context:** 2D and 3D views must share a single data source with no duplicate object management system.
- **Decision:** Render both 2D and 3D inside the same R3F scene driven by `useSceneStore`. Switching to `2D` activates top-down orthographic camera in `CameraRig` without overwriting the user's saved 3D projection (`perspective` vs `orthographic`).
- **Consequences:** Guaranteed 1:1 visual and spatial consistency between 2D and 3D, seamless `3D -> 2D -> 3D` round-trips.

## ADR-004: Explicit Procedural Simulation Metadata in Catalog
- **Context:** Fabricated commercial prices, brands, or store URLs are strictly forbidden.
- **Decision:** Mark simulated procedural and first-party studio models explicitly with `isSimulated: true`, `price: null`, and `purchaseUrl: null` (enforced automatically by `scripts/validate-assets.mjs`).
- **Consequences:** Honest UX, zero invented retail data, and clean support for user-entered store quotes alongside verified reference SKUs.

## ADR-005: `frameloop="demand"` with Explicit Stress Benchmark Mode
- **Context:** Continuous 60 FPS rendering on an idle interior room wastes battery, yet performance testing requires measuring sustained frame time.
- **Decision:** Default R3F `<Canvas>` to `frameloop="demand"`, invalidating on interactions and state updates, with an opt-in Continuous FPS Probe (`PerfProbe.tsx`) reporting average, median (`P50`), and `P95` active frame times separately from Demand Idle.
- **Consequences:** Zero idle GPU load paired with authentic WebGL telemetry.

## ADR-006: Merged Vertex-Colored Procedural Geometry Cache
- **Context:** Unbatched multi-part furniture models issued 5–11 draw calls per object in Phase 1.
- **Decision:** Merge all parts of each procedural model into a single vertex-colored `BufferGeometry` cached by `(kind, width, depth, height, color, accentColor)` with bounded 96-entry LRU `.dispose()`.
- **Consequences:** Every procedural item renders in **1 draw call**.

## ADR-007: Bounded Domain Snapshot History Stack (50 Entries)
- **Context:** Undo/Redo must cover furniture, room dimensions, materials, openings, and budget settings without coupling to `THREE.Object3D` or polluting history with selection/camera state.
- **Decision:** Store plain cloned `{ projectName, room, furniture, budget }` snapshots (`maxEntries = 50`) in `src/engine/history/historyStack.ts`, guarded by `snapshotsAreEqual` and batching.
- **Consequences:** Tiny memory footprint (< 5 KB per room snapshot) and zero command-inversion drift.

## ADR-008: Lightweight AABB + 2D OBB SAT + Vertical Range Instead of Physics Engine
- **Context:** Interior fit validation needs exact rotated footprint overlap, door clearance checks, and surface stacking without bundling a 200+ KB physics engine.
- **Decision:** Implement pure TypeScript `AABB2D` broad-phase, 4-axis `OBB2D` SAT narrow-phase, convex polygon SAT for door swing sectors, and `Y` interval checks in `src/engine/geometry/obb2d.ts` & `src/engine/collision/collisionEngine.ts`.
- **Consequences:** Sub-millisecond validation, zero physics jitter, exact edge-touching tolerance.

## ADR-009: String-ID Parent-Child Surface Hierarchy (`parentId` & `hostWall`)
- **Context:** Monitors, table lamps, shelf decor, and wall art require surface relationships that survive JSON export/import, IndexedDB persistence, Undo/Redo, and page reloads without `Object3D` parenting.
- **Decision:** Persist `surfaceType`, `parentId: string | null`, and `hostWall: WallId | null` on `FurnitureInstance` in `schemaVersion: 2`.
- **Consequences:** Flat, serializable Scene Graph JSON.

## ADR-010: Per-Wall Static Room Batching (`roomMeshBuilder.ts`) & Opt-In Real-Time Shadows
- **Context:** Phase 2's 36-item Stress Scene issued `118` draw calls on `Medium` because room wall segments, baseboards, window frames/mullions, and door assemblies were separate `<mesh>` nodes (~42 room draw calls) and directional shadows were active by default.
- **Decision:** Merge each wall's solid spans into 1 world-UV `BufferGeometry`, merge all wall trim/baseboards/frames/mullions/door assemblies into 1 vertex-colored `BufferGeometry`, merge window glass per wall, dispose superseded buffers via `useEffect`, and make real-time shadows opt-in (`realtimeShadows: false` default).
- **Consequences:** Cut Default Room draw calls from `63 -> 21` (`-66.7%`) and 36-item Stress Scene draw calls from `118 -> 48` (`88 < 100` even when real-time shadows are toggled ON).

## ADR-011: Native IndexedDB Repository + Single-Flight `AutoSaveController`
- **Context:** Phase 3 requires multi-project storage, thumbnails, preferences, idempotent Phase 1/2 migration, and resilience against Private Browsing / Quota errors without adding unnecessary wrapper libraries.
- **Decision:** Build a React-independent `ProjectRepository` (`src/features/project/projectRepository.ts`) backed by native IndexedDB (`projects`, `thumbnails`, `preferences`, `catalogMeta`) with automatic `InMemoryProjectStorageDriver` fallback, paired with a serialized single-flight `AutoSaveController` (`autoSaveController.ts`) and `BroadcastChannel` multi-tab sync.
- **Consequences:** 0 KB external dependency cost, strict async write ordering (impossible for slow earlier writes to overwrite newer edits), idempotent verified `localStorage` migration, and deterministic unit testing in Node.

## ADR-012: Backward-Compatible `schemaVersion: 2` Extensions
- **Context:** Phase 3 introduces room PBR roughness/repeat/lighting, per-item `ownershipStatus`/`customPrice`, project `budget`, and exported `assetCredits`, while requiring seamless compatibility with `v0`, `v1`, and Phase 2 `v2` files.
- **Decision:** Keep `CURRENT_SCHEMA_VERSION = 2` with optional Zod-validated extensions and deterministic defaults in engine consumers, preserving `v0 -> v1 -> v2` forward migration.
- **Consequences:** 100% forward and backward compatibility across Phase 1, Phase 2, and Phase 3 project files without breaking existing schema tests.

## ADR-013: Hybrid First-Party CC0 Binary GLB + Procedural Pipeline with Lazy Decoders
- **Context:** External unverified 3D models carry copyright/budget risks, and bundling Draco/KTX2/Meshopt decoders into the startup bundle inflates initial JS load.
- **Decision:** Author 8 first-party `CC0-1.0` binary `.glb` models (`scripts/generate-studio-glbs.mjs`) alongside 39 merged procedural models, validate all budgets via `scripts/validate-assets.mjs`, split `GlbFurnitureMesh` and compression decoders out of `vendor-three` in `vite.config.ts`, inspect `.glb` JSON headers before dynamically importing decoders, and reference-count GPU geometries/textures/materials in `glbLoaderCache.ts`.
- **Consequences:** `182.6 KB` total across all 8 `.glb` files, `0 KB` decoder bloat on initial load, `47/100` draw calls on the 24-item GLB Mixed Stress Scene, and automatic procedural fallback on network failure.

## ADR-014: Honest VNĐ Budget & Shopping List Calculation Rules
- **Context:** Interior budgeting tools often mislead users by treating unpriced items as `0 ₫`, adding owned furniture into new purchase totals, or summing USD and VNĐ numbers directly.
- **Decision:** Implement pure `src/engine/budget/budgetEngine.ts` that tracks `isCompleteCost = (unknownPlannedCount === 0)`, excludes `owned` items from purchase totals unless `includeOwnedInTotal` is toggled on, isolates mismatched currencies (`currency-mismatch`), and groups Shopping List rows only when `catalogId`, scaled dimensions, ownership, and unit price match.
- **Consequences:** Transparent, trustworthy cost planning in `VNĐ` (with `USD`/`EUR` currency support) and clean UTF-8 BOM CSV exports.
