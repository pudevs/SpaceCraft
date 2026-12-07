# Hướng dẫn đọc mã nguồn SpaceCraft 3D

Tài liệu này giải thích vai trò các tệp do dự án quản lý, cách chúng kết nối với nhau, các quy tắc quan trọng khi sửa code và hướng nâng cấp. Phạm vi gồm mã trong `src/`, kiểm thử, tài liệu, cấu hình, script và tài sản trong `public/`; không liệt kê từng gói bên trong `node_modules/` hay các tệp build/cache như `dist/`.

## 1. Đọc dự án theo thứ tự

Nếu mới làm quen, nên đọc theo trình tự:

1. [README.md](../README.md) — sản phẩm làm gì, cách chạy và các lệnh.
2. [ARCHITECTURE.md](./ARCHITECTURE.md) — sơ đồ kiến trúc và luồng dữ liệu.
3. [scene.ts](../src/types/scene.ts) và [sceneSchema.ts](../src/schemas/sceneSchema.ts) — dữ liệu phòng, đồ nội thất và định dạng lưu.
4. [useSceneStore.ts](../src/stores/useSceneStore.ts) và [useEditorStore.ts](../src/stores/useEditorStore.ts) — trạng thái ứng dụng.
5. Nhóm `src/engine/` — phép tính và quy tắc nghiệp vụ không phụ thuộc giao diện.
6. Nhóm `src/features/` — giao diện và cách hiển thị/tương tác với engine.
7. Nhóm `src/tests/` và `e2e/` — ví dụ hành vi mong đợi và cách xác minh thay đổi.
8. [PROGRESS.md](./PROGRESS.md), [ROADMAP.md](./ROADMAP.md), [HANDOFF.md](./HANDOFF.md) — tiến độ và việc đang làm.

## 2. Bức tranh tổng thể

```text
Người dùng
  ├─ App, TopBar, RoomBuilder, Catalog, Inspector, Budget, Dashboard
  │      ├─ useSceneStore: Scene Graph, dự án, nội thất, Undo/Redo
  │      └─ useEditorStore: tab, công cụ, camera UI, trạng thái lưu, hiệu năng
  │
  ├─ Engine thuần TypeScript: kích thước, hình học, va chạm, snapping, budget...
  │      └─ nhận dữ liệu từ Scene Graph, trả kết quả để UI/render sử dụng
  │
  ├─ StudioViewport (React Three Fiber)
  │      ├─ RoomMesh / roomMeshBuilder
  │      ├─ FurnitureLayer -> GLB hoặc procedural
  │      ├─ MeasurementLayer
  │      └─ CameraRig / PerformanceMonitor
  │
  └─ projectSession -> AutoSaveController -> ProjectRepository -> IndexedDB
           ├─ projectIO: backup/restore JSON và CSV
           └─ thumbnailPreview: ảnh sơ đồ tĩnh cho Dashboard
```

### Nguồn dữ liệu và quy tắc phải giữ

- **Một Scene Graph dùng chung:** 2D, 3D, Budget và Shopping List đọc cùng dữ liệu từ `useSceneStore`; không tạo state nội thất riêng cho một màn hình.
- **Đơn vị lưu là mét:** đổi `m`/`cm` ở biên giao diện qua `src/utils/units.ts`. Tọa độ dùng trục Y hướng lên; `Y = 0` là mặt sàn.
- **Schema hiện tại là v2:** dữ liệu nhập từ JSON/IndexedDB cần được kiểm tra bằng Zod và đi qua pipeline migration.
- **Engine cần thuần:** không đưa React, Zustand, DOM hoặc Three.js Object3D vào `src/engine/`.
- **Store chỉ chứa dữ liệu thuần:** không lưu Mesh, Geometry, Material hay Object3D vào Scene Graph, lịch sử hoặc dữ liệu IndexedDB.
- **Tương tác kéo:** cập nhật hình preview trong lúc kéo; commit dữ liệu Scene Graph khi thả chuột/thả tay, tránh ghi store theo từng frame.
- **Kích thước và giá phải trung thực:** đồ không cho resize không được kéo giãn tùy tiện; giá chưa biết phải là `null`, không giả làm giá 0.
- **Tài liệu dự án có thể lệch phiên bản:** `README.md`, `PROGRESS.md` và `HANDOFF.md` có mục đích khác nhau. Khi cập nhật tiến độ, ghi rõ kết quả đã kiểm chứng và việc vẫn còn pending.

