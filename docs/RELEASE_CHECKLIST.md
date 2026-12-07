# Release Checklist — SpaceCraft 3D (Phase 3 MVP Release Candidate)

## 1. Automated Quality Gates

- [x] `npm run typecheck` — `0` TypeScript strict errors
- [x] `npm run lint` — `0` ESLint errors, `0` warnings
- [x] `npm run test` — `57/57` Vitest unit tests passing (`14` test suites)
- [x] `npm run validate:assets` — `47` catalog items (`8` binary CC0 `.glb` + `39` procedural + `47` SVG thumbnails), `0` budget/license errors
- [x] `npm run build` — Clean Vite 8 production build, `0` chunk warnings, initial JS well within `<= 600 KB` gzip budget (`~434 KB` gzip initial editor load; decoders & dashboard split into lazy chunks)
- [x] `npm run test:e2e` — `9/9` Playwright WebGL E2E tests passing (`e2e/editor.spec.ts` + `e2e/phase3.spec.ts`)

## 2. Functional MVP Completeness

- [x] Multi-project Dashboard (Create, Continue Recent, Open, Rename, Duplicate, Delete with Confirmation, Search, Sort, Empty State, 7 Room Templates)
- [x] IndexedDB Repository (`projects`, `thumbnails`, `preferences`, `catalogMeta`) + idempotent Phase 1/2 `localStorage` migration + serialized Auto-Save + multi-tab conflict detection + Quota/Private-mode recovery
- [x] 47-item 1:1 Metric Furniture Catalog + Binary GLB Pipeline (normalization, lazy loading, progress indicator, reference-counted LRU GPU cache, automatic procedural error fallback)
- [x] PBR Wall & Floor Material Library (Roughness & Repeat controls) + 3 Interior Lighting Presets (`Daylight`, `Warm Indoor`, `Cool Indoor`)
- [x] VNĐ Budget Management & Live Shopping List (Target budget, category breakdown, explicit unknown-price warning, planned vs owned separation, item grouping, UTF-8 CSV export)
- [x] Export & Backup (`Current`/`3D`/`2D` PNG export with clean-mode gizmo hiding & GPU resolution clamping + renderer restoration, `.spacecraft.json` backup with `assetCredits`)
- [x] Static Deployment Configurations (`vercel.json`, `public/_headers`, `public/_redirects`, `.github/workflows/ci.yml`)

## 3. Hardware & Browser Verification Status

- [x] Desktop Chromium / Microsoft Edge WebGL2 (`1440×900`) — Verified
- [x] Mobile Portrait (`390×844`) & Landscape (`844×390`) Viewport Emulation — Verified via Playwright
- [ ] **Physical iPhone (iOS Safari), Physical iPad, and Low-End Android Device Testing — PENDING HARDWARE**
  - *Release Note:* Per project engineering standards, Release Candidate code is complete for trial deployment, while full GA sign-off requires physical touch & thermal/FPS verification on real iOS Safari and Android devices.
