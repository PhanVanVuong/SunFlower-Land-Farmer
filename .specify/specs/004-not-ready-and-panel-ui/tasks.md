---
description: "Task list for Spec 004: Sửa lỗi Not ready & Nâng cấp Bố cục Chung Panel (v1.5.42)"
---

# Tasks: Sửa lỗi `Not ready` & Nâng cấp Bố cục Chung Panel (`004-not-ready-and-panel-ui`)

**Input**: Design documents from `.specify/specs/004-not-ready-and-panel-ui/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

**Tests**: Bắt buộc theo `spec.md` (FR-007) và `constitution.md` (Mục VI) — bổ sung unit test thuần Node (`node:test`, `node:assert/strict`) và chạy `node scripts/build.js --version 1.5.42 --verify`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa hoàn tất)
- **[Story]**: Ánh xạ về User Story (`US1`, `US2`, `US3`)
- Mọi task ghi rõ đường dẫn file cần sửa/tạo

---

## Phase 1: Setup (Baseline Check)

**Purpose**: Xác nhận baseline build & test đang xanh trước khi chỉnh sửa `src/`

- [X] T001 Chạy `node scripts/build.js --verify` để xác nhận baseline 24 mô-đun trong `scripts/build.js` và toàn bộ `tests/*.test.cjs` đang PASS trước khi triển khai

---

## Phase 2: User Story 1 - Tính đúng thời gian chín cây khi chồng boost & thời tiết `flood` (Priority: P1) 🎯 MVP

**Goal**: Chuẩn hóa gom/gộp cửa sổ boost (không nhân chồng `Super Totem` + `Time Warp Totem`, bỏ qua boost chưa đặt trên đảo) và tính cửa sổ thời tiết `flood` (`0.5×`) khi thiếu Guardian/Sandbag.

**Independent Test**: Chạy `node --test tests/boost-windows.test.cjs` kiểm chứng `mergeBoostWindows`, `collectBoostWindows` (gộp Totem, bỏ đồ thiếu `coordinates`, giữ `removedAt`) và `phaserCropWindows` (`flood` có/không có Guardian & Sandbag).

### Implementation for User Story 1

- [X] T002 [US1] Thêm hàm thuần `mergeBoostWindows(windows)` ngay trước `collectBoostWindows` (trong phạm vi slice `randomCropId`..`phaserPlotWeatherLocked`) tại `src/core/game-bridge.js`, tuân thủ ràng buộc `Boost Window.from`, `Boost Window.to`, `Boost Window.speed` trong `data-model.md`
- [X] T003 [US1] Cập nhật `collectBoostWindows(game, speedMap, extra)` trong `src/core/game-bridge.js` để bỏ qua collectible chưa đặt trên đảo (`item.coordinates === undefined && item.removedAt === undefined`), gộp chung `Super Totem` và `Time Warp Totem` thành một nhóm `2×` qua `mergeBoostWindows`, và gộp các cửa sổ chồng lấn cho từng boost còn lại theo `data-model.md` (`Boost Window.from`, `Boost Window.to`, `Boost Window.speed`)
- [X] T004 [US1] Cập nhật `phaserCropWindows(plot, game)` trong `src/core/game-bridge.js` để thêm cửa sổ thời tiết `flood` (`speed: 0.5`) từ `game.weather.forecast` khi không có Season Guardian hoặc `Sandbag` đang đặt/trong `boostHistory`

### Tests for User Story 1

- [X] T005 [P] [US1] Tạo bộ unit test `tests/boost-windows.test.cjs` kiểm chứng `mergeBoostWindows`, `collectBoostWindows` (gộp `Super Totem` + `Time Warp Totem` = `2×`, bỏ boost chưa đặt thiếu `coordinates`, giữ lịch sử `removedAt`/`boostHistory`), và `phaserCropWindows` (`flood` `0.5×` khi không bảo vệ vs bỏ qua khi có Guardian hoặc `Sandbag`)

**Checkpoint**: `node scripts/build.js` + `node --test tests/boost-windows.test.cjs tests/crafting-box.test.cjs` PASS hoàn toàn.

---

## Phase 3: User Story 2 - Cô lập ô bị lỗi `Not ready` để không chặn Cào muối & nhóm dưới (Priority: P1)

**Goal**: Khi `click(target)` ném lỗi runtime (`Not ready`, `Fruit is still replenishing`, v.v.), đưa đúng `target.key` vào `failures` với cooldown 30 giây để `tick()` bỏ qua ô đó và chuyển sang ô/nhóm tiếp theo.

**Independent Test**: Chạy `node --test tests/serial-actions.test.cjs` xác minh khi `click(target)` ném `Not ready`, khóa mục tiêu được ghi vào `failures` với hạn `+30000ms` và lỗi không gắn mục tiêu (`lastAttemptedKey === null`) không ghi khóa rỗng vào `failures`.

### Implementation for User Story 2

- [X] T006 [US2] Cập nhật `tick()` trong `src/core/loop.js` để lưu `lastAttemptedKey = target.key` ngay trước `click(target)` (cả nhánh `isMining` và nhánh thường); trong `catch (error)`, nếu `lastAttemptedKey && typeof failures !== "undefined"`, gọi `failures.set(lastAttemptedKey, Date.now() + 30000)` theo `data-model.md` (`Target Cooldown Entry.key`, `Target Cooldown Entry.retryAfter`) và ghi log tạm hoãn 30 giây

### Tests for User Story 2

- [X] T007 [P] [US2] Bổ sung unit test trong `tests/serial-actions.test.cjs` xác nhận `tick()` đặt cooldown 30s vào `failures` khi `click(target)` ném `Not ready` và không ghi khóa khi lỗi xảy ra trước lúc bấm mục tiêu

**Checkpoint**: `node scripts/build.js` + `node --test tests/serial-actions.test.cjs` PASS.

---

## Phase 4: User Story 3 - Nâng cấp Bố cục Chung Panel & Mini-Bar `250px` (Priority: P2)

**Goal**: Header gọn 1 tầng (`28×28px`, bỏ `SUNFLOWER LAND`), thanh tab 4×2 có icon phía trên + nhãn ngắn phía dưới, và chế độ thu gọn Mini-Bar `250px` có nút bật/tắt nhanh `#mini-toggle-btn` (giữ xác nhận 2 chạm khi dừng) + 1 dòng `#status` rút gọn (`ellipsis`).

**Independent Test**: Chạy `node --test tests/ui-settings.test.cjs` xác nhận cấu trúc HTML/CSS Header 1 tầng, 8 tab có icon, Mini-Bar `250px`, `#mini-toggle-btn`, giữ nguyên `syncPanelTabDots()`, TDZ guard và `parseSettingsBackup`.

### Implementation for User Story 3

- [X] T008 [US3] Cập nhật HTML & CSS phần đầu bảng trong `src/ui/panel-markup.js`: Header 1 tầng (logo `.brand-icon` `28×28px`, bỏ `.brand-caption` `Sunflower Land`, giữ nguyên chuỗi version fallback `GM_info?.script?.version ? GM_info.script.version : "..."` cho `scripts/build.js`), thêm `#mini-toggle-btn` trong `.header-actions`, tinh chỉnh `.panel-nav` 4×2 có icon (`.tab-icon`, `.tab-label`, `.has-active`), và cập nhật `:host([data-collapsed])` thành Mini-Bar `250px` ẩn `#width-btn`/`#status-head`/`#status-log-panel`, hiện `#mini-toggle-btn` và 1 dòng `#status` (`ellipsis`) theo `data-model.md` (`Panel Shell UI State.:host([data-wide])`, `Panel Shell UI State.:host([data-collapsed])`, `Panel Shell UI State.#mini-toggle-btn`)
- [X] T009 [US3] Cập nhật `panelTabs` và gắn sự kiện `#mini-toggle-btn` trong `src/ui/panel-controls.js`: render 8 tab icon + nhãn ngắn (`🌱 Trồng`, `⛏ Khai thác`, `🐾 Chăm sóc`, `🍳 Bếp`, `🔨 Craft`, `📦 Đơn`, `🤝 Bạn bè`, `⚙ Cài đặt`) theo `data-model.md` (`Panel Shell UI State.panelTabs`), giữ nguyên `button.dataset.tab` và `syncPanelTabDots()`; định tuyến click `#mini-toggle-btn` sang `running || autoStartPending ? uiEl("stop")?.click() : uiEl("start")?.click()`
- [X] T010 [P] [US3] Đồng bộ trạng thái nút `#mini-toggle-btn` (`▶` / `■` / `■!`, `title`, `aria-label`) trong `log()` tại `src/core/state.js` và trong `resetStopConfirm()` / `#stop` handler tại `src/core/loop.js` theo `data-model.md` (`Panel Shell UI State.#mini-toggle-btn`)

### Tests for User Story 3

- [X] T011 [P] [US3] Bổ sung kiểm tra hồi quy cấu trúc UI mới trong `tests/ui-settings.test.cjs` (không còn `brand-caption` / `SUNFLOWER LAND`, đủ 8 tab kèm icon trong `panelTabs`, tồn tại `#mini-toggle-btn`, rule `:host([data-collapsed]) section{width:250px}`, giữ `#status` 1 dòng khi thu gọn)

**Checkpoint**: `node scripts/build.js` + `node --test tests/ui-settings.test.cjs` PASS.

---

## Phase 5: Polish & Release Verification (`v1.5.42`)

**Purpose**: Đóng gói phiên bản `1.5.42`, chạy toàn bộ bộ test tự động và xác nhận tuân thủ Hiến pháp

- [X] T012 Chạy `node scripts/build.js --version 1.5.42 --verify` để đồng bộ `@version 1.5.42` trong `src/meta.js`, `src/ui/panel-markup.js` và `sunflower_land_auto_farmer.js`, xác nhận `node --check` PASS và 100% `tests/*.test.cjs` PASS
- [X] T013 Đối chiếu lại `quickstart.md` và `git status` / `git diff --stat` để đảm bảo không sót thay đổi ngoài phạm vi và không để file tạm

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: T001 chạy đầu tiên để xác nhận baseline xanh.
- **Phase 2 (US1 - Boost & Flood)**: Độc lập, sửa `src/core/game-bridge.js` + tạo `tests/boost-windows.test.cjs`.
- **Phase 3 (US2 - Not ready Cooldown)**: Độc lập, sửa `src/core/loop.js` + cập nhật `tests/serial-actions.test.cjs`.
- **Phase 4 (US3 - Panel Shell UI)**: Độc lập với US1; phần đồng bộ `#mini-toggle-btn` trong `src/core/loop.js` (T010) nên chạy sau T006 để tránh xung đột cùng file `src/core/loop.js`.
- **Phase 5 (Release `v1.5.42`)**: Phụ thuộc hoàn tất T002–T011.

### Parallel Opportunities

- US1 (`src/core/game-bridge.js`) và US3 phần markup/controls (`src/ui/panel-markup.js`, `src/ui/panel-controls.js`) có thể triển khai song song.
- Các file test `tests/boost-windows.test.cjs` (T005), `tests/serial-actions.test.cjs` (T007) và `tests/ui-settings.test.cjs` (T011) độc lập nhau và có thể viết song song.

---

## Implementation Strategy

### MVP First (US1 + US2 — Sửa triệt để lỗi `Not ready`)

1. Hoàn tất T001 (baseline).
2. Triển khai Phase 2 (US1: `mergeBoostWindows`, `collectBoostWindows`, `flood`) + T005.
3. Triển khai Phase 3 (US2: `failures` cooldown 30s trong `tick()`) + T007.
4. Tiếp tục Phase 4 (US3: Header 1 tầng, Tab 4×2 có icon, Mini-Bar `250px`) + T011.
5. Chạy Phase 5 (`node scripts/build.js --version 1.5.42 --verify`) để đóng gói `v1.5.42`.