## 3. Mã chạy ứng dụng

| Tệp | Chức năng và liên hệ |
|---|---|
| [main.tsx](../src/main.tsx) | Điểm khởi chạy React; gắn `App`, `ErrorBoundary` và CSS gốc vào DOM. |
| [App.tsx](../src/app/App.tsx) | Vỏ ứng dụng: Dashboard/editor, panels, hotkeys, khởi tạo project persistence và điều phối các màn hình chính. |
| [ErrorBoundary.tsx](../src/app/ErrorBoundary.tsx) | Bắt lỗi render React để hiện phương án phục hồi và xuất JSON dự phòng. |
| [index.css](../src/index.css) | CSS toàn cục, Tailwind, theme và các quy tắc giao diện chung. |

## 4. Thành phần giao diện dùng chung

| Tệp | Chức năng và liên hệ |
|---|---|
| [NumericInput.tsx](../src/components/ui/NumericInput.tsx) | Ô số có giá trị nháp khi focus; commit khi Enter/blur để không làm giá trị nhảy giữa lúc nhập. |
| [TopBar.tsx](../src/components/layout/TopBar.tsx) | Thanh trên: tên dự án, lưu, Undo/Redo, theme/unit, import/export và điều hướng. |
| [StatusBar.tsx](../src/components/layout/StatusBar.tsx) | Thông tin trạng thái phòng, số đồ, chế độ xem và trạng thái phiên làm việc. |
| [MobileDock.tsx](../src/components/layout/MobileDock.tsx) | Điều hướng mobile, Bottom Sheet và các bảng Room/Catalog/Inspector/Budget/View. |
| [ToastContainer.tsx](../src/components/feedback/ToastContainer.tsx) | Hiển thị thông báo thành công, cảnh báo và lỗi từ editor store. |
| [QuickGuideModal.tsx](../src/components/feedback/QuickGuideModal.tsx) | Hướng dẫn thao tác nhanh và các công cụ của editor. |

## 5. Kiểu dữ liệu, schema và state

| Tệp | Chức năng và liên hệ |
|---|---|
| [scene.ts](../src/types/scene.ts) | Các kiểu dùng chung: phòng, cửa/cửa sổ, nội thất, catalog, budget, camera, lỗi bố trí và metrics. |
| [sceneSchema.ts](../src/schemas/sceneSchema.ts) | Zod schema cho Scene Graph; kiểm tra dữ liệu ngoài và migration phiên bản cũ lên v2. |
| [useSceneStore.ts](../src/stores/useSceneStore.ts) | Nguồn sự thật của dự án: metadata, room, furniture, budget, chọn đồ và Undo/Redo; gọi engine để clamp/validate thao tác. |
| [useEditorStore.ts](../src/stores/useEditorStore.ts) | Trạng thái giao diện tạm thời: screen, panel, công cụ, camera command, snap, toast, hiệu năng và save status. Không thay thế Scene Graph. |

**Khi thêm trường cần lưu lâu dài:** cập nhật type trong `scene.ts`, schema/migration trong `sceneSchema.ts`, logic cập nhật store nếu cần, import/export, repository nếu cấu trúc lưu thay đổi, rồi thêm test schema và round-trip. Không tăng `schemaVersion` nếu chưa có kế hoạch migration dữ liệu cũ.

### Hàm tiện ích

| Tệp | Chức năng và liên hệ |
|---|---|
| [units.ts](../src/utils/units.ts) | Clamp/round số, đổi mét-centimet, định dạng kích thước và đổi độ-radian; dùng ở biên UI. |
| [color.ts](../src/utils/color.ts) | Điều chỉnh độ sáng màu hex cho vật liệu/phòng. |
| [cn.ts](../src/utils/cn.ts) | Ghép class CSS có điều kiện cho React components. |

## 6. Engine — phép tính và quy tắc nghiệp vụ

