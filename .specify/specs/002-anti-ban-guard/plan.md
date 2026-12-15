# Implementation Plan: Anti-Ban Humanize Jitter & Session Guard (`002-anti-ban-guard`)

**Branch**: `002-anti-ban-guard` | **Date**: 2026-12-15 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/.specify/specs/002-anti-ban-guard/spec.md)

---

## Summary

Bổ sung 3 lớp bảo vệ Anti-Ban & Session Guard (Humanize Jitter ±20%, Scheduled Break theo chu kỳ, và CAPTCHA Failure Guard kèm âm báo Web Audio API) trực tiếp trên các mô-đun hiện có trong `src/` mà không thay đổi thứ tự `MANIFEST` hay làm lệch marker slice của 203 unit test cũ.

---

## Technical Context

- **Language/Version**: JavaScript (ES2022+, Userscript IIFE) & Node.js thuần (`v24.20.0`)
- **Primary Dependencies**: Không có (0 dependency; âm báo dùng Web Audio API chuẩn trình duyệt)
- **Storage**: Tự động lưu qua `settingsControls` vào key cố định `sfl-auto-farmer-settings-v1` (tương thích 100% với `parseSettingsBackup`)
- **Testing**: `node scripts/build.js --verify` (`node --check` + 26 file test cũ + `tests/anti-ban-guard.test.cjs`)

---

## Constitution Check

| Mục Hiến pháp | Trạng thái | Đối chiếu |
|---|---|---|
| **I. Kiến trúc `src/` + `MANIFEST` + `build.js --verify`** | PASS | Sửa trực tiếp trên 6 file sẵn có trong `src/`, không đổi thứ tự `MANIFEST` |
| **II. Shadow DOM, ID duy nhất, không `data-ui-only`** | PASS | 5 control mới nằm trong `#general-settings`, có `id` duy nhất, không gắn `data-ui-only="true"`, giữ nguyên bảng màu tối |
| **IV. Humanize Jitter ±20% & Session Guard & CAPTCHA alert** | PASS | Triển khai đầy đủ cả 3 cơ chế với ngưỡng an toàn cứng và dừng an toàn kèm Web Audio beep |
| **V. Storage keys cố định & dọn sạch trong `stop()`** | PASS | Không thêm storage key mới; `sessionBreak` và `captchaConsecutiveFails` đều được reset trong `stop()` |
| **VI. Pure functions & Unit Tests** | PASS | Tách `humanizeDelay`, `formatCountdownMs`, `evaluateSessionBreak`, `recordCaptchaOutcome` thành hàm thuần trong `src/core/helpers.js` và test đầy đủ trong `tests/anti-ban-guard.test.cjs` |

---

## File Modification Plan

1. **`src/core/helpers.js`** *(cuối file, sau `pruneExpiredMaps` — giữ nguyên ranh giới slice `formatLogTime`..`SUPPORTED_POWER_SKILLS`)*:
   - Thêm 4 hàm thuần: `humanizeDelay`, `formatCountdownMs`, `evaluateSessionBreak`, `recordCaptchaOutcome`.
2. **`src/core/state.js`**:
   - Khai báo `let sessionBreak = { runStartedAt: 0, breakUntil: 0 };` và `let captchaConsecutiveFails = 0;`.
3. **`src/ui/panel-markup.js`** *(trong `#general-settings`)*:
   - Thêm `#anti-ban-jitter` (checkbox, mặc định `checked`).
   - Thêm `#anti-ban-break` (checkbox, mặc định tắt) + cặp ô số `#anti-ban-run-mins` (`45`) & `#anti-ban-break-mins` (`4`).
   - Thêm ô số `#captcha-max-fails` (`3`, kẹp `1–10`).
4. **`src/ui/panel-controls.js`**:
   - Thêm mô tả tiếng Việt vào `optionDescriptions` cho `anti-ban-jitter` và `anti-ban-break`.
5. **`src/core/runtime.js`**:
   - Cập nhật `actionInterval(candidate, applyJitter = true)`: áp dụng `humanizeDelay(base, true, 100)` khi `applyJitter && uiEl("anti-ban-jitter")?.checked`; trong listener `change` gọi `actionInterval(candidate, false)`.
   - Thêm `playAlertBeep()` (Web Audio API 3 tiếng bíp nhẹ 880Hz, bọc `try/catch` an toàn).
   - Cập nhật `stop()`: reset `sessionBreak = { runStartedAt: 0, breakUntil: 0 };` và `captchaConsecutiveFails = 0;`.
6. **`src/captcha/solver.js`**:
   - Đọc `#captcha-max-fails` (mặc định `3`).
   - Khi `runner` giải xong: nếu `ok` → `captchaConsecutiveFails = 0`; nếu `!ok` hoặc `.catch` → gọi `recordCaptchaOutcome`, cập nhật `captchaConsecutiveFails`, và nếu `shouldStop` → gọi `playAlertBeep()` + `stop(...)`.
   - Khi `tryContinueCaptchaSuccess` bấm `Continue` thành công → reset `captchaConsecutiveFails = 0`.
7. **`src/core/loop.js`**:
   - Trong `tick()`: kiểm tra Scheduled Break qua `evaluateSessionBreak` (khi đang nghỉ hoặc khi không có task dở dang/saving/pending/power); nếu đang nghỉ thì cập nhật `#status` với `formatCountdownMs`, đặt `nextDelay` và thoát tick.
   - Trong `finally` của `tick()`: áp dụng `humanizeDelay(nextDelay, true, 10)` khi `#anti-ban-jitter` đang bật.
8. **`tests/anti-ban-guard.test.cjs`**:
   - Unit test cho `humanizeDelay`, `evaluateSessionBreak` & `formatCountdownMs`, `recordCaptchaOutcome`, kiểm tra `stop()` dọn sạch trạng thái và các control mới có mặt trong `sunflower_land_auto_farmer.js`.
