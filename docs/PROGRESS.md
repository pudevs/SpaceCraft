# Progress Log

## Current Milestone

**Phase 4 — External Assets & Custom Furniture (Milestone 4.1 IN_PROGRESS — Secure GLB Import Validator)**

### Phase 4 Atomic Task Log
- **[DONE] DOM Remount Hardening:** Removed React StrictMode mount doubling, and replaced direct `appendChild`/`removeChild` download flows with isolated `anchor.remove()` cleanup for JSON, CSV, and PNG exports to prevent stale DOM/React reconciliation failures.
- **[DONE] Placement Correction:** Restored realistic room bounds, floor/tabletop/wall support checks, collision blocking, door clearance, wall snapping, tabletop/shelf magnetic snapping, and room-resize clamping. Curtains are the intentional exception: they may overlap a window opening but remain constrained to an interior wall. Explicit object lock remains the only manual transform lock.
- **[DONE] Task 4.0.1:** Audited Phase 3 baseline (`47` catalog items, `57/57` unit tests, `433.89 KB` gzip initial JS, `9/9` Playwright WebGL E2E tests after adding Dashboard transition wait in `e2e/phase3.spec.ts`), verified Git status (`main` at `10f2e2e`), and hardened `.gitignore`.
- **[IN_PROGRESS] Task 4.1.1:** Implement pure TypeScript GLB binary security & performance validator (`src/engine/validation/glbValidator.ts`) + deterministic binary fixture builder & unit tests (`src/tests/glbValidator.test.ts`).

---

## Completed in Phase 3

### Milestone 3.0 — Audit & Performance Foundation
- Verified Phase 2 baseline (`42` unit tests, `4` E2E tests, `63` Default Room draw calls, `118` 36-Item Stress Scene draw calls; workspace has no `.git` initialized).
- Implemented `src/features/room/roomMeshBuilder.ts` and refactored `src/features/room/RoomMesh.tsx` to merge per-wall segments (with world-meter UVs), architectural trim/baseboards/frames/mullions/door leaves (vertex-colored), and window panes, with explicit `.dispose()` cleanup (fixing a Phase 2 `ShapeGeometry` leak on door swing sectors and a `TopBar` migration toast label bug).
- Made directional shadows opt-in (`realtimeShadows: false` default) and upgraded `PerfProbe.tsx` / `PerformanceMonitor.tsx` / `resourceTracker.ts` with Median (`P50`) & `P95` active frame times, GPU buffer estimates, GLB load/decode timing, and a 24-item `GLB Mix` benchmark scene.
- Cut Default Room draw calls from `63 -> 21` (`31` with shadows ON) and 36-Item Stress Scene draw calls from `118 -> 48` (`88 < 100` even with shadows ON).

### Milestone 3.1 — IndexedDB Persistence & Project Dashboard
- Built React-independent `ProjectRepository` (`src/features/project/projectRepository.ts`) backed by native IndexedDB (`spacecraft3d_studio_db`: `projects`, `thumbnails`, `preferences`, `catalogMeta`) + automatic `InMemoryProjectStorageDriver` session fallback for restricted/private contexts.
- Implemented idempotent Phase 1 (`v1`) & Phase 2 (`v2`) `localStorage` draft migration with Zod validation and read-back verification before marking migrated (never deleting legacy `localStorage` keys prematurely).
- Built single-flight `AutoSaveController` (`src/features/project/autoSaveController.ts`) guaranteeing strict async write ordering, `flush()` on project switches, `visibilitychange` persistence, `BroadcastChannel` multi-tab conflict banners, and live status pills (`Saved`, `Unsaved`, `Saving…`, `Save Failed · Backup`).
- Built Apple-inspired `ProjectDashboard.tsx` (lazy-loaded, zero Three.js canvases on cards, static saved WebGL or 2D SVG plan thumbnails `thumbnailPreview.ts`, Continue Recent hero, Search, Sort, Rename, Duplicate, Delete with Confirmation, Import/Export JSON, friendly Empty State, and **7 Rectangular Room Templates** in `roomTemplates.ts`).

### Milestone 3.2 — GLB Asset Pipeline & Asset Validator
- Implemented pure metric/Y-up normalization (`src/engine/geometry/glbNormalization.ts`) aligning floor contact to `Y = 0`, centering `X/Z` pivots, inferring `m`/`cm`/`mm` units, and locking uniform scale on commercial models (`allowResize: false`) to prevent non-uniform distortion.
- Built reference-counted LRU `glbLoaderCache.ts` (`MAX_GLB_CACHE_ASSETS = 24`, `MAX_GLB_CACHE_BYTES = 16 MB`) + lazy `GlbFurnitureMesh.tsx` with byte-stream progress badges, shared GPU geometries/materials/textures across duplicate instances, on-demand Draco/Meshopt/KTX2 decoder inspection, and automatic `ProceduralFurnitureMesh` fallback on HTTP/parse errors.
- Split GLTF loaders and compression decoders out of `vendor-three` in `vite.config.ts` (`0` chunk warnings, `0 KB` initial decoder bloat).
- Built `scripts/validate-assets.mjs` (`npm run validate:assets`) enforcing `.glb` binary structure, file size (`<= 500 KB`), triangle count (`<= 15,000`), texture dimensions (`<= 1024px`), material/primitive limits, bounding boxes, duplicate IDs, licenses, thumbnails, and simulated-price honesty.