Các file trong phần lớn `src/engine/` được kiểm thử độc lập, nên giữ chúng thuần TypeScript và không chuyển logic hình học vào component React.

| Tệp | Chức năng và liên hệ |
|---|---|
| [budgetEngine.ts](../src/engine/budget/budgetEngine.ts) | Tính tổng chi, đồ đã sở hữu, giá chưa biết, lệch tiền tệ, phân nhóm Shopping List và CSV; được dùng bởi Budget UI và project summary. |
| [collisionEngine.ts](../src/engine/collision/collisionEngine.ts) | Xác định đồ có nằm trong phòng, đè nhau, chặn cửa, che cửa sổ hoặc đặt sai bề mặt không; dựa vào bounds và OBB. |
| [furnitureBounds.ts](../src/engine/geometry/furnitureBounds.ts) | Tính kích thước sau scale, footprint xoay và giới hạn đặt đồ trong phòng. |
| [glbNormalization.ts](../src/engine/geometry/glbNormalization.ts) | Chuẩn hóa model GLB theo mét, trục Y hướng lên, chân chạm sàn và quy tắc scale thương mại. |
| [obb2d.ts](../src/engine/geometry/obb2d.ts) | AABB/OBB, SAT và phép giao vùng 2D dùng trong collision/clearance. |
| [roomGeometry.ts](../src/engine/geometry/roomGeometry.ts) | Tính span/tọa độ tường, chia đoạn tường quanh cửa/cửa sổ, clamp opening và vùng quét cánh cửa. |
| [historyStack.ts](../src/engine/history/historyStack.ts) | Lịch sử snapshot thuần dữ liệu, giới hạn 50 bước, equality check, batching và Undo/Redo. Không lưu camera orbit hay object Three.js. |
| [measurementEngine.ts](../src/engine/measurement/measurementEngine.ts) | Khoảng cách hai điểm, diện tích/thể tích phòng, khoảng cách tới tường và ước tính khe hở giữa đồ. |
| [qualityPresets.ts](../src/engine/optimization/qualityPresets.ts) | Chọn mức chất lượng và điều chỉnh tự động dựa trên hiệu năng/GPU budget. |
| [resourceTracker.ts](../src/engine/optimization/resourceTracker.ts) | Ước lượng tài nguyên GPU, số geometry/texture/buffer và các giới hạn hiệu năng. |
| [snappingEngine.ts](../src/engine/snapping/snappingEngine.ts) | Grid/wall/rotation/object snapping và hysteresis để giảm rung khi kéo. |
| [surfacePlacement.ts](../src/engine/surface/surfacePlacement.ts) | Tìm vị trí hợp lệ trên sàn, thảm, tường, mặt bàn hoặc kệ; liên kết con bằng ID. |
| [glbValidator.ts](../src/engine/validation/glbValidator.ts) | Validator thuần TypeScript đang được phát triển cho GLB người dùng tải lên: kiểm tra cấu trúc, URI/tài nguyên nhúng, giới hạn hình học/texture/GPU và phân loại kết quả. Xem [HANDOFF.md](./HANDOFF.md) để biết trạng thái hiện tại. |

## 7. Features — giao diện theo chức năng

### Catalog và nội thất

| Tệp | Chức năng và liên hệ |
|---|---|
| [catalogData.json](../src/features/catalog/catalogData.json) | Dữ liệu 47 sản phẩm catalog: loại model, kích thước, màu, license, giá, thumbnail và bề mặt đặt. Đây là nguồn dữ liệu catalog chính. |
| [sampleCatalog.ts](../src/features/catalog/sampleCatalog.ts) | Nạp catalog JSON, tạo tra cứu `getCatalogItem` và tạo các scene mẫu/scene benchmark. |
| [CatalogPanel.tsx](../src/features/catalog/CatalogPanel.tsx) | Tìm kiếm, lọc và chọn sản phẩm để thêm vào Scene Graph; dùng catalog JSON và store. |
| [FurnitureLayer.tsx](../src/features/furniture/FurnitureLayer.tsx) | Duyệt furniture instances và nối từng instance với renderer, tương tác chọn/kéo/đặt. |
| [ProceduralFurnitureMesh.tsx](../src/features/furniture/ProceduralFurnitureMesh.tsx) | Tạo hình nội thất procedural theo `proceduralKind`; cũng là fallback khi GLB lỗi. |
| [GlbFurnitureMesh.tsx](../src/features/furniture/GlbFurnitureMesh.tsx) | Tải/render GLB theo nhu cầu, hiển thị trạng thái tải và dùng fallback procedural khi lỗi. |
| [glbLoaderCache.ts](../src/features/furniture/glbLoaderCache.ts) | Cache tải GLB, deduplicate request, quản lý decoder và tham chiếu/tài nguyên GPU. |
| [InspectorPanel.tsx](../src/features/furniture/InspectorPanel.tsx) | Sửa tên, vị trí, kích thước, màu, giá, quyền sở hữu và trạng thái đồ đang chọn. |

