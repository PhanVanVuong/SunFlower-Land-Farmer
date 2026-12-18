---

description: "Task list for implementing Auto Daily Reward & v3.1.6 Reward Box support"
---

# Tasks: Tự Động Nhận Daily Reward & Hộp Thưởng v3.1.6

**Input**: Design documents from `specs/001-auto-daily-reward/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/daily-reward-dom.md`, `quickstart.md`

**Tests**: Bắt buộc theo Nguyên tắc VI của Hiến pháp dự án (`tests/*.test.cjs` + `node scripts/build.js --verify`).

**Organization**: Các tác vụ được tổ chức theo từng User Story (`US1`, `US2`, `US3`) để có thể triển khai và kiểm thử độc lập từng phần.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa hoàn thành)
- **[Story]**: User Story tương ứng (`[US1]`, `[US2]`, `[US3]`)
- Mọi task đều chỉ rõ đường dẫn file cụ thể trong repository.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Khởi tạo mô-đun mới và đăng ký vào pipeline đóng gói `scripts/build.js` mà không phá vỡ ranh giới slice test hiện có.

- [X] T001 Create module scaffold for daily reward helpers and scheduler in `src/modules/daily-reward.js`
- [X] T002 Register `src/modules/daily-reward.js` in `MANIFEST` (right after `src/modules/crafting-box.js` and before `src/core/loop.js`) in `scripts/build.js`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Hạ tầng lõi về đọc điều kiện sẵn sàng từ `gameState`, theo dõi chuyển ngày UTC và dọn dẹp tài nguyên khi dừng bot.

**⚠️ CRITICAL**: Hoàn tất phase này trước khi triển khai các User Story.

- [X] T003 Implement pure eligibility helper `isDailyRewardReady(game, now)` reading `DailyRewardEligibility.bumpkinExperience`, `DailyRewardEligibility.ascensionLevel`, `DailyRewardEligibility.collectedAt`, `DailyRewardEligibility.streaks`, `DailyRewardEligibility.isUnlocked`, and `DailyRewardEligibility.isReady` per `data-model.md` and `contracts/daily-reward-dom.md` in `src/modules/daily-reward.js`
- [X] T004 Implement UTC rollover jitter and scheduler state (`DailyRewardSchedulerState.dailyRewardLastUtcDay`, `DailyRewardSchedulerState.dailyRewardReadyAt`, `DailyRewardSchedulerState.dailyRewardNextCheck`, `DailyRewardSchedulerState.dailyRewardFailCount` per `data-model.md`) with 15–60s random jitter on 00:00 UTC rollover in `src/modules/daily-reward.js`
- [X] T005 [P] Reset `dailyRewardTask` and scheduler transient state in `stop()` in `src/core/runtime.js`

**Checkpoint**: Foundation ready — các User Story có thể triển khai độc lập.

---

## Phase 3: User Story 1 - Chủ động tự nhận Daily Reward mỗi ngày (Priority: P1) 🎯 MVP

**Goal**: Tự kiểm tra `isDailyRewardReady` trong vòng lặp chính, chờ jitter 15–60s khi qua 00:00 UTC, mở `LetterBox` (Phaser bridge + fallback DOM), chuyển tab `Daily Gift`, bấm `Claim`, xác nhận đổi state / chuyển giao sang `DailyRewardBox` và có backoff sau 3 lần lỗi.

**Independent Test**: Chạy `node --test tests/daily-reward.test.cjs` xác minh điều kiện level 3 / ngày UTC, jitter rollover 15–60s, chuỗi stage `open -> tab -> claim -> verify -> close`, đóng băng timeout khi gặp CAPTCHA và backoff sau 3 lần thất bại liên tiếp.

### Implementation for User Story 1

- [X] T006 [US1] Implement DOM helper `findMailboxOpener()` (legacy DOM fallback) and `findDailyGiftTab(dialog)` matching `contracts/daily-reward-dom.md` in `src/modules/daily-reward.js`
- [X] T007 [US1] Implement `tickDailyReward(startGame, sharedNodes)` state machine managing `DailyRewardTask.stage`, `DailyRewardTask.at`, `DailyRewardTask.beforeCollectedAt`, `DailyRewardTask.utcDay`, `DailyRewardTask.captchaInterrupted`, and `DailyRewardTask.closeSent` per `data-model.md` (using `openPhaserModal(nodes, "letterBox")`, `simClick`, `taskAdvance`, `taskGuardCaptcha`, `taskEvaluateTimeout`, Vietnamese logs, and 3-failure 5-minute backoff) in `src/modules/daily-reward.js`
- [X] T008 [US1] Integrate `dailyRewardTask` into `pauseTaskTimers()`, `busyModal` (Session Guard), active task priority branch, and idle `tickDailyReward(game, tickNodes)` call in `src/core/loop.js`

### Tests for User Story 1

- [X] T009 [P] [US1] Add unit tests covering `isDailyRewardReady`, UTC rollover 15–60s jitter, `tickDailyReward` transitions (`open -> tab -> claim -> verify`), already-claimed close path, CAPTCHA pause, and 3-failure backoff in `tests/daily-reward.test.cjs`

**Checkpoint**: User Story 1 hoàn chỉnh và có thể kiểm thử độc lập như bản MVP.

---

## Phase 4: User Story 2 - Xử lý chính xác luồng popup DailyRewardBox & InventoryBox mới của v3.1.6 (Priority: P1)

**Goal**: Cập nhật `tryOpenRewardBox` và `tryCloseDialog` trong `src/core/dialogs.js` để hỗ trợ trọn vẹn `<BoxOpening>` / `<OpeningCanvas>` của Sunflower Land v3.1.6: giữ chờ khi `DailyRewardBox` đang chạy hoạt ảnh, bấm thu `Tap to collect`, mở `InventoryBox` không cần `<img>` rương, và đóng an toàn `DailyRewardClaim` khi hôm nay đã nhận rồi.