### Milestone 3.3 — Production Catalog & PBR Material Library
- Authored **8 first-party CC0-1.0 binary `.glb` models** (`scripts/generate-studio-glbs.mjs`, `182.6 KB` total) and **19 new procedural archetypes** (`ProceduralFurnitureMesh.tsx`), expanding `src/features/catalog/catalogData.json` to **47 1:1 metric items** paired with **47 static SVG thumbnails** (`scripts/generate-thumbnails.mjs`).
- Upgraded `CatalogPanel.tsx` with Search, Category & `Favorites` tabs (persisted in IndexedDB), collapsible `3D Format` / `Price Data` / `Fits Current Room` / `Max Width` filters, and a `Product Details` modal.
- Expanded `proceduralTextures.ts`, `RoomBuilderPanel.tsx`, `RoomMesh.tsx`, and `StudioViewport.tsx` with Wall (`Paint`, `Plaster`, `Concrete`, `Wood Panel`, `Wallpaper`) & Floor (`Light Oak`, `Dark Wood`, `Ceramic Tile`, `Concrete`, `Vinyl`, `Carpet`) PBR materials, Roughness & Repeat sliders, and 3 Interior Lighting Presets (`Daylight`, `Warm Indoor`, `Cool Indoor`).

### Milestone 3.4 — Budget Management & Shopping List
- Built pure `src/engine/budget/budgetEngine.ts` and `src/features/budget/BudgetPanel.tsx` (integrated into both Desktop Right Sidebar and Mobile Bottom Sheet, plus per-item controls in `InspectorPanel.tsx`).
- Default currency `VNĐ` (`VND`, `USD`, `EUR` supported without unsafe cross-currency addition), target budget progress & over/remaining calculation, category breakdown, explicit `Known Partial Purchase Total` warning when unpriced items exist, `To Buy` vs `Owned` separation, compatible Shopping List quantity grouping, and UTF-8 BOM CSV export.

### Milestone 3.5 — Export, Backup & UX/Accessibility Polish
- Built `ExportDialog.tsx` supporting clean `Current View` / `3D Room` / `2D Plan` PNG capture (hiding gizmos, grid & measurements, clamping DPR safely to GPU `maxTextureSize`, and restoring exact camera/renderer state after capture — fixing a Perspective/Orthographic camera-swap effect race caught during E2E testing), `.spacecraft.json` backup with `assetCredits`, and `.csv` Shopping List download.
- Added `QuickGuideModal.tsx`, WebGL availability fallback in `StudioViewport.tsx`, non-color-only collision icons/labels (`Blocked:` / `Caution:` + dashed outline + ARIA live status), `:focus-visible` indicators, `prefers-reduced-motion` rules, and mobile landscape/safe-area refinements.

### Milestone 3.6 — Release Candidate, Testing, Deployment & Docs
- Added static deployment configs (`vercel.json`, `public/_headers`, `public/_redirects`) and GitHub Actions CI (`.github/workflows/ci.yml`).
- Expanded automated tests to **57 Vitest unit tests** (`14` files) and **9 Playwright WebGL E2E tests** (`e2e/editor.spec.ts` + `e2e/phase3.spec.ts` covering all 18 Phase 3 user flows) + executed a 5-cycle WebGL Memory Stress Test.
- Updated `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/PROGRESS.md`, `docs/PERFORMANCE.md`, `docs/DECISIONS.md`, `docs/TESTING.md`, and created `docs/ASSET_PIPELINE.md`, `docs/ASSET_LICENSES.md`, `docs/DEPLOYMENT.md`, and `docs/RELEASE_CHECKLIST.md`.

---

## Incomplete / Deferred Items

- **Physical Mobile & iPad Hardware Testing (`PENDING`):** Portrait (`390×844`) and Landscape (`844×390`) mobile flows are verified in Playwright, but physical touch gestures, Safari virtual keyboard ergonomics, and sustained mobile GPU thermal behavior on real iPhone, iPad, and low-end Android devices remain unverified.
- **External User GLB Upload, AI Backend, Interior Assistant & Room Scanning/AR:** Intentionally deferred to **Phases 4–7** per `docs/ROADMAP.md`.

---

## Files Added or Modified in Phase 3