### Room, vật liệu, đo đạc và viewport

| Tệp | Chức năng và liên hệ |
|---|---|
| [RoomBuilderPanel.tsx](../src/features/room/RoomBuilderPanel.tsx) | Sửa kích thước/vật liệu phòng và thông số cửa/cửa sổ; nối các thay đổi với `useSceneStore`. |
| [RoomMesh.tsx](../src/features/room/RoomMesh.tsx) | Render phòng 2D/3D, cửa/cửa sổ, cửa mở, kích thước và preview kéo cửa. Dùng `roomMeshBuilder.ts` để batching hình học. |
| [roomMeshBuilder.ts](../src/features/room/roomMeshBuilder.ts) | Tạo/ghép geometry tĩnh theo từng tường để giảm draw calls và stretch texture đúng tỷ lệ. |
| [proceduralTextures.ts](../src/features/materials/proceduralTextures.ts) | Sinh texture PBR tường/sàn trên canvas và quản lý cache. |
| [MeasurementLayer.tsx](../src/features/measurement/MeasurementLayer.tsx) | Vẽ tape, clearance và nhãn đo trong viewport; lấy kết quả từ measurement engine. |
| [StudioViewport.tsx](../src/features/viewport/StudioViewport.tsx) | Tạo R3F Canvas và lắp Room/Furniture/Measurement/Camera; xử lý xuất ảnh và WebGL fallback. |
| [CameraRig.tsx](../src/features/viewport/CameraRig.tsx) | Chọn camera orthographic/perspective, preset, zoom/orbit/pan và phối hợp OrbitControls. |
| [ViewportControls.tsx](../src/features/viewport/ViewportControls.tsx) | Nút 2D/3D, công cụ select/move/rotate/scale/measure, snapping và lệnh camera. |
| [PerfProbe.tsx](../src/features/viewport/PerfProbe.tsx) | Thu thập số liệu frame/render khi người dùng bật benchmark. |
| [PerformanceMonitor.tsx](../src/features/viewport/PerformanceMonitor.tsx) | HUD và điều khiển chất lượng/hiệu năng dựa trên store và engine optimization. |

### Dự án, lưu trữ và xuất dữ liệu

| Tệp | Chức năng và liên hệ |
|---|---|
| [ProjectDashboard.tsx](../src/features/project/ProjectDashboard.tsx) | Danh sách dự án; tạo, mở, đổi tên, nhân bản, xóa, tìm kiếm và import/export từ Dashboard. |
| [projectRepository.ts](../src/features/project/projectRepository.ts) | Tầng lưu trữ độc lập React: IndexedDB, object stores, validation, lỗi lưu trữ và fallback trong bộ nhớ. |
| [autoSaveController.ts](../src/features/project/autoSaveController.ts) | Debounce và tuần tự hóa autosave để các lần ghi không ghi đè sai thứ tự. |
| [projectSession.ts](../src/features/project/projectSession.ts) | Điều phối khởi động persistence, migrate draft cũ, chọn project, lưu khi chuyển màn hình và đồng bộ tab. |
| [projectIO.ts](../src/features/project/projectIO.ts) | Đọc/ghi project JSON, migration entry point, localStorage draft và tải CSV/backup. |
| [roomTemplates.ts](../src/features/project/roomTemplates.ts) | Bảy template phòng khởi tạo Scene Document. |
| [thumbnailPreview.ts](../src/features/project/thumbnailPreview.ts) | Sinh thumbnail SVG sơ đồ phòng cho Dashboard khi chưa có thumbnail WebGL. |
| [ExportDialog.tsx](../src/features/project/ExportDialog.tsx) | Giao diện xuất ảnh PNG, project JSON và shopping list CSV; yêu cầu viewport chuẩn bị ảnh sạch. |
| [BudgetPanel.tsx](../src/features/budget/BudgetPanel.tsx) | Giao diện ngân sách, tổng chi, chi tiết theo nhóm và shopping list; logic tính nằm trong `budgetEngine.ts`. |

