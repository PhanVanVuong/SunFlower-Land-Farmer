---
description: "Task list for Spec 005: Unified Building Task Runner (v1.5.43)"
---

# Tasks: Chuẩn hóa Khung Máy Trạng Thái Công Trình (`005-unified-building-task-runner`)

**Input**: Design documents from `.specify/specs/005-unified-building-task-runner/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`

**Tests**: Bắt buộc theo `spec.md` (FR-006) và `constitution.md` (Mục VI) — tạo `tests/building-task-runner.test.cjs`, cập nhật harness test module liên quan, và chạy `node scripts/build.js --version 1.5.43 --verify`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa hoàn tất)
- **[Story]**: Ánh xạ về User Story (`US1`, `US2`, `US3`)
- Mọi task ghi rõ đường dẫn file cần sửa/tạo

---

## Phase 1: Setup (Baseline Check)

**Purpose**: Xác nhận baseline `v1.5.42` (24 mô-đun, 216/216 test PASS) trước khi sửa mã

- [X] T001 Chạy `node scripts/build.js --verify` để xác nhận baseline 24 mô-đun trong `scripts/build.js` và toàn bộ `tests/*.test.cjs` đang PASS

---

## Phase 2: Foundational — Bộ Helper Thuần Unified Building Task Runner (Blocking Prerequisite)

**Purpose**: Xây dựng 6 hàm thuần dùng chung ở cuối `src/core/helpers.js` trước khi chuyển đổi 4 tác vụ công trình

- [X] T002 Bổ sung 6 hàm thuần `taskAdvance`, `taskGuardCaptcha`, `taskShouldRetryPostCaptcha`, `taskEvaluateTimeout`, `taskSnapshotBefore` và `taskHasChanged` ở cuối `src/core/helpers.js` (sau `recordCaptchaOutcome`, giữ nguyên 24 mô-đun `MANIFEST`), tuân thủ ràng buộc `Building Task State.stage`, `Building Task State.at`, `Building Task State.captchaInterrupted`, `Building Task State.before`, `Timeout Decision.action`, `Timeout Decision.elapsedMs`, `Timeout Decision.deferMs` trong `data-model.md`
- [X] T003 [P] Tạo bộ unit test `tests/building-task-runner.test.cjs` kiểm chứng toàn bộ 6 hàm thuần: chuyển bước `open -> select -> act -> verify -> close`, đóng băng CAPTCHA, hậu-CAPTCHA 4s (`allowRetry` true vs false), phân tách quá hạn `none` / `recover` / `recover-keep-pending` / `stop` kèm `deferMs = 30000`, và so sánh snapshot trước–sau

**Checkpoint**: `node scripts/build.js` + `node --test tests/building-task-runner.test.cjs tests/ui-settings.test.cjs tests/anti-ban-guard.test.cjs` PASS hoàn toàn.

---

## Phase 3: User Story 1 & User Story 2 — Đóng băng CAPTCHA & Tự phục hồi Quá hạn An toàn trên `loop.js`, `cookingTask` và `seedBuyTask` (Priority: P1) 🎯 MVP

**Goal**: Áp dụng `taskGuardCaptcha`, `taskShouldRetryPostCaptcha` và `taskEvaluateTimeout` cho vòng lặp chính (`pauseTaskTimers`) và 2 tác vụ có nguy cơ gửi lặp/tiêu tài nguyên cao nhất (`cookingTask` và `seedBuyTask`).

**Independent Test**: Chạy `node --test tests/cooking.test.cjs tests/seed-buy-queue.test.cjs` xác minh:
- `cookingTask` khi quá hạn `verify` có `plan.pending` không xóa journal (cả khi `auto-recover` bật lẫn tắt) và defer 30s khi tự phục hồi.
- `seedBuyTask` đóng băng khi CAPTCHA, tuyệt đối không tự bấm mua lại sau 4s hậu-CAPTCHA, và đóng dialog + defer 30s khi `auto-recover` bật.

### Implementation for US1 & US2

- [X] T004 [P] [US1] Cập nhật `pauseTaskTimers()` trong `src/core/loop.js` để dùng `taskGuardCaptcha(t, true, now)` thống nhất cho toàn bộ danh sách tác vụ đang chạy khi CAPTCHA xen ngang theo `data-model.md` (`Building Task State.at`, `Building Task State.captchaInterrupted`)
- [X] T005 [P] [US2] Cập nhật `tickCooking()` trong `src/modules/cooking.js` để dùng `taskAdvance`, `taskGuardCaptcha`, `taskShouldRetryPostCaptcha` (`allowRetry = !plan.pending`) và `taskEvaluateTimeout` (`hasPendingAction = Boolean(plan.pending)`): nhánh `recover-keep-pending` đóng dialog + defer `cookingNextCheck` 30s nhưng GIỮ nguyên `plan.pending` theo `data-model.md` (`Timeout Decision.action`, `Timeout Decision.deferMs`)
- [X] T006 [P] [US2] Cập nhật `tickSeedBuy()` trong `src/modules/tools-and-seeds.js` để dùng `taskAdvance`, `taskGuardCaptcha`, `taskSnapshotBefore`/`taskHasChanged`, `taskEvaluateTimeout` (defer `seedBuyRetry` 30s khi tự phục hồi) và chặn tự bấm mua lại sau 4s hậu-CAPTCHA (`allowRetry = false`) theo `data-model.md` (`Building Task State.before`, `Timeout Decision.action`)