### Added
- `public/models/*.glb` (8 CC0 binary glTF 2.0 models) & `public/thumbnails/*.svg` (47 SVG thumbnails)
- `public/_headers`, `public/_redirects`, `vercel.json`, `.github/workflows/ci.yml`
- `scripts/generate-studio-glbs.mjs`, `scripts/generate-thumbnails.mjs`, `scripts/validate-assets.mjs`, `scripts/validate-assets.d.mts`
- `src/engine/budget/budgetEngine.ts`, `src/engine/geometry/glbNormalization.ts`
- `src/features/budget/BudgetPanel.tsx`
- `src/features/catalog/catalogData.json`
- `src/features/furniture/glbLoaderCache.ts`, `src/features/furniture/GlbFurnitureMesh.tsx`
- `src/features/project/projectRepository.ts`, `src/features/project/autoSaveController.ts`, `src/features/project/projectSession.ts`, `src/features/project/ProjectDashboard.tsx`, `src/features/project/roomTemplates.ts`, `src/features/project/thumbnailPreview.ts`, `src/features/project/ExportDialog.tsx`
- `src/features/room/roomMeshBuilder.ts`
- `src/components/feedback/QuickGuideModal.tsx`
- `src/tests/projectRepository.test.ts`, `src/tests/budgetEngine.test.ts`, `src/tests/glbNormalization.test.ts`, `src/tests/catalogValidation.test.ts`
- `e2e/phase3.spec.ts`
- `docs/ASSET_PIPELINE.md`, `docs/ASSET_LICENSES.md`, `docs/DEPLOYMENT.md`, `docs/RELEASE_CHECKLIST.md`

### Modified
- `src/types/scene.ts`, `src/schemas/sceneSchema.ts`, `src/engine/history/historyStack.ts`, `src/engine/optimization/resourceTracker.ts`
- `src/stores/useSceneStore.ts`, `src/stores/useEditorStore.ts`
- `src/features/catalog/sampleCatalog.ts`, `src/features/catalog/CatalogPanel.tsx`
- `src/features/furniture/ProceduralFurnitureMesh.tsx`, `src/features/furniture/FurnitureLayer.tsx`, `src/features/furniture/InspectorPanel.tsx`
- `src/features/materials/proceduralTextures.ts`, `src/features/measurement/MeasurementLayer.tsx`
- `src/features/project/projectIO.ts`
- `src/features/room/RoomMesh.tsx`, `src/features/room/RoomBuilderPanel.tsx`
- `src/features/viewport/StudioViewport.tsx`, `src/features/viewport/ViewportControls.tsx`, `src/features/viewport/PerfProbe.tsx`, `src/features/viewport/PerformanceMonitor.tsx`
- `src/components/layout/TopBar.tsx`, `src/components/layout/MobileDock.tsx`, `src/app/App.tsx`, `src/index.css`
- `package.json`, `vite.config.ts`, `playwright.config.ts`, `src/tests/qualityPresets.test.ts`
- `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/PROGRESS.md`, `docs/PERFORMANCE.md`, `docs/DECISIONS.md`, `docs/TESTING.md`

---

## Known Issues & Remaining Limitations

- **Single Rectangular Room Scope:** Multi-room / L-shaped walls and multi-floor structures are out of MVP scope.
- **Simulated Catalog Pricing:** All 47 built-in models are first-party CC0 studio/procedural models with `price: null` by design (zero fabricated store prices); users input local retail quotes in the Budget/Shopping List panel.
- **Browser Local Storage Volatility:** IndexedDB data can be cleared if the user erases browser site data or uses strict incognito mode; mitigated via explicit UI notices and 1-click `.spacecraft.json` backups.
- **No Git Repository Initialized:** `d:\Downloads\3D` still has no `.git` folder initialized (left untouched per safety guidelines).

---

## Latest Verification Results (2026-12-07)

- `npm run validate:assets`: **PASS** (`47` items: `8` GLB `182.6 KB`, `39` Procedural, `47` SVG thumbnails, `0` errors)
- `npm run typecheck`: **PASS** (`0` errors)
- `npm run lint`: **PASS** (`0` errors, `0` warnings)
- `npm run test`: **PASS** (`57/57` unit tests across `14` files)
- `npm run build`: **PASS** (`0` chunk warnings, `433.89 KB` gzip initial editor load)
- `npm run test:e2e`: **PASS** (`9/9` Playwright WebGL E2E tests in `23.2s`)

---

## Next Steps

1. Run physical hardware QA on real iPhone (iOS Safari), iPad, and mid/low-tier Android devices to close the `Mobile Device Validation` gate before general public launch.
2. Collect early user feedback on trial static deployment (Cloudflare Pages / Vercel).
3. Begin **Phase 4 — External Assets** (sandboxed local user `.glb` upload, interactive real-world dimension calibration wizard, and IndexedDB personal asset blob store) once MVP trial metrics are validated.
