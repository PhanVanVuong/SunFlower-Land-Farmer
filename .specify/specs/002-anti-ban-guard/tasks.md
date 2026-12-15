# Tasks: Anti-Ban Humanize Jitter & Session Guard (`002-anti-ban-guard`)

**Input**: [spec.md](file:///e:/sunflower-land-famer/.specify/specs/002-anti-ban-guard/spec.md), [plan.md](file:///e:/sunflower-land-famer/.specify/specs/002-anti-ban-guard/plan.md)

## Phase 1: Pure Helpers & Runtime State

- [x] T001 Thêm các hàm thuần `humanizeDelay`, `formatCountdownMs`, `evaluateSessionBreak`, `recordCaptchaOutcome` vào `src/core/helpers.js`.
- [x] T002 Khai báo trạng thái `sessionBreak` và `captchaConsecutiveFails` trong `src/core/state.js`.

## Phase 2: UI Controls (Shadow DOM Settings Tab)

- [x] T003 Bổ sung `#anti-ban-jitter`, `#anti-ban-break`, `#anti-ban-run-mins`, `#anti-ban-break-mins`, `#captcha-max-fails` vào `#general-settings` trong `src/ui/panel-markup.js` và mô tả trong `src/ui/panel-controls.js`.

## Phase 3: Runtime Wiring (Jitter, Scheduled Break & CAPTCHA Guard)

- [x] T004 Cập nhật `actionInterval`, thêm `playAlertBeep()` và dọn `sessionBreak` / `captchaConsecutiveFails` trong `stop()` ở `src/core/runtime.js`.
- [x] T005 Nối CAPTCHA Failure Guard (`recordCaptchaOutcome` + `playAlertBeep()` + `stop()`) vào `src/captcha/solver.js`.
- [x] T006 Nối Scheduled Break (đếm ngược trên `#status`) và `nextDelay` Humanize Jitter vào `tick()` trong `src/core/loop.js`.

## Phase 4: Unit Tests & Build Verification

- [x] T007 Tạo `tests/anti-ban-guard.test.cjs` kiểm thử đầy đủ 3 tính năng và các ràng buộc dọn dẹp/cấu trúc UI.
- [x] T008 Chạy `node scripts/build.js --verify` đảm bảo `node --check PASS` và 100% unit test (203 cũ + mới) đạt PASS.
