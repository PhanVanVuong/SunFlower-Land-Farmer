---

description: "Task list for 007-fix-hen-care-schedule"
---

# Tasks: Tính Toán Lại Thời Gian Chăm Gà & Đồng Bộ Lịch Vào Hen House

**Input**: Design documents from `/specs/007-fix-hen-care-schedule/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/hen-care-schedule.md`, `quickstart.md`

**Tests**: Bắt buộc theo `spec.md` (SC-001..SC-004) và Hiến pháp mục VI (`tests/*.test.cjs` + `node scripts/build.js --verify`).

**Organization**: Các tác vụ được nhóm theo User Story (US1 → US2 → US3) để kiểm thử độc lập từng phần và bảo toàn tuyệt đối ranh giới slice trong `tests/wait-timers.test.cjs`, `tests/hen-cure.test.cjs`, `tests/hen-feed-mix.test.cjs`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể thực hiện song song (khác file, không phụ thuộc tác vụ chưa xong)
- **[Story]**: User Story tương ứng (`[US1]`, `[US2]`, `[US3]`)

## Phase 1: Setup (Baseline Verification)

**Purpose**: Xác nhận trạng thái build & test nền trước khi chỉnh sửa mã nguồn.

- [X] T001 Chạy `node scripts/build.js --verify` để xác nhận baseline `sunflower_land_auto_farmer.js` (`v1.5.51`) và toàn bộ 270 unit tests trong `tests/*.test.cjs` đang PASS 100%

---

## Phase 2: Foundational (Shared In-Slice Helpers)

**Purpose**: Bổ sung các helper thuần dùng chung cho cả `henSchedule` và `tickHen` bên trong ranh giới slice `henAwakeAt .. henFeedShortfall` (không di chuyển `henFeedableIds` ra khỏi slice `henFeedShortfall .. tickHen`).

**⚠️ CRITICAL**: Hoàn tất trước khi triển khai US1, US2, US3.

- [X] T002 Thêm các helper thuần `henHasGoldEgg(game)`, `henCureCost(game)`, `henFavFood(xp)` và `henFormatCountdown(ms)` vào đúng slice `henAwakeAt .. henFeedShortfall` trong `src/modules/hen-house.js` theo `contracts/hen-care-schedule.md` mục 1

**Checkpoint**: Các helper dùng chung đã có sẵn cho cả bộ test slice cô lập và runtime đầy đủ.

---

## Phase 3: User Story 1 - Mốc chăm/vuốt và mốc thức chuẩn cho mọi con gà đang ngủ (Priority: P1) 🎯 MVP

**Goal**: Tính đúng mốc thức dậy cho cả bản ghi gà cũ thiếu `baseDurationMs` khi có Shrine (`Bantam Shrine` / `Golden Shrine`), và tính đủ 2 mốc chăm 1/3 giấc ngủ kể cả khi gà đang ngủ mang trạng thái `ready` (banked claims / vượt cấp sau lần chăm 1).

**Independent Test**: Chạy `node --test tests/wait-timers.test.cjs` xác nhận `henAwakeAt` áp dụng Shrine khi `baseDurationMs === undefined`, và `henCareAt` trả đúng mốc 1/3 và 2/3 khi `state === "ready"`.

### Implementation for User Story 1

- [X] T003 [US1] Cập nhật `henAwakeAt(animal, game)` trong `src/modules/hen-house.js` để khi `AnimalSleepCycle.baseDurationMs` (`data-model.md` mục 1) là `undefined` nhưng `AnimalSleepCycle.asleepAt` > 0 và `AnimalSleepCycle.awakeAt` > `AnimalSleepCycle.asleepAt`, dùng khoảng `awakeAt - asleepAt` chạy qua cửa sổ Shrine theo `AnimalSleepCycle.type` (`data-model.md` mục 1) + `Golden Shrine` khớp `getAnimalReadyAt`
- [X] T004 [US1] Cập nhật `henCareAt(animal, awakeAt)` trong `src/modules/hen-house.js` để bỏ điều kiện chặn `AnimalSleepCycle.state === "ready"` (`data-model.md` mục 1), giữ nguyên quy tắc `AnimalSleepCycle.lovedAt`, `AnimalSleepCycle.lovesThisSleep` (tối đa 2 lượt/giấc), `AnimalSleepCycle.asleepAt` và `AnimalSleepCycle.awakeAt` (`data-model.md` mục 1)

