# SpaceCraft 3D — 3D Living Space Studio

A local-first web studio for recreating, measuring, budgeting, and designing real personal living spaces in interactive **2D and 3D**.

> **Core Product Value:** Help users know whether a piece of furniture **fits**, **belongs**, **looks right**, and **fits their budget** inside their real room before buying it.

## Tech Stack

- **Frontend:** Vite 8, React 19, TypeScript (strict), Tailwind CSS v4
- **3D Engine:** Three.js, React Three Fiber v9, `@react-three/drei` v10, Binary glTF 2.0 (`.glb`) + Procedural Geometry
- **State, Storage & Validation:** Zustand v5, Native IndexedDB Multi-Project Repository, Zod v4 (`v0 -> v1 -> v2` schema migrations)
- **Icons:** Lucide React
- **Quality, Asset Pipeline & Testing:** Vitest (unit), Playwright (E2E WebGL), Custom GLB/Catalog Validator (`scripts/validate-assets.mjs`), ESLint 10, Prettier 3

## Quick Start

```bash
npm install
npm run dev
```

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run build` | TypeScript strict type-check (`tsc -b --noEmit`) + production build (`dist/`) |
| `npm run preview` | Preview production static bundle locally |
| `npm run validate:assets` | Validate binary `.glb` budgets, thumbnails, licenses, and catalog metadata |
| `npm run typecheck` | Run TypeScript strict compiler checks |
| `npm run lint` | Run ESLint across `src/` and `e2e/` |
| `npm run format:check` | Verify Prettier formatting |
| `npm run test` | Run Vitest unit test suite (`57` tests across `14` files) |
| `npm run test:e2e` | Run Playwright E2E WebGL test suite (`9` end-to-end flows) |

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `V` | Select tool |
| `G` | Move tool |
| `R` | Rotate tool |
| `S` | Scale tool (enabled only for resizable items) |
| `M` | 2-Point Distance Measure tape |
| `F` | Focus camera on selected object |
| `Delete` / `Backspace` | Delete selected unlocked object |
| `Ctrl/Cmd + D` | Duplicate selected object |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Redo |
| `Ctrl/Cmd + S` | Flush & save project to IndexedDB |
| `Escape` | Cancel active drag/measurement, close dialog, or deselect |

## Completed Milestones

- **Phase 1 — Foundation:** Parametric rectangular Room Builder, unified 2D/3D viewport, procedural furniture catalog, adaptive quality presets, real-time GPU Performance HUD, responsive Desktop/Tablet/Mobile shell, JSON import/export.
- **Phase 2 — Editor Engine:** Unified 2D/3D selection, zero-churn transforms (`Select`, `Move`, `Rotate`, `Scale`), 50-step Undo/Redo, hysteresis Snapping Engine, 2D OBB SAT Collision & Door Clearance validation, Surface Placement (`Floor`, `Wall`, `Tabletop`, `Shelf`), 2-point Distance Tape & clearances, 2D interactive door/window dragging.
- **Phase 3 — MVP Completion (Release Candidate):**
  - [x] Apple-inspired **Project Dashboard** + **7 Room Templates** (`Blank`, `Living Room`, `Bedroom`, `Gaming Room`, `Home Office`, `Studio Apartment`, `Japanese Minimalist`)
  - [x] **IndexedDB Multi-Project Persistence** (`projects`, `thumbnails`, `preferences`, `catalogMeta`) with idempotent Phase 1/2 `localStorage` migration, serialized Auto-Save, multi-tab conflict alerts, and quota fallback
  - [x] **47-Item Production Furniture Catalog** (`8` CC0 binary `.glb` models + `39` detailed procedural models + `47` static SVG thumbnails) with Search, Category, Favorites, Model Type, Price & Room-Fit filters + Product Details modal
  - [x] **GLB Asset Pipeline & Validator** (`scripts/validate-assets.mjs`, Y-up metric normalization, lazy decoder loading, reference-counted GPU cache, automatic procedural error fallback)
  - [x] **PBR Wall & Floor Material Library** (Roughness & Repeat controls) + **Interior Lighting Presets** (`Daylight`, `Warm Indoor`, `Cool Indoor`)
  - [x] **VNĐ Budget Management & Live Shopping List** (Target budget, category breakdown, explicit unpriced-item handling, owned vs planned toggle, grouped quantities, UTF-8 CSV export)
  - [x] **Export, Backup & Deployment** (`Current`/`3D`/`2D` clean PNG export, `.spacecraft.json` backup with license credits, Cloudflare Pages / Vercel & GitHub Actions CI configs)

## Documentation Map

- [AGENTS.md](./AGENTS.md) — Engineering rules & quick onboarding for AI Coding Agents
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System architecture, data flow, coordinate system, IndexedDB & GLB pipeline
- [docs/FILE_GUIDE.md](./docs/FILE_GUIDE.md) — Vietnamese map of project files, responsibilities, relationships, cautions, and upgrade priorities
- [docs/ROADMAP.md](./docs/ROADMAP.md) — Phase 1 through Phase 7 roadmap and completion criteria
- [docs/PROGRESS.md](./docs/PROGRESS.md) — Detailed implementation log, milestone checklist, test & benchmark results
- [docs/PERFORMANCE.md](./docs/PERFORMANCE.md) — Performance budgets, Phase 2 vs Phase 3 WebGL telemetry, and 5-cycle memory stress report
- [docs/DECISIONS.md](./docs/DECISIONS.md) — Architecture Decision Records (ADR-001 through ADR-014)
- [docs/TESTING.md](./docs/TESTING.md) — Unit & Playwright E2E test strategy and verification report
- [docs/ASSET_PIPELINE.md](./docs/ASSET_PIPELINE.md) — GLB normalization, lazy decoders, GPU reference counting, and `validate-assets.mjs`
- [docs/ASSET_LICENSES.md](./docs/ASSET_LICENSES.md) — Complete CC0-1.0 asset provenance & commercial honesty policy
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Local dev, build, Cloudflare Pages, Vercel, MIME headers, and troubleshooting
- [docs/RELEASE_CHECKLIST.md](./docs/RELEASE_CHECKLIST.md) — MVP Release Candidate verification & remaining physical device QA status
