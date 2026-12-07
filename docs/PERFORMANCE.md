# Performance Engineering & Baselines

## 1. Performance Budgets & Phase 2 vs Phase 3 Comparison

Measured on the exact same machine (`1440×900`, `msedge` WebGL2, `Medium` Quality Preset):

| Metric | Target Budget | Phase 2 Baseline | Phase 3 Measured (Default: Shadows OFF) | Phase 3 Measured (Opt-in Shadows ON) | Status |
| --- | --- | --- | --- | --- | --- |
| **Initial Editor JS (gzip)** | `<= ~600 KB` | `407.26 KB` | **`433.89 KB`** (`+9.34 KB` lazy Dashboard, `+16.56 KB` lazy GLB) | **`433.89 KB`** | **PASS** (`28%` under budget) |
| **CSS Bundle (gzip)** | Minimal | `9.38 KB` | **`10.96 KB`** | **`10.96 KB`** | **PASS** |
| **Default Room (7 items) — Draw Calls** | `< 100` | `63` | **`21`** (`-66.7%`) | **`31`** (`-50.8%`) | **PASS** |
| **Default Room (7 items) — Geometries** | Bounded | `49` | **`21`** (`-57.1%`) | **`21`** (`-57.1%`) | **PASS** |
| **Default Room (7 items) — Triangles** | `<= 150,000` | `3,044` | **`1,908`** | **`3,332`** | **PASS** (`2.2%` of budget) |
| **36-Item Stress — Draw Calls** | `< 100` | `118` (Over budget) | **`48`** (`-59.3%`) | **`88`** (`-25.4%`) | **PASS (`< 100` even w/ shadows!)** |
| **36-Item Stress — Geometries** | Bounded | `52` | **`25`** (`-51.9%`) | **`25`** (`-51.9%`) | **PASS** |
| **36-Item Stress — Triangles** | `<= 150,000` | `11,388` | **`6,032`** | **`11,712`** | **PASS** (`7.8%` of budget) |
| **24-Item GLB + Procedural Mix — Draw Calls** | `< 100` | _N/A_ | **`47`** (`12` GLB + `12` Proc) | ~`84` | **PASS** |
| **24-Item GLB + Procedural Mix — Triangles** | `<= 150,000` | _N/A_ | **`6,684`** | ~`12,900` | **PASS** |
| **GLB Network Load / Parse Time** | Fast lazy load | _N/A_ | **`4.4–38.6 ms` load / `0.5–1.5 ms` parse** | Same | **PASS** |
| **Desktop Median / P95 Active Frame Time** | `<= 16.7 ms` | `5.6 ms` avg | **`5.6 ms` P50 / `5.8 ms` P95** | **`5.6 ms` P50 / `5.8 ms` P95** | **PASS** *(Desktop headless note below)* |
| **Physical iPhone / iPad / Low-End Android** | `>= 30–60 FPS` | _Unverified_ | _Unverified on physical hardware_ | _Unverified_ | **PENDING DEVICE** |

> **Important Measurement Caveat:** `180 FPS` (`5.6 ms`) reflects the continuous active render probe inside headless desktop Chromium/Edge on Windows. It MUST NOT be interpreted as proof of 60 FPS performance on physical mobile GPUs under thermal throttling. Idle scenes use `frameloop="demand"` (`0%` GPU work when stationary).

---

## 2. Phase 3 Optimization Techniques

1. **Per-Wall Static Room Batching (`src/features/room/roomMeshBuilder.ts`):**
   - Collapsed 3–5 wall span segments per wall into **1 world-meter UV `BufferGeometry`**.
   - Merged wall caps, baseboards, window frames, window mullions, door jambs, rotated door leaves, and door handles into **1 vertex-colored `BufferGeometry` per wall**, and merged window panes into **1 glass `BufferGeometry` per wall**.
   - Fixed `ShapeGeometry` disposal on 2D door clearance sectors and added `useEffect` `.dispose()` cleanup on all room geometries.
