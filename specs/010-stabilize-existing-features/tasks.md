---

description: "Task list for Sửa lỗi & Ổn định chức năng hiện có (010-stabilize-existing-features)"
---

# Tasks: Sửa lỗi & Ổn định chức năng hiện có

**Input**: Design documents from `/specs/010-stabilize-existing-features/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/stabilize-existing-features.md`, `quickstart.md`

**Tests**: Bổ sung và cập nhật unit tests thuần Node (`tests/*.test.cjs`) theo yêu cầu kiểm thử hồi quy của đặc tả và Hiến pháp dự án.

**Organization**: Tasks được nhóm theo từng User Story để có thể triển khai và kiểm thử độc lập, tuân thủ thứ tự phụ thuộc `MANIFEST` và ma trận slice trong `contracts/stabilize-existing-features.md`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa hoàn tất)
- **[Story]**: User Story tương ứng (`[US1]`..`[US5]`; không gắn ở Setup / Foundational / Polish)
- Mọi task đều chỉ rõ đường dẫn file thực tế

## Path Conventions

- Mã nguồn mô-đun: `src/core/`, `src/ui/`, `src/modules/`, `src/data/`
- Script đóng gói: `scripts/build.js` → `sunflower_land_auto_farmer.js` (không sửa tay file xuất)
- Kiểm thử đơn vị: `tests/*.test.cjs`

---

## Phase 1: Setup (Shared Verification Baseline)

**Purpose**: Xác nhận trạng thái baseline sạch và đối chiếu ranh giới slice trước khi chỉnh sửa mã nguồn.

