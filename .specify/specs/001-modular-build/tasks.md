# Tasks: Tách mô-đun mã nguồn & Pipeline Build Node.js thuần (`001-modular-build`)

**Input**: [spec.md](file:///e:/sunflower-land-famer/.specify/specs/001-modular-build/spec.md), [plan.md](file:///e:/sunflower-land-famer/.specify/specs/001-modular-build/plan.md)

## Phase 1: Chuẩn bị & Ghi nhận Baseline

- [x] T001 Ghi nhận baseline file gốc `sunflower_land_auto_farmer.js` (SHA-256, dung lượng byte, số dòng, số lượng khai báo `function`) để đối chiếu sau khi build.

## Phase 2: Tách mã nguồn vào `src/` (24 mô-đun)

- [x] T002 Tách nhóm Core & Header (`src/meta.js`, `src/core/helpers.js`, `src/core/state.js`, `src/core/runtime.js`, `src/core/dialogs.js`, `src/core/game-bridge.js`, `src/core/actions.js`, `src/core/loop.js`).
- [x] T003 Tách nhóm Data, UI & CAPTCHA (`src/data/game-data.js`, `src/ui/panel-markup.js`, `src/ui/panel-controls.js`, `src/ui/status-log.js`, `src/captcha/solver.js`).
- [x] T004 Tách nhóm Modules nghiệp vụ (`src/modules/scan.js`, `power-skills.js`, `salt-and-compost.js`, `tools-and-seeds.js`, `hen-house.js`, `cooking.js`, `social-and-giant-fruit.js`, `flowers.js`, `pets.js`, `delivery.js`, `crafting-box.js`).

## Phase 3: Xây dựng Pipeline Build Node.js thuần

- [x] T005 Tạo `scripts/build.js` (Node thuần: kiểm tra đủ 24 file trong manifest, đồng bộ `@version` khi truyền `--version`, ghép thành `sunflower_land_auto_farmer.js`, tự chạy `node --check`, hỗ trợ `--verify` chạy `node --test tests/*.test.cjs`).

## Phase 4: Kiểm chứng đối chiếu 100%

- [x] T006 Chạy `node scripts/build.js --verify` và đối chiếu SHA-256, dung lượng byte, số dòng, số lượng hàm, và `git diff sunflower_land_auto_farmer.js` giữa file gốc và file sau khi build (phải khớp 100%, 0 dòng sai lệch, 203/203 unit test PASS).
