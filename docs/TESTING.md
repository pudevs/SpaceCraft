# Testing Strategy & Verification Report

## 1. Test Layers

### Layer A — Asset & Catalog Budget Validation (`npm run validate:assets`)
`scripts/validate-assets.mjs` runs in Node (`< 50 ms`) and validates:
- Binary glTF 2.0 header (`0x46546C67`), version 2, chunk alignment, download size (`<= 500 KB`), triangle count (`<= 15,000`), embedded PNG/JPEG/WebP texture resolution (`<= 1024px`), material count (`<= 8`), primitive count (`<= 12`), and non-degenerate 3D bounding boxes across all `.glb` files in `public/models/`.
- Catalog integrity across all `47` entries in `src/features/catalog/catalogData.json`: duplicate ID detection, metric dimension bounds, approved open licenses (`CC0-1.0`), commercial honesty (`isSimulated: true` items forbidden from fabricating prices/URLs), static SVG thumbnail existence in `public/thumbnails/`, and broken `.glb` link checks.

### Layer B — Pure Unit & Repository Integration Tests (`npm run test` — Vitest, 14 Files, 57 Tests)
All pure math, schema migration, repository, auto-save, budget, normalization, Undo/Redo, snapping, collision, surface placement, and measurement modules run directly in Node in ~`1.3s`:
- `src/tests/units.test.ts` (4 tests): Meter <-> centimeter conversions, formatting, area computation, clamping, angle normalization.
- `src/tests/roomGeometry.test.ts` (7 tests): Wall span calculations, world-point-to-opening-offset conversion, solid/door/window watertight wall segmentation, out-of-bounds opening clamping, camera cutaway.
- `src/tests/furnitureBounds.test.ts` (4 tests): Scaled dimensions, rotated 2D AABB extents, room boundary clamping, inside-room validation.
- `src/tests/sceneSchema.test.ts` (4 tests): Valid v2 JSON round-trip, legacy `v0 -> v2` migration, Phase 1 `v1 -> v2` migration, malformed JSON & unsupported `schemaVersion: 99` rejection.
- `src/tests/qualityPresets.test.ts` (5 tests): Quality tier resolution, hysteresis auto-scaler, GPU budget assessment, `P50`/`P95` frame-time percentiles, GPU buffer estimation, and per-wall static room mesh batching (`roomMeshBuilder.ts`).
- `src/tests/historyStack.test.ts` (3 tests): Multi-step Undo/Redo chain, drag batching & cancellation rollback, 50-entry cap, redo clearing, fixed commercial dimension guard.
- `src/tests/snappingEngine.test.ts` (4 tests): Grid snapping, rotation snapping, rotated footprint wall snapping with gap, neighbor edge/center alignment, anti-jitter hysteresis.
- `src/tests/collisionEngine.test.ts` (7 tests): Rotated OBB SAT overlap, flush edge-touching tolerance, rug beneath bed, monitor on desk vs colliding siblings, inward door clearance sector, ceiling/wall bounds, window sill warning.
- `src/tests/surfacePlacement.test.ts` (3 tests): Wall mounting & normal alignment, tabletop attachment & overhang clamping, parent move/rotate child propagation, parent deletion modes.
- `src/tests/measurementEngine.test.ts` (3 tests): Camera-invariant 2-point distance, room area/perimeter/volume, 4-wall clearances, pairwise OBB local gap estimation.
- `src/tests/projectRepository.test.ts` (4 tests): Multi-project CRUD (`create`, `list`, `rename`, `duplicate`, `delete`), idempotent Phase 1/2 `localStorage` draft migration without premature deletion, corrupted record isolation & `QuotaExceededError` classification, and strict `AutoSaveController` async write ordering.
- `src/tests/budgetEngine.test.ts` (2 tests): Planned vs Owned separation, explicit unknown-price (`isCompleteCost: false`) & cross-currency mismatch protection, over/remaining target budget math, Shopping List compatible item grouping, and UTF-8 BOM CSV export.
- `src/tests/glbNormalization.test.ts` (3 tests): Authoring unit inference (`m`, `cm`, `mm`), exact `Y = 0` floor contact & `X/Z` centering, uniform commercial proportion protection vs non-uniform resizable fitting, and zero-volume degenerate bounds guard.
- `src/tests/catalogValidation.test.ts` (4 tests): Full production `runAssetValidation()` zero-error check, unique IDs & honest simulation flags across all 47 catalog models, malformed `.glb` rejection & glTF compression header detection, and validation of all 7 starter `ROOM_TEMPLATES`.