## 8. Kiểm thử

### Unit tests trong `src/tests/`

| Tệp | Phần được kiểm tra |
|---|---|
| [budgetEngine.test.ts](../src/tests/budgetEngine.test.ts) | Tính ngân sách, unknown prices, owned/planned và nhóm shopping list. |
| [catalogValidation.test.ts](../src/tests/catalogValidation.test.ts) | Catalog/asset/license, thumbnail và template. |
| [collisionEngine.test.ts](../src/tests/collisionEngine.test.ts) | Va chạm, giới hạn phòng, bề mặt và cản cửa/cửa sổ. |
| [furnitureBounds.test.ts](../src/tests/furnitureBounds.test.ts) | Kích thước, bounds và clamp nội thất. |
| [glbNormalization.test.ts](../src/tests/glbNormalization.test.ts) | Chuẩn hóa GLB theo đơn vị/trục/pivot. |
| [historyStack.test.ts](../src/tests/historyStack.test.ts) | Undo/Redo, batching, rollback và giới hạn lịch sử. |
| [measurementEngine.test.ts](../src/tests/measurementEngine.test.ts) | Khoảng cách, metrics phòng và clearance. |
| [projectRepository.test.ts](../src/tests/projectRepository.test.ts) | CRUD repository, migration dữ liệu, lỗi quota và autosave ordering. |
| [qualityPresets.test.ts](../src/tests/qualityPresets.test.ts) | Quality, metrics, tài nguyên GPU và batching hình học. |
| [roomGeometry.test.ts](../src/tests/roomGeometry.test.ts) | Chia tường, opening, door-clearance và tọa độ tường. |
| [sceneSchema.test.ts](../src/tests/sceneSchema.test.ts) | Kiểm tra schema và migration scene cũ. |
| [snappingEngine.test.ts](../src/tests/snappingEngine.test.ts) | Snap grid, tường, góc xoay, hàng xóm và hysteresis. |
| [surfacePlacement.test.ts](../src/tests/surfacePlacement.test.ts) | Đặt lên tường/bàn/kệ và quan hệ cha-con. |
| [units.test.ts](../src/tests/units.test.ts) | Chuyển đổi mét/centimet và định dạng số đo. |

### End-to-end tests trong `e2e/`

| Tệp | Phạm vi |
|---|---|
| [editor.spec.ts](../e2e/editor.spec.ts) | Luồng editor cốt lõi, migration JSON, tương tác 2D/3D, mobile và cửa/cửa sổ. |
| [phase3.spec.ts](../e2e/phase3.spec.ts) | Dashboard/IndexedDB, GLB/fallback, budget/CSV, export/backup và recovery. |

Khi thêm một quy tắc hình học, ưu tiên unit test cho engine; khi thêm một hành trình xuyên nhiều màn hình, thêm E2E. Thống kê test mới nhất nằm trong [TESTING.md](./TESTING.md), không nên tự ghi một con số cố định vào đây nếu chưa chạy lại lệnh test.

## 9. Script, cấu hình và tệp triển khai

### Script

| Tệp | Chức năng |
|---|---|
| [generate-studio-glbs.mjs](../scripts/generate-studio-glbs.mjs) | Sinh 8 model GLB first-party theo cách deterministic. |
| [generate-thumbnails.mjs](../scripts/generate-thumbnails.mjs) | Sinh 47 SVG thumbnail từ danh mục. |
| [validate-assets.mjs](../scripts/validate-assets.mjs) | Kiểm tra catalog, asset, license và các giới hạn triển khai trước build/CI. |
| [validate-assets.d.mts](../scripts/validate-assets.d.mts) | Khai báo TypeScript cho script kiểm định asset được test/import từ TS. |