2. **Opt-In Real-Time Shadows (`realtimeShadows: false` Default):**
   - Real-time directional shadow passes double draw calls per shadow-casting mesh. Disabling real-time shadows by default while keeping balanced 3-light interior presets (`Daylight`, `Warm Indoor`, `Cool Indoor`) cut 36-item Stress Scene draw calls to `48`, while still staying at `88 < 100` when the user opts into Real-Time Shadows.
3. **Code-Splitting & Zero Initial Decoder Bloat (`vite.config.ts` & `glbLoaderCache.ts`):**
   - `StudioViewport`, `ProjectDashboard`, and `GlbFurnitureMesh` load as separate lazy chunks.
   - `DRACOLoader` (`3.00 KB` gzip), `meshopt_decoder` (`7.26 KB` gzip), and `KTX2Loader` (`23.94 KB` gzip) are excluded from `vendor-three` and dynamically imported **only** if a `.glb` header declares those extensions.
4. **Reference-Counted GLB GPU Cache (`glbLoaderCache.ts`):**
   - Multiple instances of the same `.glb` share `BufferGeometry`, `Texture`, and color-variant `MeshStandardMaterial` objects.
   - Bounded LRU eviction (`24` models / `16 MB`) strictly skips any entry with `refCount > 0`.

---

## 3. 5-Cycle Memory Stress Test Results

Executed 5 consecutive cycles of: `Add GLB -> Duplicate -> Delete -> Switch Project via Dashboard -> Full Page Reload` (`1440×900`, `msedge` with `--enable-precise-memory-info`):

| Cycle | Used JS Heap (`performance.memory`) | GPU Geometries | GPU Textures | Draw Calls | Median / P95 Frame |
| --- | --- | --- | --- | --- | --- |
| Cycle 1 | `25.39 MB` | `21` | `3` | `21` | `5.6 / 5.7 ms` |
| Cycle 2 | `34.42 MB` *(pre-GC)* | `23` | `3` | `23` | `5.6 / 5.8 ms` |
| Cycle 3 | `26.75 MB` *(post-GC)* | `23` | `3` | `23` | `5.6 / 5.7 ms` |
| Cycle 4 | `27.73 MB` | `23` | `3` | `25` | `5.6 / 5.7 ms` |
| Cycle 5 | `29.06 MB` | `23` | `3` | `25` | `5.6 / 5.7 ms` |

*Analysis:* V8 heap reclaims transient allocations cleanly (`34.42 MB -> 26.75 MB`) and WebGL resident geometry/texture counts remain bounded within cache limits across project switches and reloads. Note that bounded geometry/heap counters in a 5-cycle automated run confirm cache eviction discipline, though multi-hour mobile Safari WebGL driver stability still requires physical device soak testing.

---

## 4. Production Bundle Output (`vite build`)

```text
dist/index.html                                   1.11 kB │ gzip:   0.54 kB
dist/assets/index-DZPeIwDH.css                   68.39 kB │ gzip:  10.96 kB
dist/assets/rolldown-runtime-BLXQ4ufn.js          0.77 kB │ gzip:   0.44 kB
dist/assets/DRACOLoader-CK9ao3zz.js               7.38 kB │ gzip:   3.00 kB  (on-demand)
dist/assets/meshopt_decoder.module-DXTYc6wn.js   26.48 kB │ gzip:   7.26 kB  (on-demand)
dist/assets/ProjectDashboard-DlHrWtau.js         38.53 kB │ gzip:   9.34 kB  (lazy screen)
dist/assets/GlbFurnitureMesh-e53zMbMg.js         54.04 kB │ gzip:  16.56 kB  (lazy GLB)
dist/assets/KTX2Loader-D3JRI6Am.js               58.33 kB │ gzip:  23.94 kB  (on-demand)
dist/assets/StudioViewport-BKJCXj9t.js           69.99 kB │ gzip:  20.97 kB  (lazy 3D)
dist/assets/vendor-state-BTEtSZLL.js             88.92 kB │ gzip:  25.35 kB
dist/assets/index-D55lkorj.js                   274.91 kB │ gzip:  61.21 kB
dist/assets/vendor-r3f-7ibni4rr.js              442.37 kB │ gzip: 137.35 kB
dist/assets/vendor-three-CoHe4lXM.js            745.79 kB │ gzip: 188.58 kB
✓ built in 1.32s (0 warnings)
```
