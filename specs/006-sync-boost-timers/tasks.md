---

description: "Task list for 006-sync-boost-timers"
---

# Tasks: Đồng Bộ Tính Toán Thời Gian Hồi Tài Nguyên, Thú & Power Skills

**Input**: Design documents from `/specs/006-sync-boost-timers/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/boost-timers.md`, `quickstart.md`

**Tests**: Bắt buộc theo `spec.md` (SC-002, SC-003) và Hiến pháp mục VI (`tests/*.test.cjs` + `node scripts/build.js --verify`).

**Organization**: Các tác vụ được nhóm theo User Story (US1 → US2 → US3) để mỗi phần có thể kiểm thử độc lập và bảo toàn ranh giới slice của bộ test hiện có.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể thực hiện song song (khác file, không phụ thuộc tác vụ chưa xong)
- **[Story]**: User Story tương ứng (`[US1]`, `[US2]`, `[US3]`)

## Phase 1: Setup (Baseline Verification)

**Purpose**: Xác nhận trạng thái build & test nền trước khi sửa mã nguồn.

- [X] T001 Chạy `node scripts/build.js --verify` để xác nhận baseline `sunflower_land_auto_farmer.js` và toàn bộ `tests/*.test.cjs` đang PASS 100%

---

## Phase 2: Foundational (Shared Boost Constants & Helpers)

**Purpose**: Cập nhật bảng thời hạn chuẩn và các helper dùng chung cho toàn bộ tài nguyên, thú và Power Skills trong đúng ranh giới slice `randomCropId .. phaserPlotWeatherLocked`.

**⚠️ CRITICAL**: Phải hoàn tất trước khi triển khai US1, US2, US3.

- [X] T002 Cập nhật `BOOST_EXPIRY_MS` (theo ràng buộc thời hạn từng vật phẩm trong `data-model.md` mục 1), thêm `GOLDEN_SHRINE_BUFFS`, `goldenShrinePeriods(game)`, `weatherFloodWindows(game)` (tuân thủ `BoostWindow.from`, `BoostWindow.to`, `BoostWindow.speed` trong `data-model.md` mục 2) và `ONE_DAY_WEATHER_FROM` trong `src/core/game-bridge.js` (nằm trong slice trước `phaserPlotWeatherLocked`)

**Checkpoint**: Các hằng số thời hạn chuẩn, `Golden Shrine` periods và `weatherFloodWindows` đã sẵn sàng cho toàn bộ các story.

---

## Phase 3: User Story 1 - Thời hạn Totem, Hourglass, Shrine & Golden Shrine (Priority: P1) 🎯 MVP

**Goal**: Áp dụng đúng toàn bộ thời hạn hiệu lực chuẩn của Totem/Hourglass/Shrine và cho phép `Golden Shrine` thay thế (gộp cửa sổ, không nhân đôi) cho các Pet Shrine được hỗ trợ và `Obsidian Shrine`, kể cả mức giảm 5% thức ăn gà.

**Independent Test**: Chạy `node --test tests/boost-windows.test.cjs tests/hen-feed-mix.test.cjs` xác nhận đúng mốc hết hạn 4h/5h/8h/9h/12h, gộp `Golden Shrine` + Shrine gốc không nhân đôi, và `Golden Shrine` kích hoạt giảm 5% thức ăn gà.

### Implementation for User Story 1

- [X] T003 [US1] Cập nhật `collectBoostWindows(game, speedMap, extra)` trong `src/core/game-bridge.js` để tự động gộp `goldenShrinePeriods(game)` vào `bucket` của mọi `name` thuộc `GOLDEN_SHRINE_BUFFS` (theo `data-model.md` mục 1 & `contracts/boost-timers.md` mục 1) trước khi gọi `mergeBoostWindows`
- [X] T004 [P] [US1] Cập nhật `henHasActiveBantamShrine(game, now)` trong `src/modules/hen-house.js` để trả về `true` khi có `Golden Shrine` đang đặt (`coordinates !== undefined && Number.isFinite(placedAt) && placedAt <= now`) theo `contracts/boost-timers.md` mục 2

