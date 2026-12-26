---

description: "Task list for 008-fix-hen-batch-feed"
---

# Tasks: Tính Chuẩn Tổng Thức Ăn Cả Lượt Cho Gà Ăn & Phục Hồi An Toàn Khi Thiếu Thức Ăn

**Input**: Design documents from `/specs/008-fix-hen-batch-feed/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/hen-batch-feed.md`, `quickstart.md`

**Tests**: Bắt buộc theo `spec.md` (SC-001..SC-004) và Hiến pháp mục VI (`tests/hen-feed-mix.test.cjs` + `node scripts/build.js --verify`).

**Organization**: Các tác vụ nhóm theo User Story (US1 → US2) để kiểm thử độc lập từng lớp bảo vệ và giữ nguyên ranh giới slice `henFeedShortfall .. tickHen`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể thực hiện song song (khác file, không phụ thuộc tác vụ chưa xong)
- **[Story]**: User Story tương ứng (`[US1]`, `[US2]`)

## Phase 1: Setup (Baseline Verification)

**Purpose**: Xác nhận trạng thái build & test nền trước khi sửa mã nguồn.

- [X] T001 Chạy `node scripts/build.js --verify` để xác nhận baseline `sunflower_land_auto_farmer.js` (`v1.5.52`) và toàn bộ 275 unit tests trong `tests/*.test.cjs` đang PASS 100%

---

## Phase 2: User Story 1 - Tính đúng tổng lượng thức ăn cả lượt bấm lên cấp (Priority: P1) 🎯 MVP

**Goal**: Tính chính xác số phần ăn trong 1 cú bấm (`batchSize`) và tổng lượng thức ăn cần cho cả lượt (`batchCost = unitCost × batchSize`), khớp 100% `feedAnimal.ts` & `animals.ts`, nhờ đó mở máy trộn ngay khi kho chưa đủ cả lượt (như `Hay x1.425` vs `0.93`).

**Independent Test**: Chạy `node --test tests/hen-feed-mix.test.cjs` xác nhận `henXpUntilReady`, `henFeedBatchSize`, `henFeedBatchCost` và kịch bản gà Lv5 cần `Hay x1.425` khi kho có `0.93` chuyển sang mở Bulk Mixer thay vì gửi `animal.fed`.

### Implementation for User Story 1

- [X] T002 [US1] Thêm `henXpUntilReady(xp)`, `henFeedBatchSize(game, animal)` và `henFeedBatchCost(game, animal, now)` ngay sau `henFeedUnitCost` (trong slice `henFeedShortfall .. tickHen`) của `src/modules/hen-house.js` theo đúng công thức và ràng buộc `ChickenFeedBatch.xp`, `ChickenFeedBatch.level`, `ChickenFeedBatch.xpUntilReady`, `ChickenFeedBatch.baseFoodXp`, `ChickenFeedBatch.chonkyXpMul`, `ChickenFeedBatch.pigOnesieMul`, `ChickenFeedBatch.mudMul`, `ChickenFeedBatch.foodXp`, `ChickenFeedBatch.batchSize`, `ChickenFeedBatch.unitCost`, `ChickenFeedBatch.batchCost` trong `data-model.md` mục 1
- [X] T003 [US1] Cập nhật nhánh Phaser trong `tickHen` của `src/modules/hen-house.js` để so sánh kho với `ChickenFeedBatch.batchCost` (`data-model.md` mục 1) thay vì `unitCost` đơn lẻ, mở `task.mix` với `needed = Math.max(1, Math.ceil(batchCost))` và ghi log rõ lượng tổng cần thiết theo `contracts/hen-batch-feed.md` mục 2

### Tests for User Story 1

