---

description: "Task list for fixing Hen House Food Mixer stuck/deadlock issue"
---

# Tasks: Sửa Lỗi Kẹt Trộn Thức Ăn Trong Hen House

**Input**: Design documents from `specs/002-fix-hen-feed-mixer/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

**Tests**: Bắt buộc theo Nguyên tắc VI của Hiến pháp dự án (`tests/hen-feed-mix.test.cjs` + `node scripts/build.js --verify`).

**Organization**: Các tác vụ được tổ chức theo từng User Story (`US1`, `US2`, `US3`) để triển khai và kiểm thử rõ ràng, không phá vỡ ranh giới slice test hiện có.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa hoàn thành)
- **[Story]**: User Story tương ứng (`[US1]`, `[US2]`, `[US3]`)
- Mọi task đều chỉ rõ đường dẫn file cụ thể trong repository.

## Phase 1: Foundational (Shared Helpers)

**Purpose**: Chuẩn bị helper duyệt React Fiber từ cây `dialog` portal và helper đóng hộp thoại máy trộn an toàn dùng chung cho cả 3 User Story.

- [X] T001 Implement `henDialogFibers(dialog, nodes)` (walking `__reactFiber$` on `dialog` and direct children with a 4000-node cap, merged with `nodes`) and `henCloseMixerDialog(dialog, nodes)` (trying `workbenchCloseButton(dialog) || powerCloseButton(dialog)` + `gameBridge(nodes)?.animalHouseModal?.set?.(null)`) inside the `henFeedShortfall`..`tickHen` block in `src/modules/hen-house.js`

**Checkpoint**: Shared helpers sẵn sàng — các User Story có thể triển khai tuần tự trên `src/modules/hen-house.js`.

---

## Phase 2: User Story 1 - Trộn đủ thức ăn cho gà trên hộp thoại máy trộn (Priority: P1) 🎯 MVP

**Goal**: Cho phép `tickHenMix` tìm được đúng ô thức ăn và công thức trong hộp thoại Portal trên `document.body`, đồng thời xử lý trơn tru khi món cần trộn đã đang được chọn sẵn trên modal.

**Independent Test**: Chạy `node --test tests/hen-feed-mix.test.cjs` xác minh trộn đủ phần thiếu khi fiber chỉ nằm trên `dialog` portal và khi món đã chọn sẵn kèm nút `Mix 1`.

### Implementation for User Story 1

- [X] T002 [US1] Update `select` stage of `tickHenMix` managing `FeedMixSession.id`, `FeedMixSession.item`, `FeedMixSession.stage`, `FeedMixSession.at`, and `FeedMixSession.dialog` per `data-model.md` to scan `henDialogFibers(dialog, nodes)` and allow immediate transition to `mix` when `dialog.textContent` already shows `mix.item` with an available `Mix 1` button in `src/modules/hen-house.js`
- [X] T003 [US1] Update `mix` and `verify` stages of `tickHenMix` managing `FeedMixSession.needed`, `FeedMixSession.before`, `FeedMixSession.amount`, `FeedMixSession.captchaInterrupted`, and `BlockedMealEntry` (`BlockedMealEntry.key`, `BlockedMealEntry.item`, `BlockedMealEntry.needed`, `BlockedMealEntry.animal`, `BlockedMealEntry.resources`, `BlockedMealEntry.coins`) per `data-model.md` to read `recipe` from `henDialogFibers(dialog, nodes)` in `src/modules/hen-house.js`

### Tests for User Story 1

- [X] T004 [P] [US1] Add unit tests for portal `dialog` `__reactFiber$` lookup (`select` + `mix`) and pre-selected `mix.item` DOM fallback in `tests/hen-feed-mix.test.cjs`

**Checkpoint**: User Story 1 hoàn chỉnh — bot trộn đủ thức ăn trên Phaser Portal mà không còn timeout 20s.

---

## Phase 3: User Story 2 - Phục hồi sạch khi quá hạn trộn thức ăn (Priority: P1)

**Goal**: Khi `tickHenMix` quá 20 giây với `auto-recover` bật, đóng sạch modal máy trộn bằng `henCloseMixerDialog`, thêm `mix.id` vào `task.skipped`, không ghi sai kiểu vào `henBlockedMeals`, và chỉ xóa `task.mix` khi modal đã đóng (hoặc hết 5s đóng dự phòng).

**Independent Test**: Chạy `node --test tests/hen-feed-mix.test.cjs` xác minh timeout chuyển sang pha đóng `timedOut`, gọi đóng modal đầy đủ, giữ sạch `henBlockedMeals` và không bỏ rơi modal đang mở.

### Implementation for User Story 2

- [X] T005 [US2] Update timeout handling and `close` stage of `tickHenMix` managing `FeedMixSession.closeSent`, `FeedMixSession.timedOut`, `FeedMixSession.stage`, and `FeedMixSession.at` per `data-model.md` to call `henCloseMixerDialog`, add `mix.id` to `task.skipped`, stop writing raw timestamps to `henBlockedMeals`, and force-clear `task.mix` only after dialog closes or 5s fallback elapses in `src/modules/hen-house.js`

### Tests for User Story 2

- [X] T006 [P] [US2] Add unit test verifying 20s timeout recovery closes modal cleanly via `workbenchCloseButton`/`animalHouseModal.set(null)`, skips `mix.id`, and never writes raw timestamps into `henBlockedMeals` in `tests/hen-feed-mix.test.cjs`

**Checkpoint**: User Story 2 hoàn chỉnh — không còn tình trạng bỏ rơi hộp thoại máy trộn đang mở sau timeout.

---

## Phase 4: User Story 3 - Chống khóa cứng khi tồn đọng hộp thoại trong Hen House (Priority: P2)

**Goal**: Thêm lớp phòng thủ chống deadlock trong `tickHen` nếu tồn đọng hộp thoại không phải CAPTCHA khi `!task.mix` quá 10 giây (khi `auto-recover` đang bật).

**Independent Test**: Chạy `node --test tests/hen-feed-mix.test.cjs` xác minh hộp thoại tồn đọng không phải CAPTCHA được tự đóng sau 10s, trong khi hộp thoại CAPTCHA vẫn được giữ nguyên.

### Implementation for User Story 3

- [X] T007 [US3] Add `HenHouseDialogGuard.dialogStuckAt` per `data-model.md` in `tickHen` so a non-CAPTCHA lingering dialog with `!task.mix` is closed safely via `henCloseMixerDialog` after 10s when `auto-recover` is enabled, resetting `task.dialogStuckAt = 0` when clear, in `src/modules/hen-house.js`

### Tests for User Story 3

- [X] T008 [P] [US3] Add unit test verifying `tickHen` auto-closes a lingering non-CAPTCHA dialog after 10s when `auto-recover` is enabled and never closes CAPTCHA dialogs in `tests/hen-feed-mix.test.cjs`

**Checkpoint**: Cả 3 User Story hoàn chỉnh và được phủ test hồi quy đầy đủ.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Đóng gói phiên bản mới, chạy toàn bộ bộ test và xác thực theo `quickstart.md`.

- [X] T009 Run full build, syntax check, and test suite via `node scripts/build.js --version 1.5.47 --verify` to regenerate `sunflower_land_auto_farmer.js` and verify 100% PASS across all `tests/*.test.cjs`
- [X] T010 Verify `quickstart.md` checklist and ensure Vietnamese logs/status messages in `src/modules/hen-house.js` are clear and consistent

---

## Dependencies & Execution Order

- **Phase 1 (T001)** → bắt buộc trước các User Story.
- **Phase 2 (US1: T002–T004)** → **Phase 3 (US2: T005–T006)** → **Phase 4 (US3: T007–T008)** (cùng chỉnh `src/modules/hen-house.js` nên thực hiện tuần tự, các test `T004`, `T006`, `T008` viết nối tiếp trong `tests/hen-feed-mix.test.cjs`).
- **Phase 5 (T009–T010)** → chạy cuối cùng sau khi mọi User Story hoàn tất.

## Implementation Strategy

- **MVP First**: Hoàn tất Phase 1 + Phase 2 (`US1`) + Phase 3 (`US2`) để giải quyết trọn vẹn lỗi portal fiber và deadlock khi timeout, sau đó bổ sung Phase 4 (`US3`) làm lớp bảo vệ thứ hai và đóng gói kiểm thử ở Phase 5.