### Layer C — End-to-End WebGL Browser Tests (`npm run test:e2e` — Playwright, 2 Files, 9 Tests / 18 Workflows)
Runs in headless Chromium / Microsoft Edge with hardware WebGL against `vite preview`:
- `e2e/editor.spec.ts` (4 tests):
  1. Empty room creation, exact metric dimension entry, furniture placement, numeric transform, `+90°` rotation, automatic `27" Studio Monitor` tabletop attachment (`Y = 0.75 m`), commercial scale guard, `2D <-> 3D` switching, 2-point Measure Tape (`M`), `Ctrl+Z` / `Ctrl+Y`, Save & `page.reload()` persistence.
  2. Corrupted JSON rejection, unsupported `schemaVersion: 99` rejection, and Phase 1 (`v1`) `.spacecraft.json` migration.
  3. 2D interactive window wall-dragging and numeric offset editing.
  4. Mobile `< 768px` Dock, Camera/Edit touch separation, Catalog Bottom Sheet placement, and touch Undo/Redo.
- `e2e/phase3.spec.ts` (5 comprehensive multi-step tests covering all 18 Phase 3 user flows):
  5. **Multi-Project IndexedDB Lifecycle:** Dashboard navigation, custom Blank Room creation, GLB placement, debounced Auto-Save (`Saved`), `page.reload()` IndexedDB restoration, second project creation from `Bedroom` template, switching back and forth between projects, Rename, Duplicate, Delete Cancel guard, and Confirmed Delete.
  6. **GLB Loading & Error Fallback:** Real HTTP binary `.glb` loading (`Scandi Linen 3-Seat Sofa (GLB)`) + simulated HTTP `404` network failure (`walnut-tv-console.glb`) verifying graceful `Fallback 3D` procedural recovery without crashing.
  7. **VNĐ Budget & Shopping List CSV:** Unpriced partial warning (`+3 unpriced`), VNĐ target budget, `×2` identical item grouping, manual quote entry, `Over budget` vs `Owned` exclusion (`Remaining`), and binary verification of downloaded UTF-8 BOM `.csv` contents.
  8. **Clean 2D PNG, JSON Backup & Legacy v0 Recovery:** Clean `2D Plan` PNG export from `3D` mode (verifying `89 50 4E 47` PNG header & automatic `3D` renderer state restoration), `.spacecraft.json` export with `CC0-1.0` `assetCredits`, Dashboard malformed JSON rejection, legacy `v0` JSON migration, project deletion, and full backup restoration.
  9. **Mobile Portrait/Landscape & Quota Failure Recovery:** Mobile `390×844` & landscape `844×390` Budget Bottom Sheet + simulated `QuotaExceededError` on `IDBObjectStore.prototype.put` verifying `Save Failed · Backup` pill and immediate `.spacecraft.json` emergency recovery download.

## 2. Verification Summary

| Check | Command | Result |
| --- | --- | --- |
| Asset & GLB Validator | `npm run validate:assets` | **PASS (`47` items, `8` GLBs, `0` errors)** |
| TypeScript Strict Check | `npm run typecheck` | **PASS (`0` errors)** |
| ESLint | `npm run lint` | **PASS (`0` errors, `0` warnings)** |
| Unit Tests | `npm run test` | **PASS (`57/57` tests across `14` files)** |
| Production Build | `npm run build` | **PASS (`0` warnings)** |
| Playwright E2E WebGL | `npm run test:e2e` | **PASS (`9/9` E2E tests)** |
| Physical iOS / iPad / Android QA | Real hardware | **PENDING DEVICE** (Playwright viewport emulation verified; physical touch & mobile GPU thermal/FPS testing pending hardware) |
