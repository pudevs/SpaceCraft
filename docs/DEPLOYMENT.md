# Deployment Guide — SpaceCraft 3D

SpaceCraft 3D is a **100% static, local-first Single Page Application (SPA)** with zero backend server, database, or paid API requirements. It deploys directly to **Cloudflare Pages** or **Vercel**.

---

## 1. Local Development & Production Preview

### Prerequisites
- **Node.js:** `>= 22.x` recommended (`npm >= 10.x`)
- **Modern Browser with WebGL2:** Chrome, Edge, Safari, or Firefox

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Start local Vite dev server (http://localhost:5173)
npm run dev

# 3. Validate 3D assets, types, lint, and unit tests
npm run validate:assets
npm run typecheck
npm run lint
npm run test

# 4. Build optimized production static bundle into dist/
npm run build

# 5. Preview production build locally (http://localhost:4173)
npm run preview
```

---

## 2. Deploying to Cloudflare Pages

Cloudflare Pages automatically reads `public/_headers` and `public/_redirects` (copied into `dist/` during `npm run build`).

1. Push your repository to GitHub / GitLab, or deploy directly with Wrangler CLI:
   ```bash
   npm run validate:assets && npm run build
   npx wrangler pages deploy dist --project-name spacecraft-3d
   ```
2. If connecting via the Cloudflare Pages Dashboard:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run validate:assets && npm run build`
   - **Build output directory:** `dist`
   - **Node.js version (`NODE_VERSION`):** `22`

---

## 3. Deploying to Vercel

`vercel.json` is pre-configured at the repository root with SPA rewrites, immutable asset caching, and binary MIME headers.

1. Connect the repository in the Vercel Dashboard (zero manual settings needed — `vercel.json` configures `buildCommand` and `outputDirectory: "dist"` automatically), or run:
   ```bash
   npx vercel --prod
   ```

---

## 4. MIME Types, Caching & Decoder Paths

Both `vercel.json` and `public/_headers` configure:
- `/assets/*` -> `Cache-Control: public, max-age=31536000, immutable` (content-hashed JS/CSS chunks)
- `/models/*.glb` -> `Content-Type: model/gltf-binary`
- `/*.ktx2` -> `Content-Type: image/ktx2`
- `/*.wasm` -> `Content-Type: application/wasm`
- `/thumbnails/*.svg` -> `Content-Type: image/svg+xml`
- SPA Fallback -> Non-asset routes rewrite to `/index.html` (`200`).
- Optional Draco / Basis Universal WASM decoders: if you add Draco- or KTX2-compressed `.glb` models in the future, place the static decoder files in `public/decoders/draco/` and `public/decoders/basis/` (`glbLoaderCache.ts` points to those exact paths automatically).

---

## 5. Continuous Integration (GitHub Actions)

`.github/workflows/ci.yml` runs automatically on pushes and pull requests to `main`:
1. `npm run typecheck`
2. `npm run lint`
3. `npm run test`
4. `npm run validate:assets`
5. `npm run build`
6. `npm run test:e2e` (Playwright Chromium WebGL)

---

## 6. Troubleshooting

- **Blank / Fallback "WebGL Graphics Unavailable" Card:** Ensure browser Hardware Acceleration is enabled (`chrome://settings/system`) and WebGL2 is not blocked by enterprise policy.
- **"Save Failed · Backup" Badge in TopBar:** Browser storage quota is full or IndexedDB is restricted (e.g., strict Private Browsing / Safari ITP). Click the badge or open **Export -> Project JSON** to download a complete `.spacecraft.json` backup immediately; your active room remains safe in session memory.
- **GLB Shows "Fallback 3D" Tag:** Verify the `.glb` file exists under `public/models/`, is served with `Content-Type: model/gltf-binary` (not rewritten to `index.html`), and passes `npm run validate:assets`.