- [X] T004 [US1] Cập nhật mock `experience` trong test `005-US1 & US2` (`1500 → 1620`, xác nhận `1680`) cho khớp thực tế 1 phần ăn và bổ sung unit test cho `henXpUntilReady`, `henFeedBatchSize`, `henFeedBatchCost` (Lv5 `Hay x1.425` vs `0.93` mở máy trộn, Lv10–15 `80 XP`, Lv15 chu kỳ `320 XP`, `Chonky Feed` + `Pig Onesie` + `Mud`) trong `tests/hen-feed-mix.test.cjs`

**Checkpoint**: User Story 1 hoàn tất và kiểm thử độc lập thành công.

---

## Phase 3: User Story 2 - Phục hồi an toàn khi game từ chối lệnh cho ăn vì thiếu thức ăn (Priority: P1)

**Goal**: Bọc `try/catch` quanh `bridge.dispatch({ type: "animal.fed", ... })` để không bao giờ crash `tick()` hay treo chờ xác nhận 20 giây khi game báo thiếu thức ăn, tự fallback mở máy trộn đúng 1 lần mỗi gà rồi bỏ qua sạch nếu vẫn thiếu.

**Independent Test**: Chạy `node --test tests/hen-feed-mix.test.cjs` mô phỏng `bridge.dispatch` ném `Error("Player does not have enough Hay")` lần 1 (mở `task.mix`, `pending === null`, xóa `bulkCovered`), lần 2 (`skipped.has(id)` không lặp), và lỗi khác (`skipped.has(id)` không crash).

### Implementation for User Story 2

- [X] T005 [US2] Khởi tạo `FeedMixFallbackState.task.mixFallbackIds` (`data-model.md` mục 2) trong `henTask` và bọc `try/catch` quanh `bridge.dispatch({ type: "animal.fed", ... })` trong `tickHen` của `src/modules/hen-house.js` để chỉ gán `FeedMixFallbackState.task.pending` (`data-model.md` mục 2) sau khi dispatch thành công, xóa `FeedMixFallbackState.task.bulkCovered` (`data-model.md` mục 2) và mở `task.mix` tối đa 1 lần mỗi gà khi gặp lỗi `/not enough/i`, hoặc đưa vào `FeedMixFallbackState.task.skipped` (`data-model.md` mục 2) nếu đã thử trộn hoặc gặp lỗi khác theo `contracts/hen-batch-feed.md` mục 2

### Tests for User Story 2

- [X] T006 [US2] Bổ sung unit test cho nhánh phục hồi `try/catch` trong `tests/hen-feed-mix.test.cjs` (lần 1 `Player does not have enough Hay` → không ném lỗi, `pending === null`, xóa `bulkCovered`, mở `task.mix`; lần 2 cùng gà → không mở máy trộn lại, thêm vào `skipped`; lỗi không phải thiếu thức ăn → `pending === null`, thêm vào `skipped`)

**Checkpoint**: Cả 2 User Story (2 lớp bảo vệ) đều hoàn tất và kiểm thử độc lập thành công.

---

## Phase 4: Polish & Full Release Verification

**Purpose**: Đóng gói phiên bản phát hành `1.5.53` và xác nhận 100% unit tests PASS không hồi quy.

- [X] T007 Chạy `node scripts/build.js --version 1.5.53 --verify` để đồng bộ phiên bản vào `src/meta.js`, `src/ui/panel-markup.js`, `sunflower_land_auto_farmer.js`, kiểm tra cú pháp `node --check` và xác nhận 100% unit tests trong `tests/*.test.cjs` PASS

---

## Dependencies & Execution Order

- **T001** (baseline) → **T002 → T003 → T005** (tuần tự trên `src/modules/hen-house.js`) → **T004 → T006** (`tests/hen-feed-mix.test.cjs`) → **T007** (build & verify `v1.5.53`).

## Implementation Strategy

- **MVP First**: Hoàn tất `T001–T004` (US1) để sửa ngay sai lệch tính batch `1.425 Hay` vs `0.93`.
- **Hardening**: Nối tiếp `T005–T006` (US2) bọc `try/catch` phục hồi an toàn, kết thúc bằng `T007` (`node scripts/build.js --version 1.5.53 --verify`).