- [X] T001 Chạy `node scripts/build.js --verify` xác nhận baseline `v1.5.54` (284/284 PASS) và đối chiếu ma trận ranh giới slice trong `specs/010-stabilize-existing-features/contracts/stabilize-existing-features.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Cài đặt helper nền tảng dùng chung cho nhiều User Story trước khi sửa các module phụ thuộc.

**⚠️ CRITICAL**: Hoàn tất `T002` trước khi triển khai các task gọi `hasBuiltCollectible` ở Phase 4.

- [X] T002 Cài đặt helper dùng chung `hasBuiltCollectible(game, name, now = Date.now())` (theo `data-model.md`: `PlacedCollectible.coordinates`, `PlacedCollectible.readyAt`, `PlacedCollectible.used`) ngay sau `collectibleSurfaces(game)` và trước `function phaserPlotWeatherLocked(` trong `src/core/game-bridge.js`

**Checkpoint**: Foundation ready — các User Story có thể bắt đầu triển khai song song theo phân chia file.

---

## Phase 3: User Story 1 - Vận hành phiên chạy, lưu thiết lập và tự làm mới trang an toàn (Priority: P1) 🎯 MVP

**Goal**: Tôn trọng trạng thái Tắt qua tải lại trang (`RUN_STATE_KEY`), cho phép xóa trắng `gift-target-farm`, bổ sung đủ check cho nút `#start` & chấm trạng thái tab (`social` + `settings`), chặn `checkAutoReload()` cắt ngang tác vụ đang chạy, khóa `tickPetWake()` khi tắt Pet House / `pet-wake`, và dọn sạch bộ đếm lỗi / `rewardBoxSkippedIds`.

**Independent Test**: Chạy `node --test tests/ui-settings.test.cjs tests/pet-house.test.cjs` sau khi build xác nhận toàn bộ kịch bản US1 PASS độc lập.

### Implementation & Tests for User Story 1

- [X] T003 [P] [US1] Bổ sung nhánh riêng cho `gift-target-farm` trong `saveSettings()` kèm chuẩn hóa giá trị lỗi ở sự kiện `change` (theo `data-model.md`: `UserSettings.controls["gift-target-farm"]`) và cập nhật `syncPanelTabDots()` (thêm `auto-gift-claim` ở tab `social`, thêm `auto-daily-reward`, `auto-reward-box`, `auto-giant-fruit` ở tab `settings`) trong `src/ui/panel-controls.js`
- [X] T004 [P] [US1] Bổ sung `hasActiveBlockingTask()` (đặt ngay trên `checkAutoReload()`, kiểm tra đủ 23 biến task/trạng thái với `typeof` guard), gọi trong `checkAutoReload()`, và đặt lại `tick._errCount = 0`, `giftClaimFailCount = 0` trong `stop()` tại `src/core/runtime.js`
- [X] T005 [P] [US1] Thêm guard đầu hàm `tickPetWake()` xóa `petWakePending = null` và trả về `false` ngay khi `(typeof enabled !== "undefined" && !enabled.pet) || !uiEl("pet-wake")?.checked` trong `src/modules/pets.js`
- [X] T006 [P] [US1] Đọc `RUN_STATE_KEY` ở khối auto-start (theo `data-model.md`: `RunState.value`; nếu `"0"` thì không gọi `startWhenReady()` và gọi `log("Đang tắt.")`), bổ sung 9 checkbox mới trong handler `#start`, và thêm `rewardBoxSkippedIds` vào mảng `maps` của `pruneExpiredMaps` trong `src/core/loop.js`
- [X] T007 [P] [US1] Bổ sung unit test cho `gift-target-farm` xóa trắng/chuỗi lỗi, `syncPanelTabDots()` (`social` + `settings`), `#start` với 9 tùy chọn mới, `RUN_STATE_KEY === "0"` vs `"1"`/`null`, `hasActiveBlockingTask()` / `checkAutoReload()`, `stop()` reset counters và `pruneExpiredMaps` (`rewardBoxSkippedIds`) trong `tests/ui-settings.test.cjs`
- [X] T008 [P] [US1] Bổ sung unit test cho `tickPetWake()` trả `false` và xóa `petWakePending` khi `enabled.pet === false` hoặc `pet-wake` tắt trong `tests/pet-house.test.cjs`

**Checkpoint**: User Story 1 hoàn chỉnh và kiểm thử độc lập (MVP!).

---

## Phase 4: User Story 2 - Kích hoạt Power Skills đúng điều kiện & nhận diện vật phẩm bổ trợ trên mọi khu vực (Priority: P1)

**Goal**: Sửa 3 DOM ID sai trong `tickPower` (`Salt Surge`, `Barnyard Rouse`, `Petal Blessed`) và thống nhất toàn bộ kiểm tra Collectible qua `hasBuiltCollectible` trên đảo chính, trong nhà và các tầng nội thất.

**Independent Test**: Chạy `node --test tests/power-skills.test.cjs tests/boost-windows.test.cjs tests/tool-buy.test.cjs tests/social.test.cjs` sau khi build xác nhận 3 Power Skills chờ đúng điều kiện và `hasBuiltCollectible` nhận diện đúng trên mọi surface.

### Implementation & Tests for User Story 2

- [X] T009 [P] [US2] Sửa 3 DOM ID trong `tickPower` (`auto-salt-node` kèm kiểm tra `Ascended Idol`, `auto-hen` chỉ chờ gà đang thức trong `game.henHouse?.animals`, `auto-flower` kèm `auto-plant-flower`/`auto-harvest-flower`) và thay kiểm tra `Apprentice Beaver` / `Foreman Beaver` trong `treeRecoveryFullSeconds` bằng `hasBuiltCollectible` (kèm fallback slice, theo `data-model.md`: `PlacedCollectible.coordinates`, `PlacedCollectible.readyAt`, `PlacedCollectible.used`) trong `src/modules/power-skills.js`
- [X] T010 [P] [US2] Thay kiểm tra `Ascended Idol` trong `tickSaltNode` bằng `hasBuiltCollectible` (kèm fallback slice, theo `data-model.md`: `PlacedCollectible.coordinates`, `PlacedCollectible.readyAt`, `PlacedCollectible.used`) trong `src/modules/salt-and-compost.js`
- [X] T011 [P] [US2] Thay kiểm tra `Foreman Beaver` trong `minToolRequired` và hàm `built()` trong `seedBuyPrice` bằng `hasBuiltCollectible` (kèm fallback slice, theo `data-model.md`: `PlacedCollectible.coordinates`, `PlacedCollectible.readyAt`, `PlacedCollectible.used`) trong `src/modules/tools-and-seeds.js`
- [X] T012 [P] [US2] Thay kiểm tra `Big Orange` / `Big Apple` / `Big Banana` trong `tickGiantFruit` bằng `hasBuiltCollectible` (kèm fallback slice, theo `data-model.md`: `PlacedCollectible.coordinates`, `PlacedCollectible.readyAt`, `PlacedCollectible.used`) trong `src/modules/social-and-giant-fruit.js`
- [X] T013 [P] [US2] Thống nhất `hasBuilt` cục bộ trong `src/modules/scan.js` và `henHasCollectible` trong `src/modules/hen-house.js` theo `hasBuiltCollectible` (kèm fallback lọc `coordinates && readyAt <= now && !used`)
- [X] T014 [P] [US2] Cập nhật toggle cũ `"salt-nodes"` → `"auto-salt-node"` và bổ sung unit test cho `Salt Surge` (cả `Salt Rake` lẫn `Ascended Idol`), `Barnyard Rouse` (chờ gà `Hen House`, không kẹt bởi `Barn`) và `Petal Blessed` trong `tests/power-skills.test.cjs`
- [X] T015 [P] [US2] Bổ sung unit test cho `hasBuiltCollectible` (đảo chính, `home.collectibles`, `interior.*.collectibles`, loại bỏ `readyAt > now` và `used: true`) trong `tests/boost-windows.test.cjs`, `tests/tool-buy.test.cjs` và `tests/social.test.cjs`

**Checkpoint**: User Stories 1 và 2 đều hoạt động và kiểm thử độc lập.

---

## Phase 5: User Story 3 - Xử lý Aging Rack & Spice Rack nhanh, ổn định và không kẹt hộp thoại (Priority: P1)

**Goal**: Chuyển `Aging Rack` và `Spice Rack` trong `tickSalt` sang ưu tiên Direct Dispatch (`agingRack.started`, `agingRack.collected`, `spiceRack.started`, `spiceRack.collected`) kèm kiểm tra lượng `Salt` thực tế (`AGING_FISH_BASE_XP` + `agingSaltCost`), bắt lỗi `try/catch` tạm hoãn tức thời, trừ đúng quota và giữ DOM fallback.

**Independent Test**: Chạy `node --test tests/salt-aging.test.cjs tests/salt-work.test.cjs` sau khi build xác nhận Direct Dispatch, công thức Salt (`Ager` + `Surfer Hair`), error defer, trừ quota và DOM fallback đều PASS.

### Implementation & Tests for User Story 3

- [X] T016 [US3] Bổ sung bảng 38 loài cá `AGING_FISH_BASE_XP` và `agingSaltCost(fish, game)` (theo `data-model.md`: `AgingShedDirectJob.AGING_FISH_BASE_XP`, `AgingShedDirectJob.agingSaltCost`) vào giữa `function saltWork(` và `function tickSalt(`, đồng thời cập nhật `saltCanStartJob` nhánh `aging` kiểm tra `Salt >= agingSaltCost(recipe, game)` trong `src/modules/salt-and-compost.js` (phụ thuộc T010)
- [X] T017 [US3] Nâng cấp `tickSalt` ưu tiên Direct Dispatch (`stage: "direct"`) cho `agingRack.started`, `agingRack.collected`, `spiceRack.started`, `spiceRack.collected` (theo `data-model.md`: `AgingShedDirectJob.action`, `AgingShedDirectJob.rack`, `AgingShedDirectJob.jobId`, `AgingShedDirectJob.deliveryItem`), bọc `try/catch` tạm hoãn tức thời qua `saltDeferUntil` và cập nhật `agingRackCap` khi lỗi slot, xác nhận state, trừ đúng hạn mức `salt-fish-amount-*` / `refined-salt-amount`, và giữ luồng mở modal DOM làm dự phòng trong `src/modules/salt-and-compost.js` (phụ thuộc T016)
- [X] T018 [P] [US3] Cập nhật kỳ vọng Tuna + `Ager 2` = `36` Salt, thêm test `Surfer Hair` giảm 50% Salt và test Direct Dispatch kèm `try/catch` error defer trong `tests/salt-aging.test.cjs`
- [X] T019 [P] [US3] Bổ sung unit test Direct Dispatch cho `agingRack.started` / `agingRack.collected` / `spiceRack.started` / `spiceRack.collected` kèm trừ quota `salt-fish-amount-*` / `refined-salt-amount` và giữ nguyên DOM fallback trong `tests/salt-work.test.cjs`

**Checkpoint**: Toàn bộ 3 User Story mức P1 (US1, US2, US3) hoàn chỉnh và kiểm thử độc lập.

---

## Phase 6: User Story 4 - Hỗ trợ chính xác cây sự kiện Saltwort & Crystal Leaf (Priority: P2)

**Goal**: Chặn fallback 60 giây cho `Saltwort` (12h) và `Crystal Leaf` (24h), bổ sung giá bán Betty `50` xu cho `Crystal Leaf`, thêm quy tắc `SEED_BUY_RULES` (`baseStock = 0` chống auto-buy hạt retired) và hiển thị/chọn được trong `seasonalCropSeeds` khi người chơi đang có hạt trong kho.

**Independent Test**: Chạy `node --test tests/boost-windows.test.cjs tests/delivery.test.cjs tests/seed-buy-queue.test.cjs` sau khi build xác nhận thời gian chín, giá Betty, `canBuySeed === false` và hiển thị hạt tồn kho đều PASS.

### Implementation & Tests for User Story 4

- [X] T020 [P] [US4] Thêm `Saltwort: 43200` và `"Crystal Leaf": 86400` vào `CROP_GROW_SECONDS` (theo `data-model.md`: `EventCrop.CROP_GROW_SECONDS`) trong `src/core/game-bridge.js`
- [X] T021 [P] [US4] Thêm `"Crystal Leaf": 50` vào `DELIVERY_BETTY_SELL_PRICES` (theo `data-model.md`: `EventCrop.DELIVERY_BETTY_SELL_PRICES`) trong `src/modules/delivery.js`
- [X] T022 [P] [US4] Thêm `"Saltwort Seed"` và `"Crystal Leaf Seed"` vào `SEED_BUY_RULES` (theo `data-model.md`: `EventCrop.SEED_BUY_RULES`) trong `src/modules/tools-and-seeds.js`
- [X] T023 [P] [US4] Cập nhật `seasonalCropSeeds(season, game)` nối thêm `Saltwort Seed` và `Crystal Leaf Seed` khi `Number(game?.inventory?.[seed] ?? 0) >= 1` (theo `data-model.md`: `EventCrop.seasonalCropSeeds`) trong `src/core/state.js`
- [X] T024 [P] [US4] Bổ sung unit test `phaserCropReady` cho `Saltwort` (12h) và `Crystal Leaf` (24h) trong `tests/boost-windows.test.cjs`, test `DELIVERY_BETTY_SELL_PRICES["Crystal Leaf"] === 50` trong `tests/delivery.test.cjs`, và cập nhật test hạt sự kiện (`canBuySeed === false`, `seasonalCropSeeds` ẩn khi kho `0` và hiện khi kho `>= 1`) trong `tests/seed-buy-queue.test.cjs`

**Checkpoint**: User Story 4 hoàn chỉnh và kiểm thử độc lập.

---

## Phase 7: User Story 5 - Hỗ trợ kiểm thử trên môi trường phát triển cục bộ (Priority: P3)

**Goal**: Cho phép đóng gói bản chạy thử cục bộ trên `http://localhost:3000/*` qua cờ CLI `--dev` mà vẫn giữ bản phát hành tiêu chuẩn chỉ khớp `https://sunflower-land.com/*`.

**Independent Test**: Chạy `node scripts/build.js --dev` xác nhận có `@match http://localhost:3000/*`, sau đó chạy `node scripts/build.js --verify` xác nhận bản phát hành chuẩn không chứa `localhost:3000`.

### Implementation for User Story 5

- [X] T025 [US5] Thêm cờ CLI `--dev` vào `parseArgs()` và `build()` trong `scripts/build.js` để chèn `// @match        http://localhost:3000/*` ngay sau dòng `@match https://sunflower-land.com/*` khi build dev, giữ nguyên bản build chuẩn chỉ match `https://sunflower-land.com/*`

**Checkpoint**: Toàn bộ 5 User Story đã hoàn chỉnh.

---

## Phase 8: Polish & Cross-Cutting Verification

**Purpose**: Đóng gói phiên bản mới, chạy toàn bộ cổng kiểm thử tự động và xác minh cuối cùng theo `quickstart.md`.

- [X] T026 Tăng phiên bản lên `1.5.55` và chạy `node scripts/build.js --version 1.5.55 --verify` xác nhận `node --check sunflower_land_auto_farmer.js` PASS và 100% unit tests trong `tests/*.test.cjs` PASS
- [X] T027 Chạy xác minh theo `specs/010-stabilize-existing-features/quickstart.md` (kiểm tra `node scripts/build.js --dev` sinh `@match http://localhost:3000/*`, khôi phục bản chuẩn bằng `node scripts/build.js --verify`, và xác nhận `git diff --name-only` không sửa `src/captcha/solver.js`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Không phụ thuộc — chạy đầu tiên (`T001`).
- **Phase 2 (Foundational)**: Phụ thuộc Phase 1 (`T002` cài `hasBuiltCollectible` trong `src/core/game-bridge.js`) — chặn Phase 4 và `T020`.
- **Phase 3 (US1)**, **Phase 4 (US2)**, **Phase 6 (US4)**, **Phase 7 (US5)**: Bắt đầu được ngay sau Phase 2.
- **Phase 5 (US3)**: `T016` → `T017` chạy tuần tự sau `T010` vì cùng sửa `src/modules/salt-and-compost.js`.
- **Phase 8 (Polish)**: Chạy sau khi hoàn tất toàn bộ Phase 3–7 (`T026` → `T027`).

### Same-File Ordering Notes

- `src/core/game-bridge.js`: `T002` (Foundational) → `T020` (US4).
- `src/modules/salt-and-compost.js`: `T010` (US2) → `T016` (US3) → `T017` (US3).
- `src/modules/tools-and-seeds.js`: `T011` (US2) và `T022` (US4) sửa 2 khu vực tách biệt (`minToolRequired`/`seedBuyPrice` vs `SEED_BUY_RULES`).
- `tests/boost-windows.test.cjs`: `T015` (US2) và `T024` (US4) bổ sung 2 block test độc lập.

---

## Parallel Examples

### Parallel Example: User Story 1 (Phase 3)

```text
T003 [P] [US1] src/ui/panel-controls.js
T004 [P] [US1] src/core/runtime.js
T005 [P] [US1] src/modules/pets.js
T006 [P] [US1] src/core/loop.js
```

### Parallel Example: User Story 2 (Phase 4)

```text
T009 [P] [US2] src/modules/power-skills.js
T010 [P] [US2] src/modules/salt-and-compost.js
T011 [P] [US2] src/modules/tools-and-seeds.js
T012 [P] [US2] src/modules/social-and-giant-fruit.js
T013 [P] [US2] src/modules/scan.js + src/modules/hen-house.js
```

### Parallel Example: User Story 4 (Phase 6)

```text
T020 [P] [US4] src/core/game-bridge.js
T021 [P] [US4] src/modules/delivery.js
T022 [P] [US4] src/modules/tools-and-seeds.js
T023 [P] [US4] src/core/state.js
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Hoàn tất Phase 1 (`T001`) + Phase 2 (`T002`).
2. Hoàn tất Phase 3 (`T003`–`T008`).
3. Chạy `node scripts/build.js --verify` để xác nhận toàn bộ vòng đời phiên chạy, lưu `gift-target-farm`, nút `#start`, chấm tab, `checkAutoReload` và `tickPetWake` hoạt động ổn định.

### Incremental Delivery

1. Setup + Foundational (`T001`–`T002`).
2. US1 (`T003`–`T008`) → kiểm chứng MVP.
3. US2 (`T009`–`T015`) → kiểm chứng Power Skills & Collectible thống nhất.
4. US3 (`T016`–`T019`) → kiểm chứng Direct Dispatch `Aging Rack` / `Spice Rack`.
5. US4 (`T020`–`T024`) → kiểm chứng `Saltwort` & `Crystal Leaf`.
6. US5 (`T025`) + Polish (`T026`–`T027`) → đóng gói `v1.5.55` và kiểm chứng toàn diện.
