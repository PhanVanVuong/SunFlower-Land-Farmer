# Research: Chuẩn hóa Khung Máy Trạng Thái Công Trình (`005-unified-building-task-runner`)

**Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

## 1. Vị trí đặt bộ Helper thuần (`src/core/helpers.js`)

- **Decision**: Đặt 6 hàm thuần của Unified Building Task Runner (`taskAdvance`, `taskGuardCaptcha`, `taskShouldRetryPostCaptcha`, `taskEvaluateTimeout`, `taskSnapshotBefore`, `taskHasChanged`) ở cuối `src/core/helpers.js`, ngay sau `recordCaptchaOutcome` (sau mốc `SUPPORTED_POWER_SKILLS` không nằm trong `helpers.js` mà ở `game-data.js`, do đó `ui-settings.test.cjs` và `anti-ban-guard.test.cjs` cắt `formatLogTime`..`SUPPORTED_POWER_SKILLS` và `humanizeDelay`..`SUPPORTED_POWER_SKILLS` vẫn hoạt động bình thường).
- **Rationale**: Giữ nguyên 24 file trong `MANIFEST` (`scripts/build.js`), đảm bảo không phát sinh lỗi TDZ vì `src/core/helpers.js` được nạp trước toàn bộ `src/modules/*` và `src/core/loop.js`.
- **Alternatives considered**: Tạo file mới `src/core/task-runner.js` (25 file `MANIFEST`). Bị loại để giảm xáo trộn cấu trúc build khi 6 hàm thuần chỉ dài ~55 dòng.

## 2. Chuẩn hóa Chính sách Quá hạn 2 Nhánh (`taskEvaluateTimeout`)

- **Decision**: `taskEvaluateTimeout(task, now, { timeoutMs = 18000, hasPendingAction = false, autoRecover = false })` trả về một trong 4 hành động:
  - `"none"`: chưa quá hạn (`!task || !Number.isFinite(task.at) || now - task.at <= timeoutMs`).
  - `"recover"`: quá hạn ở bước trước khi gửi lệnh (`!hasPendingAction`) và `autoRecover === true` -> đóng dialog, xóa task, defer 30 giây.
  - `"recover-keep-pending"`: quá hạn ở bước đã gửi lệnh (`hasPendingAction === true`) và `autoRecover === true` -> đóng dialog, xóa task trong RAM, defer 30 giây nhưng **giữ nguyên journal/trạng thái pending** (`plan.pending` ở `cookingTask`) để chống gửi lặp.
  - `"stop"`: quá hạn khi `autoRecover === false` (hoặc không thể tự phục hồi an toàn) -> dừng bot bằng `stop(...)`.
- **Rationale**:
  - Sửa lỗ hổng cũ ở `cooking.js` (trước đây nhánh `auto-recover` xóa `plan.pending` khi quá hạn `verify`, có nguy cơ nấu lặp) và chuẩn hóa hành vi giữa 4 công trình.
  - Bảo toàn 100% test hiện có trong `tests/cooking.test.cjs` (`unconfirmed action times out without clearing journal or resending` chạy với `auto-recover` tắt nên nhận `"stop"` và giữ nguyên journal).
- **Alternatives considered**: Mọi quá hạn đều xóa `pending` khi `auto-recover` bật. Bị loại vì vi phạm nguyên tắc chống gửi lặp của Hiến pháp Mục III.

## 3. Chính sách Đóng băng CAPTCHA & Bảo vệ Chi tiêu Coin (`taskGuardCaptcha` / `taskShouldRetryPostCaptcha`)

- **Decision**:
  - `taskGuardCaptcha(task, blocked, now)`: khi `blocked === true` và `task` hợp lệ, gán `task.at = now; task.captchaInterrupted = true; return true;`. Dùng chung trong cả `loop.js` (`pauseTaskTimers`) và 4 hàm `tickSalt`, `tickComposter`, `tickCooking`, `tickSeedBuy`.
  - `taskShouldRetryPostCaptcha(task, now, waitMs = 4000, allowRetry = true)`: nếu `task?.captchaInterrupted && now - task.at > waitMs`, xóa `task.captchaInterrupted` và chỉ trả `true` khi `allowRetry === true`.
  - Áp dụng cụ thể:
    - `seedBuyTask`: tại bước `verify`, sau khi đã bấm mua (`Buy X`), truyền `allowRetry = false` (tuyệt đối không tự quay về `buy` để bấm mua lại sau CAPTCHA; nếu quá hạn sẽ đi vào `"recover-keep-pending"` đóng dialog + defer 30s hoặc `"stop"`).
    - `cookingTask`: tại bước `verify`, chỉ truyền `allowRetry = !plan.pending` (với `plan.pending` đang chờ xác nhận, giữ nguyên hành vi chống nấu lặp).
    - `saltTask` & `compostTask`: truyền `allowRetry = true` khi xác nhận thay đổi state thực tế chưa xảy ra sau 4s hậu-CAPTCHA.
- **Rationale**: Trước đây `seedBuyTask` (dòng 581–585 `tools-and-seeds.js`) tự quay về `stage = "buy"` sau 4s hậu-CAPTCHA, tiềm ẩn nguy cơ mua trùng tốn Coin nếu server xử lý trễ.

## 4. Tương thích Test Harness Hiện Có

- **Decision**: Các file test module (`tests/cooking.test.cjs`, `tests/salt-aging.test.cjs`, `tests/seed-buy-queue.test.cjs`) cắt trực tiếp mã từng module vào `new Function(...)`. Bổ sung trích đoạn `taskRunnerBody` (`function taskAdvance(` .. `const SUPPORTED_POWER_SKILLS =`) vào các harness bị ảnh hưởng và tạo mới `tests/building-task-runner.test.cjs` để kiểm thử toàn diện 6 hàm thuần.
- **Rationale**: Tránh viết fallback rườm rà trong mã production mà vẫn đảm bảo 100% test cũ + mới chạy xanh độc lập.
