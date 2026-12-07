# AGENTS.md — AI Coding Agent Onboarding Guide

Read this file first before modifying any code in **SpaceCraft 3D (3D Living Space Studio)**.

## 1. Guiding Principles (Strict Priority Order)

1. **Correctness** — Real geometry math, accurate unit conversion, zero fabricated metrics/prices/links.
2. **Stability** — Error boundaries, WebGL context loss & unavailable fallback, Zod validation & schema migration on external/storage input.
3. **Performance** — Meet GPU/JS budgets (`frameloop="demand"`, merged static room & procedural meshes, reference-counted GLB GPU cache, opt-in real-time shadows, no per-frame React `setState`, proper GPU disposal).
4. **Usability** — Desktop, Tablet, and dedicated Mobile UX (explicit Camera vs Edit touch separation, safe-area & landscape keyboard-safe Bottom Sheet).
5. **Maintainability** — Maintained by a solo developer; avoid overengineering and redundant libraries.
6. **Visual Polish** — Minimalist Apple / Figma / Planner 5D / Roomify aesthetic; Light & Dark mode.
7. **Extensibility** — Clean Scene Graph JSON (`schemaVersion: 2` with `v0 -> v1 -> v2` forward migration) ready for Phase 4–7.

## 2. Hard Invariants (Never Break These)

- **Single Source of Truth:** 2D view, 3D view, Budget Panel, and Shopping List MUST render from the exact same `useSceneStore` Scene Graph. Never build a separate 2D or shopping state model.
- **Internal Units = Meters:** All persisted coordinates, room dimensions, opening offsets, and furniture sizes are stored strictly in **meters**. Only convert to `cm` at UI presentation/input boundaries via `src/utils/units.ts`.
- **Coordinate System (Right-Handed Y-Up):**
  - `X`: Room width (`-width/2` West/Left to `+width/2` East/Right).
  - `Y`: Vertical elevation (`0` = floor surface, `+height` = ceiling).
  - `Z`: Room length/depth (`-length/2` North/Back to `+length/2` South/Front).
- **Pure Geometry, Spatial & Budget Engine:** Code under `src/engine/` MUST NOT import React, Zustand, DOM APIs, or Three.js `Object3D`. Keep it pure TypeScript so Vitest runs fast in Node.
- **No Three.js Objects in Stores:** Never put `THREE.Object3D`, `THREE.Mesh`, `THREE.Geometry`, or `THREE.Material` inside `useSceneStore`, `useEditorStore`, IndexedDB records, Undo/Redo snapshots, or JSON exports. Parent-child support relationships use string `parentId` only.
- **No Per-Frame Store Updates:** During 3D drag, rotate, scale, or camera orbit, mutate the Three.js mesh ref directly and commit to `useSceneStore` only on pointer up / drag end.
- **Commercial Dimension Integrity:** Items with `allowResize: false` MUST NOT be arbitrarily scaled via gizmos, shortcuts, Inspector inputs, or non-uniform GLB axis stretching.
- **Strict TypeScript:** Never use `any`, `@ts-ignore`, or disable strict type checks.
- **No Fake Features:** Never render dead buttons, fake share links, or invented commercial product prices/URLs. Simulated assets MUST set `isSimulated: true`, `price: null`, and `purchaseUrl: null`.

## 3. Repository Layout

```text
public/
├── models/           # 8 first-party CC0 binary glTF 2.0 (.glb) furniture models
├── thumbnails/       # 47 static SVG product thumbnails
├── _headers          # Cloudflare Pages / Netlify MIME & immutable cache headers
└── _redirects        # SPA fallback routing
scripts/
├── generate-studio-glbs.mjs   # Deterministic CC0 binary .glb builder
├── generate-thumbnails.mjs    # Static SVG catalog thumbnail generator
└── validate-assets.mjs        # Production CI asset & catalog budget validator
src/
├── app/              # Root shell (App.tsx, ErrorBoundary.tsx, global keyboard shortcuts)
├── components/       # Shared UI (NumericInput), layout chrome (TopBar, StatusBar, MobileDock), QuickGuideModal, Toasts
├── engine/           # Pure domain math (Zero React/Three.js dependency!)
│   ├── budget/       # VNĐ/multi-currency budget calculation, unknown/owned rules, Shopping List grouping & CSV
│   ├── collision/    # AABB + 2D OBB SAT + vertical overlap + door/window/surface validation
│   ├── geometry/     # Room wall segmentation, door clearance zones, cutaway, OBB2D, bounds, GLB normalization
│   ├── history/      # Bounded 50-step domain Undo/Redo snapshot stack
│   ├── measurement/  # 2-point distance, wall clearances, local neighbor gap estimation, room metrics
│   ├── optimization/ # Quality presets, hysteresis auto-scaler, P50/P95 frame stats & GPU budget evaluation
│   ├── snapping/     # Grid, wall (+offset), rotation, and neighbor-object snapping with hysteresis
│   └── surface/      # Floor, Wall, Tabletop, and Shelf placement resolver
├── features/         # Feature modules
│   ├── budget/       # BudgetPanel & synchronized Shopping List UI
│   ├── catalog/      # 47-item catalog (catalogData.json, sampleCatalog.ts, CatalogPanel + Product Details)
│   ├── furniture/    # GlbFurnitureMesh, glbLoaderCache (ref-counted LRU), ProceduralFurnitureMesh, FurnitureLayer, Inspector
│   ├── materials/    # LRU-cached procedural PBR floor & wall canvas textures
│   ├── measurement/  # Interactive 2D/3D MeasurementLayer tape & clearance overlays
│   ├── project/      # IndexedDB ProjectRepository, AutoSaveController, ProjectDashboard, RoomTemplates, ExportDialog, projectIO
│   ├── room/         # RoomBuilderPanel, batched roomMeshBuilder, 3D/2D parametric RoomMesh
│   └── viewport/     # StudioViewport (R3F Canvas + Clean PNG export), CameraRig, ViewportControls, PerformanceMonitor
├── schemas/          # Zod Scene Graph v2 schemas & v0 -> v1 -> v2 migration pipeline
├── stores/           # Zustand stores (useSceneStore = persisted domain + history, useEditorStore = UI/tools/save status)
├── tests/            # Vitest pure unit test suites (14 files, 57 tests)
├── types/            # Shared TypeScript interfaces & unions
└── utils/            # Pure helpers (units, colors, class names)
e2e/
├── editor.spec.ts    # Phase 2 core editor, migration, 2D opening drag & mobile UX E2E tests
└── phase3.spec.ts    # Phase 3 IndexedDB multi-project, GLB/404, Budget/CSV, 2D PNG/JSON backup & quota recovery E2E tests
```

## 4. Before Finishing Any Task

Always run and confirm zero errors:

```bash
npm run validate:assets
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

Update `docs/PROGRESS.md` (and `docs/DECISIONS.md` / `docs/PERFORMANCE.md` / `docs/TESTING.md` if applicable) before handing off.
