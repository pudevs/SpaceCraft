# Asset Licenses & Provenance — SpaceCraft 3D

All 3D models, procedural generators, textures, and product thumbnails shipped in the SpaceCraft 3D MVP are **100% first-party original works** released under **CC0-1.0 (Creative Commons Zero v1.0 Universal — Public Domain Dedication)**.

Zero unverified third-party 3D models, scraped product photos, or fabricated retail brand prices/URLs are included in this repository.

---

## 1. Binary glTF 2.0 (`.glb`) Assets (`public/models/`)

Generated deterministically via `scripts/generate-studio-glbs.mjs`:

| Catalog ID | File | Dimensions (`W × D × H`) | Size | License | Attribution |
| --- | --- | --- | --- | --- | --- |
| `glb-scandi-sofa-3seat` | `public/models/scandi-sofa-3seat.glb` | `2.18 × 0.94 × 0.80 m` | `21.0 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-oak-standing-desk` | `public/models/oak-standing-desk.glb` | `1.50 × 0.75 × 0.75 m` | `15.0 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-ergonomic-office-chair` | `public/models/ergonomic-office-chair.glb` | `0.64 × 0.64 × 1.12 m` | `21.3 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-pro-gaming-chair` | `public/models/pro-gaming-chair.glb` | `0.68 × 0.68 × 1.28 m` | `23.8 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-nordic-queen-bed` | `public/models/nordic-queen-bed.glb` | `1.68 × 2.14 × 0.96 m` | `13.7 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-walnut-tv-console` | `public/models/walnut-tv-console.glb` | `1.80 × 0.44 × 0.52 m` | `16.9 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-walnut-nightstand` | `public/models/walnut-nightstand.glb` | `0.50 × 0.42 × 0.55 m` | `15.1 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |
| `glb-ceramic-monstera-plant` | `public/models/ceramic-monstera-plant.glb` | `0.52 × 0.52 × 1.15 m` | `55.8 KB` | `CC0-1.0` | SpaceCraft 3D First-Party Studio Asset |

---

## 2. Procedural 3D Catalog Items (`39` Items)

- Defined in `src/features/catalog/catalogData.json` (`modelType: "procedural"`) and constructed at runtime by `src/features/furniture/ProceduralFurnitureMesh.tsx`.
- License: `CC0-1.0` (`SpaceCraft 3D Built-in Procedural Geometry`).
- Commercial Honesty Policy: All simulated items explicitly set `"isSimulated": true`, `"price": null`, and `"purchaseUrl": null` (enforced in CI by `scripts/validate-assets.mjs`).

---

## 3. Procedural PBR Wall & Floor Materials & Static SVG Thumbnails

- Wall (`paint`, `matte-plaster`, `concrete`, `wood-panel`, `wallpaper`, `warm-lime`, `wood-slat`, `wainscot`) and Floor (`light-oak`, `dark-wood`, `ceramic-tile`, `polished-concrete`, `vinyl`, `neutral-carpet`, `oak-parquet`, `warm-terrazzo`) textures are synthesized procedurally on HTML5 Canvas in `src/features/materials/proceduralTextures.ts` (`CC0-1.0`).
- All 47 static SVG product thumbnails in `public/thumbnails/*.svg` are generated via `scripts/generate-thumbnails.mjs` (`CC0-1.0`).

---

## 4. Adding External Licensed Assets in Future Releases

Before adding any external `.glb` or commercial catalog SKU:
1. Verify an approved license (`CC0-1.0`, `CC-BY-4.0`, `MIT`, or `Apache-2.0`, or written commercial vendor permission).
2. Populate `source`, `license`, and `attribution` in `src/features/catalog/catalogData.json`.
3. If setting a non-null `price`, set `"isSimulated": false` and provide verified `priceSource` and `priceUpdatedAt` (`YYYY-MM-DD`).
4. Run `npm run validate:assets` and confirm `0` errors.