### Cấu hình ở thư mục gốc

| Tệp | Chức năng |
|---|---|
| [package.json](../package.json) | Lệnh npm và phiên bản dependencies trực tiếp. |
| [package-lock.json](../package-lock.json) | Khóa cây dependency đã cài; không sửa tay. |
| [tsconfig.json](../tsconfig.json) | TypeScript strict, alias `@/*` và phạm vi typecheck. |
| [vite.config.ts](../vite.config.ts) | Vite, React/Tailwind plugins, alias, build và chia chunk. |
| [vitest.config.ts](../vitest.config.ts) | Cấu hình unit tests. |
| [playwright.config.ts](../playwright.config.ts) | Trình duyệt, base URL và server preview cho E2E. |
| [eslint.config.js](../eslint.config.js) | Quy tắc lint TypeScript/React. |
| [.prettierrc](../.prettierrc) | Quy tắc format code. |
| [.gitignore](../.gitignore) | Bỏ qua dependencies, build output, test output và tệp local/generated. |
| [index.html](../index.html) | HTML shell mà Vite dùng để nạp React app. |
| [vercel.json](../vercel.json) | Build, SPA rewrite, cache và MIME settings cho Vercel. |
| [ci.yml](../.github/workflows/ci.yml) | GitHub Actions chạy typecheck/lint/tests/asset validation/build/E2E. |

### Tài liệu khác trong `docs/`

| Tệp | Khi nào đọc |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Cấu trúc hệ thống, lưu trữ, render và dữ liệu. |
| [ASSET_LICENSES.md](./ASSET_LICENSES.md) | Nguồn gốc/license và quy tắc không bịa giá/thương hiệu. |
| [ASSET_PIPELINE.md](./ASSET_PIPELINE.md) | Pipeline GLB, decoder, cache và giới hạn model. |
| [DECISIONS.md](./DECISIONS.md) | Vì sao dự án chọn các giải pháp kiến trúc hiện tại. |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Chạy local và deploy Cloudflare Pages/Vercel. |
| [FILE_GUIDE.md](./FILE_GUIDE.md) | Bản đồ file và cách lần theo mã nguồn này. |
| [HANDOFF.md](./HANDOFF.md) | Ghi chú tiếp tục tác vụ đang làm giữa các phiên. |
| [PERFORMANCE.md](./PERFORMANCE.md) | Ngân sách và kết quả hiệu năng đã đo. |
| [PROGRESS.md](./PROGRESS.md) | Lịch sử milestone, trạng thái hiện tại và kết quả kiểm thử. |
| [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md) | Điều kiện release và các kiểm tra còn pending. |
| [ROADMAP.md](./ROADMAP.md) | Các phase hiện tại và dự kiến. |
| [TESTING.md](./TESTING.md) | Cách kiểm thử và kết quả gần nhất. |

### Tài sản trong `public/`

`public/models/` có 8 GLB; `public/thumbnails/` có 47 SVG. Catalog nối chúng với sản phẩm qua ID/URL trong `catalogData.json`.

**GLB:** [ceramic-monstera-plant.glb](../public/models/ceramic-monstera-plant.glb), [ergonomic-office-chair.glb](../public/models/ergonomic-office-chair.glb), [nordic-queen-bed.glb](../public/models/nordic-queen-bed.glb), [oak-standing-desk.glb](../public/models/oak-standing-desk.glb), [pro-gaming-chair.glb](../public/models/pro-gaming-chair.glb), [scandi-sofa-3seat.glb](../public/models/scandi-sofa-3seat.glb), [walnut-nightstand.glb](../public/models/walnut-nightstand.glb), [walnut-tv-console.glb](../public/models/walnut-tv-console.glb).

