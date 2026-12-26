# Tasks: Đồng bộ cơ chế Weather nhiều ngày, Tornado khóa công trình, Pet Food Rebalance & Cooking Boost Windows

**Input**: Design documents from `/specs/009-sync-upstream-mechanics/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/sync-upstream-mechanics.md`, `quickstart.md`

**Tests**: Unit tests hồi quy được yêu cầu theo `spec.md` (`SC-006`) và `Constitution VI`.

**Organization**: Tác vụ được nhóm theo từng User Story (`US1` → `US4`) để triển khai và kiểm thử độc lập từng lát cắt.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác tệp nguồn, không phụ thuộc tác vụ chưa xong)
- **[Story]**: Nhãn User Story tương ứng (`[US1]`, `[US2]`, `[US3]`, `[US4]`) — chỉ gắn trong các phase User Story
- Mọi tác vụ đều chỉ rõ đường dẫn tệp mục tiêu và trích dẫn trực tiếp `data-model.md` (`Entity.field`)

## Path Conventions

- Mã nguồn mô-đun: `src/core/`, `src/data/`, `src/modules/`
- Kiểm thử tự động: `tests/*.test.cjs`
- Đầu ra userscript (sinh qua bundler, KHÔNG sửa tay): `sunflower_land_auto_farmer.js`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Xác nhận trạng thái nền sạch trước khi chỉnh sửa mã nguồn.