### Tests for User Story 1

- [X] T005 [P] [US1] Bổ sung unit test cho `henAwakeAt` fallback khi `baseDurationMs === undefined` kèm `Bantam Shrine` / `Golden Shrine` và `henCareAt` khi `state === "ready"` đang ngủ (lần chăm 1, lần chăm 2, reset khi `lovedAt <= asleepAt`, dừng ở 2 lượt) trong `tests/wait-timers.test.cjs`

**Checkpoint**: User Story 1 hoàn tất và kiểm thử độc lập thành công.

---

## Phase 4: User Story 2 - Đồng bộ điều kiện `henSchedule` ↔ `tickHen` (hết lặp vào/ra chuồng) (Priority: P1)

**Goal**: Thống nhất 100% điều kiện giữa bộ lập lịch `henSchedule` và luồng thao tác trong chuồng `tickHen` (DOM & Phaser) cho `Gold Egg`, gà quá sức chứa, checkbox loại thức ăn, `reward.items` và `Oracle Syringe`/`Medic Apron`.

**Independent Test**: Chạy `node --test tests/hen-feed-mix.test.cjs tests/hen-cure.test.cjs` xác nhận 0 lượt vào chuồng vô ích trong mọi tình huống biên và chữa bệnh đúng khi đeo `Oracle Syringe` / `Medic Apron`.

### Implementation for User Story 2

- [X] T006 [US2] Cập nhật `henSchedule(game, now)` trong `src/modules/hen-house.js` để đồng bộ đầy đủ với `tickHen` theo bảng trong `data-model.md` mục 2: bỏ qua `hen-care` khi `henHasGoldEgg(game)` đúng; kiểm tra `henTools.has(AnimalSleepCycle.item)` (`data-model.md` mục 1); lọc gà cho ăn theo sức chứa (`henFeedableIds` / fallback `henCapacity`), checkbox thức ăn qua `henFavFood(AnimalSleepCycle.experience)` (`data-model.md` mục 1, mặc định bật nếu mock không có control) khi không có `Gold Egg`; bỏ qua gà `ready` có `AnimalSleepCycle.reward.items` (`data-model.md` mục 1); và dùng `henCureCost(game)` cho gà ốm để xác định chuẩn `HenScheduleResult.ready` (`data-model.md` mục 2)
- [X] T007 [US2] Cập nhật `tickHen` (cả nhánh DOM và nhánh Phaser) trong `src/modules/hen-house.js` để dùng chung `henHasGoldEgg(game)`, `henCureCost(game)`, `henFavFood(xp)` và bổ sung `!hasGoldEgg` vào điều kiện `directCare` của nhánh DOM theo `contracts/hen-care-schedule.md` mục 2

### Tests for User Story 2

- [X] T008 [P] [US2] Bổ sung unit test đồng bộ điều kiện cho `Gold Egg` (không hẹn chăm, vẫn hẹn ăn dù tắt checkbox thức ăn), gà quá sức chứa, tắt checkbox thức ăn yêu thích và gà `ready` có `reward.items` trong `tests/hen-feed-mix.test.cjs`, cùng unit test `Oracle Syringe` (0 Barn Delight) và `Medic Apron` (0.5 Barn Delight) cho `henSchedule` trong `tests/hen-cure.test.cjs`

**Checkpoint**: User Story 2 hoàn tất và kiểm thử độc lập thành công.

---

## Phase 5: User Story 3 - Tách cooldown thoát chuồng & hiển thị rõ mốc tiếp theo (Priority: P2)

**Goal**: Không trễ 60s sau lượt thoát chuồng hoàn tất sạch (nhưng vẫn giữ nghỉ bảo vệ 60s khi còn mục bị bỏ qua hoặc lỗi), đưa mốc thức của gà ốm đang ngủ khớp Bounty vào lịch hẹn, và hiển thị rõ loại mốc ("Chăm"/"Thức") kèm giờ và đếm ngược trên `#hen-timing-status`.