### Tests for User Story 1

- [X] T005 [P] [US1] Bổ sung unit test cho các mốc `BOOST_EXPIRY_MS` mới (4h/5h/8h/9h/12h + Shrine mới), `extendedMs`/`removedAt`, và `Golden Shrine` (đặt trực tiếp, `boostHistory`, gộp không nhân đôi với Shrine gốc, bỏ qua `Legendary Shrine`) trong `tests/boost-windows.test.cjs`
- [X] T006 [P] [US1] Bổ sung unit test xác nhận `Golden Shrine` kích hoạt mức giảm 5% chi phí thức ăn gà (`henFeedUnitCost` / `henHasActiveBantamShrine`) trong `tests/hen-feed-mix.test.cjs`

**Checkpoint**: User Story 1 hoàn tất và kiểm thử độc lập thành công.

---

## Phase 4: User Story 2 - Thời tiết Flood (0.5×) & Sun Shower 1-day (Priority: P1)

**Goal**: Áp dụng giảm tốc `Weather Flood (0.5×)` trên đủ 6 loại tài nguyên (Crop, Fruit, Tree, Stone, Flower, Oil) khi không có Guardian/Sandbag, và phân biệt đúng Sun Shower 1-day (`2×/3×/4×`) vs multi-day cũ (`1.3×/1.6×/2×`).

**Independent Test**: Chạy `node --test tests/boost-windows.test.cjs tests/flower-plant.test.cjs` xác nhận Flood làm chậm `0.5×` cho Crop, Fruit, Tree, Stone, Flower (và hủy khi có Guardian/Sandbag) và Sun Shower 1-day đạt `2×/3×/4×`.

### Implementation for User Story 2

- [X] T007 [US2] Cập nhật `phaserCropWindows` (tái dùng `weatherFloodWindows(game)` và phân biệt Sun Shower 1-day `2/3/4×` vs multi-day `1.3/1.6/2×` theo `data-model.md` mục 3), đồng thời gắn `weatherFloodWindows(game)` vào `phaserFruitStage`, `phaserTreeReadyAt` và `phaserStoneReadyAt` trong `src/core/game-bridge.js`
- [X] T008 [P] [US2] Cập nhật nhánh Phaser của `flowerHarvestChoice(game, nodes)` trong `src/modules/flowers.js` để truyền `weatherFloodWindows(game)` vào `collectBoostWindows` theo `contracts/boost-timers.md` mục 3

### Tests for User Story 2

- [X] T009 [US2] Bổ sung unit test cho `Sun Shower` 1-day (`2×/3×/4×`) vs multi-day (`1.3×/1.6×/2×`) và `Weather Flood (0.5×)` trên `phaserFruitStage`, `phaserTreeReadyAt`, `phaserStoneReadyAt` (kèm bảo vệ Guardian/Sandbag) trong `tests/boost-windows.test.cjs`

**Checkpoint**: User Story 2 hoàn tất và kiểm thử độc lập thành công.

---

## Phase 5: User Story 3 - Thời gian thức thú theo loài & Power Skills (Priority: P2)

**Goal**: Tính đúng thời gian thức của từng loài thú (`Chicken`, `Cow`, `Sheep`, `Pig`), đồng bộ cửa sổ boost cho `Petal Blessed`, `Greenhouse Guru`, `Grease Lightning`, và kiểm chứng hồi quy toàn bộ bảng cooldown của 8 Power Skills.

**Independent Test**: Chạy `node --test tests/wait-timers.test.cjs tests/power-skills.test.cjs` xác nhận `henAwakeAt` theo đúng loài + `Golden Shrine`, 3 Power Skills có boost window hoạt động chính xác, và `powerReadyAt` khớp đủ 8 skill × 3 cấp + 2 wearable.

### Implementation for User Story 3