- [X] T001 Chạy lệnh đóng gói & kiểm thử nền `node scripts/build.js --verify` để xác nhận 277/277 unit test hiện có đạt PASS trước khi sửa `src/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Xây dựng bộ hàm thuần xác định đợt thời tiết nhiều ngày & lớp bảo vệ (Season Guardian + Weather Item `usedUntil`) dùng chung cho cả `US1` và `US2`.

**⚠️ CRITICAL**: Phải hoàn tất trước khi triển khai `US1` và `US2`.

- [X] T002 Bổ sung `WEATHER_GUARDIANS`, `WEATHER_THREAT_ITEMS`, `weatherSeasonAt`, `weatherGuardianOutAt`, `weatherIsCoveredByGuardian`, `weatherItemUsedUntil`, và `weatherUnprotectedThreat` vào `src/core/game-bridge.js` đặt chặt chẽ **trước** `function phaserPlotWeatherLocked(` (bảo toàn ranh giới slice `boostBody` theo `contracts/sync-upstream-mechanics.md §1`), áp dụng đúng quy tắc từ `data-model.md §1` (`WeatherForecastEvent.forecast[]`, `WeatherProtectionState.guardian`, `WeatherProtectionState.weatherItem`), đồng thời nâng cấp `weatherFloodWindows` trong `src/core/game-bridge.js` để kiểm tra lớp bảo vệ theo từng đợt `flood`

**Checkpoint**: Bộ helper Weather & Protection đã sẵn sàng — có thể triển khai `US1`, `US2`, `US3`, `US4`.

---

## Phase 3: User Story 1 - Tránh thao tác lên ô đất bị đóng băng trong đợt Great Freeze kéo dài nhiều ngày (Priority: P1) 🎯 MVP

**Goal**: Bỏ qua chính xác các ô đất thuộc `greatFreeze.plotIds` trong suốt đợt Great Freeze 2–3 ngày khi không được bảo vệ, và mở lại khi có `Winter Guardian` đặt trước `startAt` hoặc `Thaw Stone` còn hiệu lực.

**Independent Test**: Truyền trạng thái trang trại đang ở giờ thứ 36 (> 24h) của đợt Great Freeze vào `phaserPlotWeatherLocked` trong `tests/boost-windows.test.cjs`, xác nhận ô trong `plotIds` trả `true` khi không bảo vệ / `Thaw Stone` đã tiêu hao / `Winter Guardian` đặt sau `startAt`, và trả `false` khi có `Winter Guardian` đặt trước `startAt` hoặc `Thaw Stone` hợp lệ.

### Implementation & Tests for User Story 1

- [X] T003 [US1] Cập nhật `phaserPlotWeatherLocked` trong `src/core/game-bridge.js` để đánh giá đợt `greatFreeze` nhiều ngày qua `weatherUnprotectedThreat` theo `contracts/sync-upstream-mechanics.md §1` và `data-model.md §1` (`WeatherForecastEvent.greatFreeze`, `WeatherProtectionState.guardian`, `WeatherProtectionState.weatherItem`), giữ nguyên nhánh dự phòng `game.calendar` cũ
- [X] T004 [P] [US1] Bổ sung unit tests hồi quy cho Great Freeze kéo dài > 24 giờ, `Winter Guardian` (`placedAt <= startAt` so với đặt muộn sau `startAt`), `Thaw Stone` còn hiệu lực so với đã có `usedUntil` cũ, đặt giữa đợt và `weatherFloodWindows` trong `tests/boost-windows.test.cjs`

**Checkpoint**: User Story 1 (MVP) hoạt động và kiểm thử độc lập hoàn chỉnh.

---

## Phase 4: User Story 2 - Tự động bỏ qua công trình sản xuất bị Tornado khóa trong suốt đợt bão (Priority: P1)

**Goal**: Chặn an toàn toàn bộ 12 công trình sản xuất (`Crafting Box`, 6 nhà Cooking, 3 Composter, `Aging Shed`, `Hen House`) khi bị đợt Tornado 2–3 ngày không được bảo vệ chọn khóa, hiển thị trạng thái tiếng Việt rõ ràng và mở lại ngay khi có `Autumn Guardian` / `Balk` hoặc hết bão.

**Independent Test**: Chạy các ca test Tornado ngày thứ 2–3 (> 24h) trên `isBuildingTornadoDisabled` cùng từng module (`crafting-box.test.cjs`, `cooking.test.cjs`, `hen-cure.test.cjs`, `salt-work.test.cjs`), xác nhận 0 lệnh mở modal/dispatch lỗi được gửi và trạng thái tiếng Việt hiển thị đúng quy định.

### Implementation & Tests for User Story 2

- [X] T005 [US2] Cài đặt `isBuildingTornadoDisabled(game, name, id, now)` trong `src/core/game-bridge.js` đặt chặt chẽ **trước** `function phaserPlotWeatherLocked(` theo `contracts/sync-upstream-mechanics.md §1`, áp dụng đầy đủ `data-model.md §1–§2` (`WeatherForecastEvent.tornado`, `TornadoBuildingDisablePick.name`, `TornadoBuildingDisablePick.id`, `TornadoBuildingDisablePick.disabled`) và nhánh dự phòng `game.calendar.tornado` cũ
- [X] T006 [P] [US2] Cập nhật `isCraftingBoxDisabled` trong `src/modules/crafting-box.js` ủy quyền cho `isBuildingTornadoDisabled` theo `contracts/sync-upstream-mechanics.md §4` và `data-model.md §5` (`ModuleTornadoStatusDisplay`)
- [X] T007 [P] [US2] Tích hợp lớp chặn `isBuildingTornadoDisabled` (bọc kiểm tra `typeof`) vào `tickCooking` trong `src/modules/cooking.js` cho đủ 6 công trình (`Fire Pit`, `Kitchen`, `Bakery`, `Deli`, `Smoothie Shack`, `Fish Market`) kèm chọn bản sao khả dụng khi có nhiều bản sao theo `contracts/sync-upstream-mechanics.md §3` và `data-model.md §5` (`ModuleTornadoStatusDisplay`)
- [X] T008 [P] [US2] Tích hợp lớp chặn `isBuildingTornadoDisabled` (bọc kiểm tra `typeof`) vào `tickComposter` (`Compost Bin`, `Turbo Composter`, `Premium Composter`) và `tickSalt` (`Aging Shed`) trong `src/modules/salt-and-compost.js` theo `contracts/sync-upstream-mechanics.md §4` và `data-model.md §5` (`ModuleTornadoStatusDisplay`)
- [X] T009 [P] [US2] Tích hợp lớp chặn `isBuildingTornadoDisabled` (bọc kiểm tra `typeof`) vào `henSchedule` và `tickHen` (`Hen House`) trong `src/modules/hen-house.js` theo `contracts/sync-upstream-mechanics.md §4` và `data-model.md §5` (`ModuleTornadoStatusDisplay`)
- [X] T010 [P] [US2] Bổ sung unit tests hồi quy cho Tornado 2–3 ngày, bảo vệ bằng `Autumn Guardian`/`Balk`, công trình nhiều bản sao và lớp chặn Tornado trên từng module trong `tests/crafting-box.test.cjs`, `tests/hen-cure.test.cjs`, và `tests/salt-work.test.cjs`

**Checkpoint**: User Stories 1 và 2 đều hoạt động và kiểm thử độc lập hoàn chỉnh.

---

## Phase 5: User Story 3 - Nhận diện đủ món ăn thú cưng mới & sắp xếp ưu tiên theo XP thực tế từng món (Priority: P2)

**Goal**: Bổ sung 3 món Hard Truffle bị thiếu (`Ember-Roasted Truffle Potatoes`, `Truffle Cake`, `Creamy Truffle Risotto`) và bảng XP thực tế 67 món ăn thú cưng để tie-break thứ tự cho ăn theo XP trong cùng nhóm độ khó.

**Independent Test**: Chạy `tests/pet-house.test.cjs` xác nhận đủ 67 món (gồm 3 món Truffle ở `PET_REQUESTS.hard` và `PET_ALL_FOODS`), `petFilteredRequests` nhận diện đúng nhóm Hard, và `petSortFoods` sắp xếp đúng chiều XP tăng dần (`easy`) / giảm dần (`hard`) trong cùng tier.

### Implementation & Tests for User Story 3

- [X] T011 [P] [US3] Khai báo `PET_REQUEST_FOOD_XP` (đủ 67 món gồm `Ember-Roasted Truffle Potatoes`, `Truffle Cake`, `Creamy Truffle Risotto`), suy ra `PET_REQUESTS` và khai báo `PET_FOOD_XP` trong `src/data/game-data.js` đặt chặt chẽ giữa `const COOKING_BUILDINGS =` và `const FLOWER_COMMON_SEEDS =` theo `contracts/sync-upstream-mechanics.md §2` và `data-model.md §3` (`PetRequestFoodXP.easy`, `PetRequestFoodXP.medium`, `PetRequestFoodXP.hard`, `PetRequestFoodXP.PET_REQUESTS`, `PetRequestFoodXP.PET_FOOD_XP`)
- [X] T012 [US3] Cập nhật `petSortFoods(foods, order)` trong `src/modules/pets.js` để tie-break trong cùng nhóm độ khó bằng `PET_FOOD_XP` (`easy` tăng dần, `hard` giảm dần) theo `contracts/sync-upstream-mechanics.md §2`
- [X] T013 [P] [US3] Bổ sung unit tests hồi quy cho 3 món Hard Truffle mới (`PET_REQUESTS.hard`, `PET_ALL_FOODS`, `petFilteredRequests`) và sắp xếp `petSortFoods` tie-break theo XP ở cả 2 chế độ `easy`/`hard` trong `tests/pet-house.test.cjs`

**Checkpoint**: User Story 3 hoạt động và kiểm thử độc lập hoàn chỉnh.

---

## Phase 6: User Story 4 - Nhận diện đúng mốc hoàn thành hàng đợi nấu ăn khi có buff tốc độ đặt trực tiếp (Priority: P2)

**Goal**: Tính chính xác mốc hoàn thành nối tiếp của hàng đợi 1–4 món trên 5 nhà bếp theo `Super Totem`/`Time Warp Totem`, `Gourmet Hourglass`, `Legendary Shrine`, `Boar Shrine`/`Golden Shrine` và bình dầu nấu ăn kể cả khi modal bếp chưa mở; giữ nguyên mốc lưu sẵn cho `Fish Market`.

**Independent Test**: Chạy `tests/cooking.test.cjs` với hàng đợi nối tiếp 1–4 món không mount modal DOM kèm các tổ hợp buff đặt giữa chừng (bao gồm `Golden Shrine`, `Boar Shrine`, `Gourmet Hourglass`, `Legendary Shrine`, 2 Totem không chồng đôi, bình dầu `oilSettledAt` work-burn & clock-burn, và `Fish Market`), xác nhận `cookingHasReady`, `cookingWaitingUntil`, `cookingQueueFull` khớp mốc thực tế của game.

### Implementation & Tests for User Story 4

- [X] T014 [US4] Cài đặt `COOKING_OIL_RATE`, `COOKING_OIL_CLOCK_RATE` và `cookingQueueReadyAts(building, game, buildingName)` ngay sau `buildingJobs` (trước `cookingHasReady`, giữ nguyên vẹn khoảng `cookingCapacity`..`cookingQueueFull`) và tích hợp vào `cookingHasReady`, `cookingWaitingUntil`, `cookingQueueFull`, `tickCooking` trong `src/modules/cooking.js` theo `contracts/sync-upstream-mechanics.md §3` và `data-model.md §4` (`CookingQueueJob.COOKING_BOOST_SPEED`, `CookingOilLedger.COOKING_OIL_RATE`, `CookingOilLedger.COOKING_OIL_CLOCK_RATE`, `CookingQueueJob.startedAt`, `CookingQueueJob.baseDurationMs`, `CookingQueueJob.oilBoost`, `CookingQueueJob.oilRate`, `CookingQueueJob.FishMarket`)
- [X] T015 [P] [US4] Bổ sung unit tests hồi quy cho `cookingQueueReadyAts` (đặt `Golden Shrine`/`Boar Shrine`/`Gourmet Hourglass`/`Legendary Shrine`/`Totem` giữa chừng, không chồng đôi 2 Totem & `Boar Shrine`+`Golden Shrine`, hàng đợi VIP 4 ô nối tiếp, bình dầu `oilSettledAt` work-burn & clock-burn, `Fish Market` passthrough) và lớp chặn Tornado của `tickCooking` trong `tests/cooking.test.cjs`

**Checkpoint**: Toàn bộ 4 User Stories hoạt động và kiểm thử độc lập hoàn chỉnh.

---

## Phase 7: Polish & Cross-Cutting Verification

**Purpose**: Đóng gói phiên bản mới và kiểm chứng toàn diện theo `quickstart.md` và `Constitution VI`.

- [X] T016 Đóng gói phiên bản `1.5.54` và chạy kiểm chứng đầy đủ bằng `node scripts/build.js --version 1.5.54 --verify` (kiểm tra `node --check sunflower_land_auto_farmer.js`, 100% unit test trên toàn bộ 33 file `tests/*.test.cjs` gồm `tests/ui-settings.test.cjs` tương thích ngược backup, và đối chiếu toàn bộ kịch bản trong `specs/009-sync-upstream-mechanics/quickstart.md`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup — `T001`)**: Chạy đầu tiên để xác nhận nền sạch.
- **Phase 2 (Foundational — `T002`)**: Phụ thuộc `T001`; BLOCK `US1` (`T003`) và `US2` (`T005`).
- **Phase 3 (`US1` — `T003`..`T004`)**: Phụ thuộc `T002`.
- **Phase 4 (`US2` — `T005`..`T010`)**: `T005` phụ thuộc `T002`; sau khi xong `T005`, các tác vụ `T006`, `T007`, `T008`, `T009`, `T010` chạy song song được trên các tệp khác nhau.
- **Phase 5 (`US3` — `T011`..`T013`)**: Độc lập hoàn toàn với `US1`/`US2` (chỉ cần `T012` sau `T011` để dùng `PET_FOOD_XP`).
- **Phase 6 (`US4` — `T014`..`T015`)**: Chạm chung `src/modules/cooking.js` với `T007` nên thực hiện tuần tự sau `T007` để tránh xung đột sửa cùng tệp.
- **Phase 7 (Polish — `T016`)**: Chạy cuối cùng sau khi toàn bộ `T001`..`T015` hoàn tất.

### Parallel Opportunities

```text
# Sau T005 (isBuildingTornadoDisabled), chạy song song 4 module + dữ liệu Pet:
- T006 [US2] src/modules/crafting-box.js
- T007 [US2] src/modules/cooking.js
- T008 [US2] src/modules/salt-and-compost.js
- T009 [US2] src/modules/hen-house.js
- T011 [US3] src/data/game-data.js

# Sau khi hoàn tất các sửa đổi src/, chạy song song viết test trên các file test độc lập:
- T004 [US1] tests/boost-windows.test.cjs
- T010 [US2] tests/crafting-box.test.cjs, tests/hen-cure.test.cjs, tests/salt-work.test.cjs
- T013 [US3] tests/pet-house.test.cjs
- T015 [US4] tests/cooking.test.cjs
```

---

## Implementation Strategy

- **MVP First**: Hoàn thành `Phase 1 → Phase 2 → Phase 3 (US1)` để bảo vệ ngay các ô đất trong đợt Great Freeze nhiều ngày.
- **Incremental Delivery**: Nối tiếp `Phase 4 (US2)` (chặn Tornado 12 công trình) → `Phase 5 (US3)` (Pet Food Rebalance) → `Phase 6 (US4)` (Cooking Queue Boost Windows) → `Phase 7` (đóng gói `v1.5.54` và chạy `node scripts/build.js --version 1.5.54 --verify`).