### Tests for US1 & US2

- [X] T007 [P] [US2] Cập nhật harness `tests/cooking.test.cjs` (bơm helper runner từ `src/core/helpers.js`) và thêm test kiểm chứng `auto-recover` bật khi quá hạn `verify` có `plan.pending` sẽ đóng dialog + defer 30s mà vẫn GIỮ nguyên `plan.pending` trong `localStorage`
- [X] T008 [P] [US2] Cập nhật harness `tests/seed-buy-queue.test.cjs` (bơm helper runner từ `src/core/helpers.js`) và thêm test kiểm chứng `seedBuyTask` không tự bấm mua lại sau 4s hậu-CAPTCHA và đóng dialog + defer 30s khi quá hạn với `auto-recover` bật

**Checkpoint**: `node scripts/build.js` + `node --test tests/cooking.test.cjs tests/seed-buy-queue.test.cjs` PASS hoàn toàn.

---

## Phase 4: User Story 3 — Snapshot & Chuẩn hóa Vòng đời trên `saltTask` và `compostTask` (Priority: P2)

**Goal**: Đưa `saltTask` (Aging Shed) và `compostTask` (Composter) vào cùng khung `taskAdvance` / `taskGuardCaptcha` / `taskShouldRetryPostCaptcha` / `taskEvaluateTimeout` / `taskSnapshotBefore` + `taskHasChanged`, bảo toàn nguyên vẹn logic 2 tab Aging/Spice và `saltDeferUntil` từ Spec 003.

**Independent Test**: Chạy `node --test tests/salt-aging.test.cjs tests/salt-work.test.cjs` và kiểm chứng `compostTask` dùng `taskGuardCaptcha` + `taskSnapshotBefore`/`taskHasChanged` + defer `compostRetry` 30s.

### Implementation for US3

- [X] T009 [US3] Cập nhật `tickSalt()` trong `src/modules/salt-and-compost.js` để dùng `taskAdvance`, `taskGuardCaptcha`, `taskShouldRetryPostCaptcha` và `taskEvaluateTimeout` (defer `nextSaltCheck` 30s, bảo toàn `saltDeferUntil` và chuyển tab trực tiếp `agingRack <-> spiceRack` của Spec 003) theo `data-model.md` (`Building Task State.stage`, `Timeout Decision.action`)
- [X] T010 [US3] Cập nhật `tickComposter()` trong `src/modules/salt-and-compost.js` để bổ sung `taskGuardCaptcha`, `taskSnapshotBefore`/`taskHasChanged` cho trạng thái `building.producing`, `taskShouldRetryPostCaptcha` và `taskEvaluateTimeout` (đóng dialog + defer `compostRetry` 30s) theo `data-model.md` (`Building Task State.before`, `Building Task State.captchaInterrupted`, `Timeout Decision.deferMs`)

### Tests for US3

- [X] T011 [P] [US3] Cập nhật harness `tests/salt-aging.test.cjs` (và kiểm tra `tests/salt-work.test.cjs` nếu cần) để bơm helper runner từ `src/core/helpers.js` và xác nhận toàn bộ kịch bản Spec 003 + timeout/CAPTCHA của `saltTask` đều PASS

**Checkpoint**: `node scripts/build.js` + `node --test tests/salt-aging.test.cjs tests/salt-work.test.cjs` PASS.

---

## Phase 5: Polish & Release Verification (`v1.5.43`)

**Purpose**: Đóng gói phiên bản `1.5.43`, chạy toàn bộ bộ test tự động và xác nhận tuân thủ Hiến pháp

- [X] T012 Chạy `node scripts/build.js --version 1.5.43 --verify` để đồng bộ `@version 1.5.43` trong `src/meta.js`, `src/ui/panel-markup.js` và `sunflower_land_auto_farmer.js`, xác nhận `node --check` PASS và 100% `tests/*.test.cjs` PASS
- [X] T013 Đối chiếu `quickstart.md` và `git status` / `git diff --stat` để đảm bảo không sót thay đổi ngoài phạm vi và không để file tạm

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: T001 chạy đầu tiên để xác nhận baseline xanh.
- **Phase 2 (Foundational)**: T002 chặn toàn bộ Phase 3 & Phase 4; T003 viết ngay sau T002.
- **Phase 3 (US1 & US2 - `loop.js`, `cookingTask`, `seedBuyTask`)**: T004, T005, T006 nằm ở 3 file khác nhau nên có thể chạy song song; T007, T008 chạy song song sau T005/T006.
- **Phase 4 (US3 - `saltTask`, `compostTask`)**: T009 và T010 sửa tuần tự trong `src/modules/salt-and-compost.js`; T011 cập nhật harness test.
- **Phase 5 (Release `v1.5.43`)**: Phụ thuộc hoàn tất T002–T011.

### Implementation Strategy

1. Hoàn tất Phase 1–2 (T001–T003) -> xác nhận bộ helper thuần xanh độc lập.
2. Hoàn tất Phase 3 (T004–T008) -> chốt an toàn chống gửi lặp & chi tiêu Coin cho `cookingTask` và `seedBuyTask`.
3. Hoàn tất Phase 4 (T009–T011) -> hợp nhất `saltTask` và `compostTask`.
4. Chạy Phase 5 (`node scripts/build.js --version 1.5.43 --verify`) -> phát hành `v1.5.43`.