**Independent Test**: Chạy `node --test tests/dialog-close.test.cjs` xác minh cả 4 kịch bản v3.1.6 (animation hold, `Tap to collect`, `Tap to open` không có `<img>`, và `DailyRewardClaim` đã nhận rồi tự đóng).

### Implementation for User Story 2

- [X] T010 [US2] Update `tryOpenRewardBox(snapshot)` (tracking `RewardBoxDialogState.openedRewardBoxes` per `data-model.md`) to click `<BoxOpening>` container/label cleanly when no chest `<img>` exists before opening (`<canvas class="pointer-events-none">`) per `contracts/daily-reward-dom.md` in `src/core/dialogs.js`
- [X] T011 [US2] Update `tryCloseDialog(rewardOnly, snapshot)` (tracking `RewardBoxDialogState.dailyRewardActions` per `data-model.md`) to: (a) wait without dismissing when `DailyRewardBox` is animating (`Daily Reward` + `<canvas>`, no `Tap to collect`), (b) click `Tap to collect` on revealed boxes, and (c) close `DailyRewardClaim` safely when already claimed today (`Come back tomorrow` / `Return tomorrow`, no `Claim` button and no `<canvas>`) in `src/core/dialogs.js`

### Tests for User Story 2

- [X] T012 [P] [US2] Add unit tests for v3.1.6 `DailyRewardBox` animation wait, `DailyRewardClaim` already-claimed auto-close, and canvas-based `InventoryBox` `Tap to open` in `tests/dialog-close.test.cjs`

**Checkpoint**: User Story 2 hoàn chỉnh và kiểm thử độc lập; toàn bộ luồng popup v3.1.6 hoạt động ổn định.

---

## Phase 5: User Story 3 - Cấu hình bật/tắt Auto Daily Reward độc lập trên bảng điều khiển (Priority: P2)

**Goal**: Thêm checkbox `#auto-daily-reward` (mặc định bật) trong Shadow DOM panel, độc lập với `#auto-close-dialog`, tự động lưu/khôi phục qua `sfl-auto-farmer-settings-v1` và tương thích ngược với JSON backup cũ.

**Independent Test**: Chạy `node --test tests/ui-settings.test.cjs` xác nhận `#auto-daily-reward` tồn tại trong markup với mặc định `checked`, không gắn `data-ui-only="true"`, và tương thích ngược với `parseSettingsBackup`.

### Implementation for User Story 3

- [X] T013 [P] [US3] Add `#auto-daily-reward` checkbox (`UI Setting.#auto-daily-reward` per `data-model.md`, default `checked`, Vietnamese label, no `data-ui-only="true"`) inside `#general-settings` in `src/ui/panel-markup.js`
- [X] T014 [US3] Register `#auto-daily-reward` tooltip/description metadata (if applicable to settings UI hints) and verify `saveSettings`/`loadSettings`/`parseSettingsBackup` compatibility in `src/ui/panel-controls.js`

### Tests for User Story 3

- [X] T015 [P] [US3] Add settings markup and backup backward-compatibility assertions for `#auto-daily-reward` in `tests/ui-settings.test.cjs`

**Checkpoint**: Cả 3 User Story đều hoàn chỉnh và kiểm thử độc lập.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Đóng gói bản phát hành, kiểm tra toàn bộ cổng chất lượng theo Hiến pháp dự án và xác thực `quickstart.md`.

- [X] T016 Run full build, syntax check, and test suite via `node scripts/build.js --verify` to regenerate `sunflower_land_auto_farmer.js` and verify 100% PASS across all `tests/*.test.cjs`
- [X] T017 Review Vietnamese messages, `stop()` cleanup, and `quickstart.md` validation checklist across `src/modules/daily-reward.js`, `src/core/dialogs.js`, `src/core/loop.js`, `src/core/runtime.js`, and `src/ui/panel-markup.js`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Không phụ thuộc — bắt đầu ngay.
- **Phase 2 (Foundational)**: Phụ thuộc Phase 1 — chặn các User Story.
- **Phase 3 (US1)**, **Phase 4 (US2)**, **Phase 5 (US3)**: Đều có thể chạy sau Phase 2; trong đó **US2** (`src/core/dialogs.js`) và **US3** (`src/ui/panel-markup.js`, `src/ui/panel-controls.js`) hoàn toàn khác file với **US1** (`src/modules/daily-reward.js`, `src/core/loop.js`) nên có thể thực hiện song song.
- **Phase 6 (Polish)**: Phụ thuộc hoàn tất US1, US2 và US3.

### Parallel Opportunities

```text
# Sau Phase 2, có thể chạy song song theo file:
- US1: T006 -> T007 -> T008 (+ T009 [P])
- US2: T010 -> T011 (+ T012 [P])
- US3: T013 [P] -> T014 (+ T015 [P])
```

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)

1. Hoàn tất Phase 1 + Phase 2 (đăng ký manifest, `isDailyRewardReady`, jitter 00:00 UTC, `stop()` cleanup).
2. Hoàn tất Phase 3 (US1: chủ động mở LetterBox → Daily Gift → Claim) và Phase 4 (US2: xử lý popup v3.1.6 `DailyRewardBox` & `InventoryBox`).
3. Hoàn tất Phase 5 (US3: checkbox `#auto-daily-reward` độc lập trên panel).
4. Chạy Phase 6 (`node scripts/build.js --verify`) để đóng gói `sunflower_land_auto_farmer.js` và xác minh 100% test PASS.