**Thumbnail cho sản phẩm GLB:** [glb-ceramic-monstera-plant.svg](../public/thumbnails/glb-ceramic-monstera-plant.svg), [glb-ergonomic-office-chair.svg](../public/thumbnails/glb-ergonomic-office-chair.svg), [glb-nordic-queen-bed.svg](../public/thumbnails/glb-nordic-queen-bed.svg), [glb-oak-standing-desk.svg](../public/thumbnails/glb-oak-standing-desk.svg), [glb-pro-gaming-chair.svg](../public/thumbnails/glb-pro-gaming-chair.svg), [glb-scandi-sofa-3seat.svg](../public/thumbnails/glb-scandi-sofa-3seat.svg), [glb-walnut-nightstand.svg](../public/thumbnails/glb-walnut-nightstand.svg), [glb-walnut-tv-console.svg](../public/thumbnails/glb-walnut-tv-console.svg).

**Thumbnail procedural:** [sim-area-rug.svg](../public/thumbnails/sim-area-rug.svg), [sim-armchair.svg](../public/thumbnails/sim-armchair.svg), [sim-bookshelf.svg](../public/thumbnails/sim-bookshelf.svg), [sim-coffee-table.svg](../public/thumbnails/sim-coffee-table.svg), [sim-compact-desk.svg](../public/thumbnails/sim-compact-desk.svg), [sim-curtains.svg](../public/thumbnails/sim-curtains.svg), [sim-desk-monitor.svg](../public/thumbnails/sim-desk-monitor.svg), [sim-dresser.svg](../public/thumbnails/sim-dresser.svg), [sim-floor-lamp.svg](../public/thumbnails/sim-floor-lamp.svg), [sim-full-mirror.svg](../public/thumbnails/sim-full-mirror.svg), [sim-keyboard.svg](../public/thumbnails/sim-keyboard.svg), [sim-king-bed.svg](../public/thumbnails/sim-king-bed.svg), [sim-laptop.svg](../public/thumbnails/sim-laptop.svg), [sim-loveseat.svg](../public/thumbnails/sim-loveseat.svg), [sim-monitor-arm.svg](../public/thumbnails/sim-monitor-arm.svg), [sim-mouse.svg](../public/thumbnails/sim-mouse.svg), [sim-nightstand.svg](../public/thumbnails/sim-nightstand.svg), [sim-pc-case.svg](../public/thumbnails/sim-pc-case.svg), [sim-potted-plant.svg](../public/thumbnails/sim-potted-plant.svg), [sim-queen-bed.svg](../public/thumbnails/sim-queen-bed.svg), [sim-runner-rug.svg](../public/thumbnails/sim-runner-rug.svg), [sim-shelf-decor.svg](../public/thumbnails/sim-shelf-decor.svg), [sim-side-table.svg](../public/thumbnails/sim-side-table.svg), [sim-single-bed.svg](../public/thumbnails/sim-single-bed.svg), [sim-sofa-3seat.svg](../public/thumbnails/sim-sofa-3seat.svg), [sim-speakers.svg](../public/thumbnails/sim-speakers.svg), [sim-standing-desk-xl.svg](../public/thumbnails/sim-standing-desk-xl.svg), [sim-storage-boxes.svg](../public/thumbnails/sim-storage-boxes.svg), [sim-studio-chair.svg](../public/thumbnails/sim-studio-chair.svg), [sim-table-lamp.svg](../public/thumbnails/sim-table-lamp.svg), [sim-television-55.svg](../public/thumbnails/sim-television-55.svg), [sim-tv-cabinet.svg](../public/thumbnails/sim-tv-cabinet.svg), [sim-ultrawide-monitor.svg](../public/thumbnails/sim-ultrawide-monitor.svg), [sim-wall-art.svg](../public/thumbnails/sim-wall-art.svg), [sim-wall-mirror.svg](../public/thumbnails/sim-wall-mirror.svg), [sim-wall-shelf.svg](../public/thumbnails/sim-wall-shelf.svg), [sim-wardrobe-3door.svg](../public/thumbnails/sim-wardrobe-3door.svg), [sim-wardrobe.svg](../public/thumbnails/sim-wardrobe.svg), [sim-work-desk.svg](../public/thumbnails/sim-work-desk.svg).