- [X] T010 [US3] Cập nhật `henAwakeAt(animal, game)` trong `src/modules/hen-house.js` để ánh xạ Shrine theo loài (`Chicken → Bantam Shrine`, `Cow/Sheep → Collie Shrine`, `Pig → null` theo `data-model.md` mục 3), hỗ trợ `Golden Shrine`, tái dùng `collectBoostWindows`/`computeReadyAt` và giữ nhánh fallback độc lập tương thích slice `tests/wait-timers.test.cjs`
- [X] T011 [P] [US3] Đồng bộ điều kiện kiểm tra boost trong `tickPower` (`Petal Blessed`: `Blossom Hourglass 1.35×` + `Moth Shrine 1.35×` + `weatherFloodWindows`, bỏ Totem & `Hummingbird Shrine`; `Greenhouse Guru`: `Super/Time Warp Totem 2×` + `Tortoise Shrine 1.5×` + `Harvest/Orchard Hourglass 1.35×` theo cây + `Greenhouse Glow 1.25×`; `Grease Lightning`: `Stag Shrine 1.35×` + `weatherFloodWindows`) trong `src/modules/power-skills.js` theo `data-model.md` mục 3 và `contracts/boost-timers.md` mục 4

### Tests for User Story 3

- [X] T012 [P] [US3] Bổ sung unit test cho `henAwakeAt` (4 loài `Chicken`/`Cow`/`Sheep`/`Pig`, `Bantam Shrine`, `Collie Shrine`, `Golden Shrine` không nhân đôi, fallback `baseDurationMs === undefined`) và kiểm chứng hồi quy `powerReadyAt` (đủ 8 Power Skills × 3 cấp bậc + `Luna's Crescent` ×0.5 + `Ascension Staff` ×0.9 theo `data-model.md` mục 4) trong `tests/wait-timers.test.cjs`
- [X] T013 [P] [US3] Bổ sung unit test cho `Petal Blessed` (bỏ Totem, dùng `Moth Shrine` 1.35× + `Blossom Hourglass` 1.35× + `Flood`), `Greenhouse Guru` (`Totem` + `Tortoise Shrine` + `Harvest/Orchard Hourglass` + `Greenhouse Glow`), và `Grease Lightning` (`Stag Shrine` + `Golden Shrine` + `Flood`) trong `tests/power-skills.test.cjs`

**Checkpoint**: Toàn bộ 3 User Story đã hoàn tất và kiểm thử độc lập thành công.

---

## Phase 6: Polish & Full Release Verification

**Purpose**: Đóng gói bản phát hành mới (`1.5.51`) và xác nhận toàn bộ 100% bài kiểm thử PASS không hồi quy.

- [X] T014 Chạy `node scripts/build.js --version 1.5.51 --verify` để đồng bộ phiên bản vào `src/meta.js`, `src/ui/panel-markup.js`, `sunflower_land_auto_farmer.js`, kiểm tra cú pháp `node --check` và xác nhận 100% unit test trong `tests/*.test.cjs` PASS

---

## Dependencies & Execution Order

- **Phase 1 (T001)** → **Phase 2 (T002)** → chặn tất cả US1, US2, US3.
- **US1 (T003–T006)**, **US2 (T007–T009)**, **US3 (T010–T013)**:
  - Trong `src/core/game-bridge.js`, thực hiện tuần tự `T002 → T003 → T007`.
  - Các file khác (`src/modules/hen-house.js`, `src/modules/flowers.js`, `src/modules/power-skills.js`) có thể triển khai song song ngay sau `T002`.
  - Các file test (`tests/boost-windows.test.cjs`, `tests/hen-feed-mix.test.cjs`, `tests/wait-timers.test.cjs`, `tests/power-skills.test.cjs`) chạy song song sau khi tác vụ code tương ứng hoàn tất.
- **Phase 6 (T014)**: Chạy sau cùng khi toàn bộ T001–T013 đã hoàn thành.

## Implementation Strategy

- **MVP First**: Hoàn thành `T001–T006` (US1) để sửa ngay sai lệch thời hạn `BOOST_EXPIRY_MS` và hỗ trợ `Golden Shrine`.
- **Incremental Delivery**: Nối tiếp US2 (`T007–T009`) cho thời tiết Flood/Sun Shower và US3 (`T010–T013`) cho thú + Power Skills, kết thúc bằng `T014` (`node scripts/build.js --version 1.5.51 --verify`).