**Independent Test**: Chạy `node --test tests/wait-timers.test.cjs tests/hen-cure.test.cjs` xác nhận chuỗi `#hen-timing-status`, mốc Bounty gà ốm đang ngủ, và hành vi `tickHen._cooldownUntil` khi thoát sạch vs thoát có mục bỏ qua.

### Implementation for User Story 3

- [X] T009 [US3] Cập nhật `henSchedule` (đưa mốc `awakeAt + 1000` của gà ốm đang ngủ khớp Bounty đang bật vào lịch, trả về `{ ready, next, nextKind }` theo `HenScheduleResult.next` và `HenScheduleResult.nextKind` trong `data-model.md` mục 2, hiển thị `#hen-timing-status` với nhãn `"Chăm"`/`"Thức"` + `henFormatCountdown`) và cập nhật `tickHen` tách cooldown bảo vệ sang `HenExitCooldown.tickHen._cooldownUntil` (`data-model.md` mục 3: khóa 60s chỉ khi `task.skipped.size > 0` hoặc bounty auto-recover timeout, xóa về `0` khi thoát sạch) trong `src/modules/hen-house.js`
- [X] T010 [P] [US3] Cập nhật `stop()` trong `src/core/runtime.js` để reset sạch `HenExitCooldown.tickHen._cooldownUntil` (`data-model.md` mục 3) và `nextHenCheck = 0` theo `contracts/hen-care-schedule.md` mục 3

### Tests for User Story 3

- [X] T011 [P] [US3] Bổ sung unit test định dạng `#hen-timing-status` (phân biệt `"Chăm"` vs `"Thức"`, giờ và đếm ngược `<1p`/`Xp`/`Yg`/`Yg Xp`, trả về `nextKind`) trong `tests/wait-timers.test.cjs` và unit test mốc thức Bounty gà ốm đang ngủ, `tickHen._cooldownUntil` (thoát sạch = 0 không trễ, thoát có skipped = +60s) trong `tests/hen-cure.test.cjs`

**Checkpoint**: Toàn bộ 3 User Story đã hoàn tất và kiểm thử độc lập thành công.

---

## Phase 6: Polish & Full Release Verification

**Purpose**: Đóng gói phiên bản phát hành `1.5.52` và xác nhận 100% unit tests PASS không hồi quy.

- [X] T012 Chạy `node scripts/build.js --version 1.5.52 --verify` để đồng bộ phiên bản vào `src/meta.js`, `src/ui/panel-markup.js`, `sunflower_land_auto_farmer.js`, kiểm tra cú pháp `node --check` và xác nhận 100% unit tests trong `tests/*.test.cjs` PASS

---

## Dependencies & Execution Order

- **Phase 1 (T001)** → **Phase 2 (T002)** → chặn toàn bộ US1, US2, US3.
- Trong `src/modules/hen-house.js`, các tác vụ chỉnh sửa tuần tự: `T002 → T003 → T004 → T006 → T007 → T009` (có thể gộp edit sạch theo từng phase trong `/speckit-implement`).
- `T010` (`src/core/runtime.js`) chạy song song với `T009`.
- Các tác vụ test (`T005`, `T008`, `T011`) chạy song song trên 3 file `tests/wait-timers.test.cjs`, `tests/hen-feed-mix.test.cjs`, `tests/hen-cure.test.cjs`.
- **Phase 6 (T012)** chạy sau cùng khi `T001–T011` đã hoàn tất.

## Implementation Strategy

- **MVP First**: Hoàn thành `T001–T005` (US1) để sửa ngay phép tính mốc chăm 2 lần và mốc thức có Shrine cho cả gà cũ.
- **Incremental Delivery**: Nối tiếp US2 (`T006–T008`) triệt tiêu lặp vào/ra chuồng và US3 (`T009–T011`) tách cooldown + hiển thị chi tiết `#hen-timing-status`, kết thúc bằng `T012` (`node scripts/build.js --version 1.5.52 --verify`).