Các tệp public bổ trợ: [_headers](../public/_headers) thiết lập header/cache/MIME cho static host; [_redirects](../public/_redirects) bật SPA fallback; [favicon.svg](../public/favicon.svg) là biểu tượng tab trình duyệt.

## 10. Câu hỏi thường gặp khi sửa dự án

| Câu hỏi | Bắt đầu tìm ở đâu |
|---|---|
| Đổi kích thước mặc định của món nội thất? | Sửa `dimensions` trong [catalogData.json](../src/features/catalog/catalogData.json); kiểm tra `allowResize`, collision/bounds và tests liên quan. |
| Thêm hoặc đổi hình dạng một loại đồ? | Xem [ProceduralFurnitureMesh.tsx](../src/features/furniture/ProceduralFurnitureMesh.tsx), kiểu `ProceduralFurnitureKind` trong [scene.ts](../src/types/scene.ts), catalog và thumbnail generator. |
| Thêm model GLB? | [catalogData.json](../src/features/catalog/catalogData.json), `public/models/`, `public/thumbnails/`, [glbLoaderCache.ts](../src/features/furniture/glbLoaderCache.ts), [glbNormalization.ts](../src/engine/geometry/glbNormalization.ts), rồi chạy `npm run validate:assets`. |
| Cửa/cửa sổ cắt tường ở đâu? | UI ở [RoomBuilderPanel.tsx](../src/features/room/RoomBuilderPanel.tsx), state ở [useSceneStore.ts](../src/stores/useSceneStore.ts), toán học ở [roomGeometry.ts](../src/engine/geometry/roomGeometry.ts), render ở [RoomMesh.tsx](../src/features/room/RoomMesh.tsx). |
| Vì sao đổi đơn vị/nhập cm không đổi dữ liệu gốc? | Đây là chủ ý: Scene Graph luôn lưu mét; kiểm tra [units.ts](../src/utils/units.ts) và NumericInput. |
| Vì sao đồ đặt lên bàn/kệ có `parentId`? | Quan hệ hỗ trợ serializable nằm trong [surfacePlacement.ts](../src/engine/surface/surfacePlacement.ts) và được cập nhật bởi store; không dùng Object3D parent làm dữ liệu. |
| Sửa cách lưu hoặc khôi phục project? | Bắt đầu ở [projectSession.ts](../src/features/project/projectSession.ts), [autoSaveController.ts](../src/features/project/autoSaveController.ts), [projectRepository.ts](../src/features/project/projectRepository.ts), [projectIO.ts](../src/features/project/projectIO.ts). |
| Một phép tính mới nên đặt ở đâu? | Đặt trong engine phù hợp, không phụ thuộc UI; gọi từ feature/store và thêm unit test. |
| Chạy kiểm tra gì trước khi push? | `npm run validate:assets`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`. |

## 11. Những việc đáng nâng cấp tiếp theo

Theo trạng thái được ghi trong [PROGRESS.md](./PROGRESS.md) và [HANDOFF.md](./HANDOFF.md):

1. **Hoàn tất validator GLB tải lên:** hoàn thành [glbValidator.ts](../src/engine/validation/glbValidator.ts), thêm test cho dữ liệu bị hỏng/giới hạn tài nguyên/URI nguy hiểm, rồi mới nối vào hộp thoại import.
2. **Calibration và schema cho asset tùy chỉnh:** xác nhận kích thước thật, đơn vị, trục hướng và dữ liệu asset; thêm Zod validation, migration và persistence có giới hạn dung lượng.
3. **Kiểm thử thiết bị thật:** Playwright viewport không thay thế kiểm thử thao tác chạm, Safari/iPad và GPU/thermal trên điện thoại thật.
4. **Tiếp tục theo roadmap, không mở rộng sớm:** AI/backend và room scanning/AR đang được để sau khi luồng asset tùy chỉnh và MVP được kiểm chứng.

Các mục trên là đề xuất/trạng thái từ tài liệu dự án, không phải cam kết rằng chúng đã hoàn tất. Trước khi bắt đầu một việc, kiểm tra trạng thái Git và [HANDOFF.md](./HANDOFF.md) để tránh ghi đè phần đang được sửa.
