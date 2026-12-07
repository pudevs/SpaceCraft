# AI Handoff & Checkpoint State — SpaceCraft 3D

> **Checkpoint Protocol:** Updated BEFORE (`IN_PROGRESS`) and AFTER (`DONE`) every atomic Phase 4 task so any resumed session can continue immediately without re-analyzing the codebase.

## 1. Phase & Milestone hiện tại
- **Phase:** Phase 4 — External Assets & Custom Furniture
- **Milestone:** Milestone 4.1 — Secure Import Pipeline

## 2. Nhiệm vụ đang thực hiện
- **[IN_PROGRESS] Task 4.1.1:** Xây dựng pure TypeScript GLB Security & Performance Validator (`src/engine/validation/glbValidator.ts`) và bộ unit tests toàn diện (`src/tests/glbValidator.test.ts`).

## 3. Những nhiệm vụ đã hoàn thành
- **[DONE] Task 4.0.1:** Kiểm toán Phase 3 baseline & Git safety:
  - Git repo đang ở nhánh `main` (`10f2e2e Initial commit: SpaceCraft 3D studio`). Hướng dẫn tạo Phase 3 baseline commit (nếu có thay đổi nhỏ ở `.gitignore` / `e2e/phase3.spec.ts`): `git add .gitignore e2e/phase3.spec.ts && git commit -m "chore: verify phase 3 baseline and harden gitignore"`.
  - Bổ sung chờ hiển thị `Studio Projects` trong `e2e/phase3.spec.ts` để tránh race condition khi chuyển từ Editor sang Dashboard.
  - Xác nhận PASS toàn bộ: `validate:assets` (`47` items), `typecheck` (`0` lỗi), `lint` (`0` lỗi), `vitest` (`57/57`), `build` (`433.89 KB` gzip initial editor load), `playwright` (`9/9`).

## 4. Danh sách file đã tạo hoặc chỉnh sửa (Phase 4)
- Modified: `.gitignore`
- Modified: `e2e/phase3.spec.ts`
- Modified: `docs/PROGRESS.md`
- Modified: `docs/HANDOFF.md`
- Creating: `src/engine/validation/glbValidator.ts`, `src/tests/glbValidator.test.ts`

## 5. Những thay đổi chưa hoàn thành
- Đang triển khai và chạy kiểm thử `src/engine/validation/glbValidator.ts` (`Task 4.1.1`).

## 6. Các quyết định kỹ thuật đã đưa ra
- Giữ `<input type="file">` cho GLB chỉ xuất hiện bên trong `ImportFurnitureModal` (chỉ mount khi mở hộp thoại Import) để không ảnh hưởng selector `input[type="file"]` trên màn hình chính trong `e2e/editor.spec.ts`.
- `glbValidator.ts` chạy 100% thuần TypeScript (`DataView` + `TextDecoder`), kiểm tra kích thước file trước khi đọc, kiểm tra magic/header/chunk bounds, chặn toàn bộ external URI & SVG image, phát hiện chu trình node hierarchy (DFS cycle check), quét `NaN`/`Infinity` cả trong JSON lẫn binary float accessors, đọc kích thước PNG/JPEG/WebP/KTX2 từ header binary trước khi gọi `GLTFLoader`, và phân loại `valid` / `needs_optimization` / `rejected`.

## 7. Kết quả kiểm thử gần nhất
- `validate:assets`: PASS (`47` items)
- `typecheck` & `lint`: PASS (`0` errors, `0` warnings)
- `vitest`: PASS (`57/57`)
- `build`: PASS (`433.89 KB` gzip initial JS)
- `test:e2e`: PASS (`9/9` in `29.3s`)

## 8. Lỗi còn tồn tại
- Kiểm thử phần cứng di động vật lý (iPhone/iPad Safari, Android Chrome thật) vẫn ở trạng thái `Pending Hardware`.

## 9. Nhiệm vụ chính xác cần tiếp tục ở phiên sau
- Hoàn thành & test `Task 4.1.1` (`glbValidator.ts`), sau đó chuyển sang **`Task 4.2.1`**: Calibration Math Engine & Custom Asset Schema (`src/engine/geometry/assetCalibration.ts`, `src/types/userAsset.ts`, `src/schemas/userAssetSchema.ts`, `src/tests/assetCalibration.test.ts`).

## 10. Những file cần đọc để tiếp tục (không cần phân tích lại toàn bộ dự án)
- `docs/HANDOFF.md`
- `docs/PROGRESS.md`
- `src/engine/validation/glbValidator.ts`
- `src/engine/geometry/glbNormalization.ts`
- `src/types/scene.ts`
- `src/schemas/sceneSchema.ts`
