# Roadmap — 3D Living Space Studio

## Phase 1 — Foundation (Completed)
**Goal:** Stable, responsive, measurable 2D/3D foundation with parametric Room Builder, sample procedural furniture, smooth camera controls, and full documentation.
- [x] Project scaffolding (Vite 8, React 19, TypeScript strict, Tailwind v4, R3F v9, Drei v10, Zustand v5, Zod v4, Vitest, ESLint, Prettier)
- [x] Versioned Scene Graph JSON + Zod validation + migration entry point
- [x] Pure geometry engine (`roomGeometry.ts`, `furnitureBounds.ts`) & unit conversion (`units.ts`)
- [x] Parametric Rectangular Room Builder (dimensions, doors, windows, wall/floor materials, dynamic cutaway)
- [x] Unified 2D/3D Viewport (Perspective, Orthographic, Top View, Reset, PNG Screenshot, WebGL Context Loss recovery)
- [x] Desktop + Tablet + dedicated Mobile UX + Performance Monitor HUD + Unit tests

## Phase 2 — Editor Engine (Completed)
**Goal:** Precision spatial editing, collision detection, surface placement, snapping, measurements, and full Undo/Redo history.
- [x] Unified 2D/3D Selection System (wireframe bounding box, lock/unlock, hide/show, click-vs-orbit disambiguation)
- [x] Transform System (`Select`, `Move`, `Rotate`, `Scale` with commercial `allowResize` protection, exact numeric inputs, `Escape` & `pointercancel` rollback)
- [x] Bounded 50-step Domain Undo/Redo stack
- [x] Snapping Engine (`1/5/10/25/50 cm` grid, wall snap + gap, `15°/45°/90°/Free` rotation snap, neighbor alignment with hysteresis)
- [x] Collision & Placement Validation Engine (AABB + 2D OBB SAT + vertical overlap + door swing sector + surface stacking `Floor`/`Wall`/`Tabletop`/`Shelf`)
- [x] Interactive 2-point distance tape, wall/neighbor clearances, and 2D direct door/window dragging

## Phase 3 — MVP Completion (Completed — Release Candidate; Physical Mobile QA Pending)
**Goal:** Complete local-first commercial-grade MVP ready for trial user deployment.
- [x] Batched static `RoomMesh` optimization (`63 -> 21` draw calls in Default Room; `118 -> 48` in 36-item stress scene) + P50/P95 runtime telemetry
- [x] IndexedDB multi-project repository (`create`, `open`, `rename`, `duplicate`, `delete` with confirmation, serialized Auto-Save, multi-tab sync, quota error recovery, idempotent Phase 1/2 draft migration)
- [x] Apple-inspired Project Dashboard + 7 Rectangular Room Templates (`Blank`, `Living Room`, `Bedroom`, `Gaming Room`, `Home Office`, `Studio Apartment`, `Japanese Minimalist`)
- [x] Expanded 47-Item Furniture Catalog (`8` CC0 binary `.glb` models + `39` detailed procedural models + `47` static SVG thumbnails + Search/Category/Favorites/Model/Price/Fit filters + Product Details)
- [x] GLB Pipeline (`glbNormalization.ts`, `glbLoaderCache.ts` reference-counted LRU cache, on-demand decoder splitting, automatic procedural fallback) + `scripts/validate-assets.mjs`
- [x] PBR Wall & Floor Material Library (Roughness & Repeat controls) + 3 Interior Lighting Presets
- [x] VNĐ Budget Management & Live Shopping List (`targetAmount`, category subtotals, explicit unknown-price warnings, planned vs owned separation, grouped items, UTF-8 CSV export)
- [x] Clean 3D/2D PNG Export (gizmo/measurement hiding, GPU resolution clamping, renderer restoration), JSON Backup with `assetCredits`, Quick Guide, Accessibility & Reduced Motion polish
- [x] Static Deployment Configurations (`vercel.json`, `public/_headers`, `public/_redirects`, `.github/workflows/ci.yml`) + `57` Vitest unit tests + `9` Playwright WebGL E2E tests
- [ ] Physical iPhone (iOS Safari), Physical iPad, and Low-End Android Device Verification *(Pending real hardware)*

## Phase 4 — External Assets
- [ ] User GLB import from local device with sandboxed validation
- [ ] Automated file size, triangle count, texture resolution, and bounding box checks in browser
- [ ] Interactive real-world dimension calibration & forward-axis alignment wizard
- [ ] Local personal catalog blob storage in IndexedDB

## Phase 5 — AI & Backend (Deferred until MVP Proven)
- [ ] Node.js + Fastify API, Supabase, Cloudflare R2, Background Job Queue
- [ ] Image-to-3D & Product Link Import with mandatory real-world dimension confirmation
- [ ] Rate limiting and API cost controls

## Phase 6 — AI Interior Assistant
- [ ] Scene Graph analysis -> structured JSON action proposals
- [ ] Deterministic geometry engine re-validates every proposed action before preview/user confirmation
- [ ] Grounded catalog-only recommendations (zero invented prices/products)

## Phase 7 — Room Scanning & AR
- [ ] Research and integrate Apple RoomPlan / LiDAR / Photogrammetry / AR Preview once core MVP has validated adoption
