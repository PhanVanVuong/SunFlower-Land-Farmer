# Feature Specification: Anti-Ban Humanize Jitter & Session Guard (`002-anti-ban-guard`)

**Feature Branch**: `002-anti-ban-guard`

**Created**: 2026-12-15

**Status**: Completed — Đã triển khai & xác minh 207/207 PASS

**Input**: Triển khai Anti-Ban Humanize Jitter (`#anti-ban-jitter`), Scheduled Break (`#anti-ban-break`), và CAPTCHA Failure Guard (`#captcha-max-fails` + Web Audio API alert beep) tuân thủ Hiến pháp Mục IV, V, VI.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dao động nhịp thao tác tự nhiên (Humanize Jitter) (Priority: P1)

Là người chơi treo máy, tôi muốn các khoảng nghỉ giữa các tick (`nextDelay`) và thao tác trồng/bón/thu (`actionInterval`) tự động dao động ngẫu nhiên trong khoảng ±20% (`0.80–1.20`) khi bật `#anti-ban-jitter` (mặc định bật) để tránh nhịp máy móc cố định, nhưng vẫn giữ ngưỡng an toàn cứng tối thiểu.

**Why this priority**: Giảm ngay hành vi lặp đều đặn bất thường ở mọi vòng lặp thao tác chính (Hiến pháp Mục IV).

**Independent Test**: Gọi hàm thuần `humanizeDelay(baseMs, enabled, minMs, rng)` với `rng = () => 0`, `0.5`, `1` và kiểm chứng biên `0.80x`, `1.00x`, `1.20x`, ngưỡng tối thiểu cứng `minMs` và trạng thái tắt jitter.

**Acceptance Scenarios**:

1. **Given** `#anti-ban-jitter` đang bật (mặc định), **When** bot tính `actionInterval` hoặc lên lịch `nextDelay`, **Then** giá trị thực tế nằm trong `[max(minMs, round(base * 0.80)), round(base * 1.20)]`.
2. **Given** người dùng chỉnh giá trị trong ô `#grow-interval` / `#harvest-interval` / `#fertilizer-interval`, **When** sự kiện `change` kích hoạt, **Then** giá trị hiển thị trong ô nhập giữ nguyên số chuẩn hóa (không bị jitter ghi đè vào ô nhập).
3. **Given** `#anti-ban-jitter` bị tắt, **When** tính độ trễ, **Then** giữ đúng giá trị gốc không dao động.

---

### User Story 2 - Nghỉ giải lao theo chu kỳ (Scheduled Break) (Priority: P2)

Là người chơi treo máy dài giờ, tôi muốn có tùy chọn bật nghỉ giải lao theo chu kỳ `#anti-ban-break` (mặc định tắt, mặc định chạy 45 phút / nghỉ 4 phút), hiển thị đếm ngược `MM:SS` trực tiếp trên `#status` khi đang nghỉ và dọn sạch trạng thái khi bấm Dừng (`stop()`).

**Why this priority**: Giảm rủi ro treo liên tục 24/24 mà không làm gián đoạn giữa chừng các hộp thoại/lưu game đang chạy dở.

**Independent Test**: Gọi hàm thuần `evaluateSessionBreak(state, now, enabled, runMins, breakMins)` qua trọn vòng đời: bắt đầu chạy → hết `runMins` chuyển sang nghỉ → đếm ngược trong `breakMins` → hết nghỉ tự quay lại chu kỳ chạy mới; kiểm tra `stop()` xóa sạch `sessionBreak`.

**Acceptance Scenarios**:

1. **Given** `#anti-ban-break` đang tắt (mặc định), **When** bot chạy quá 45 phút, **Then** không kích hoạt nghỉ giải lao.
2. **Given** `#anti-ban-break` đang bật (45 phút chạy / 4 phút nghỉ) và không có task công trình/lưu game dở dang, **When** thời gian chạy chạm 45 phút, **Then** bot chuyển sang trạng thái nghỉ, hiển thị `Đang nghỉ giải lao (Session Guard): còn MM:SS.` trên `#status` và tạm ngừng gửi thao tác game.
3. **Given** bot đang trong giờ nghỉ giải lao, **When** hết 4 phút nghỉ, **Then** bot ghi log tiếp tục và chạy bình thường chu kỳ mới.
4. **Given** bot đang chạy hoặc đang nghỉ giải lao, **When** `stop()` được gọi, **Then** `sessionBreak` được đặt lại `{ runStartedAt: 0, breakUntil: 0 }`.

---

### User Story 3 - Chặn chuỗi lỗi CAPTCHA liên tiếp kèm âm báo (CAPTCHA Failure Guard) (Priority: P1)

Là người chơi dùng tính năng tự giải CAPTCHA, tôi muốn bot đếm số lần giải CAPTCHA thất bại liên tiếp, tự reset về `0` khi giải thành công, và khi đạt ngưỡng `#captcha-max-fails` (mặc định `3`) thì tự động gọi `stop(...)` kèm phát âm báo Web Audio API để tôi xử lý thủ công thay vì lặp vô hạn.

**Why this priority**: Ngăn vòng lặp giải CAPTCHA sai liên tục gây khóa phiên hoặc mất kiểm soát (Hiến pháp Mục IV).

**Independent Test**: Gọi hàm thuần `recordCaptchaOutcome(prevFails, solved, maxFails)` cho các chuỗi thất bại `1 → 2 → 3 (shouldStop: true)`, reset về `0` khi `solved: true`, và kiểm tra `playAlertBeep()` an toàn cả khi trình duyệt không có `AudioContext`.

**Acceptance Scenarios**:

1. **Given** `#captcha-max-fails` là `3` và bot giải CAPTCHA thất bại 2 lần liên tiếp rồi giải thành công lần 3, **When** lần 3 thành công, **Then** bộ đếm `captchaConsecutiveFails` reset về `0` và bot không dừng.
2. **Given** `#captcha-max-fails` là `3`, **When** bot giải CAPTCHA thất bại 3 lần liên tiếp (trả về `false` hoặc throw lỗi), **Then** bot phát âm báo Web Audio API (`playAlertBeep()`) và gọi `stop(...)` với thông báo tiếng Việt rõ nguyên nhân.
3. **Given** `stop()` được gọi, **Then** `captchaConsecutiveFails` được reset về `0`.

---

### Edge Cases

- **Tương thích ngược với 203 unit test cũ**: Trong sandbox test tối giản (`serial-actions.test.cjs`, `speed-save.test.cjs`), `uiEl("anti-ban-jitter")` hoặc `uiEl("anti-ban-break")` trả về `null` → không bật jitter/break ngoài ý muốn để không gây flaky test.
- **Trình duyệt chặn hoặc thiếu `AudioContext`**: `playAlertBeep()` bọc `try/catch` an toàn, không bao giờ ném lỗi làm ngăn `stop()`.
- **Ngưỡng nhập sai / ngoài miền**: `#anti-ban-run-mins` kẹp `[5, 240]` (mặc định `45`), `#anti-ban-break-mins` kẹp `[1, 60]` (mặc định `4`), `#captcha-max-fails` kẹp `[1, 10]` (mặc định `3`).
- **Tương thích sao lưu JSON (`parseSettingsBackup`)**: Tất cả 5 control mới nằm trong `controls` với `id` duy nhất và không gắn `data-ui-only="true"`, tự động lưu/khôi phục mà không đổi schema `SETTINGS_BACKUP_KEYS`.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Cung cấp hàm thuần `humanizeDelay(baseMs, enabled, minMs, rng)` dao động ±20% (`[0.80, 1.20]`) và áp dụng cho `actionInterval` (ngưỡng cứng `100ms`, không jitter khi ghi lại giá trị ô input) và `nextDelay` trong `tick()` (ngưỡng cứng `10ms`) khi `#anti-ban-jitter` bật.
- **FR-002**: Cung cấp hàm thuần `evaluateSessionBreak(state, now, enabled, runMins, breakMins)` và `formatCountdownMs(ms)` để quản lý chu kỳ chạy/nghỉ khi `#anti-ban-break` bật, hiển thị đếm ngược trên `#status`, chỉ bắt đầu nghỉ khi không vướng task công trình/lưu game đang dở, và xóa sạch trong `stop()`.
- **FR-003**: Cung cấp hàm thuần `recordCaptchaOutcome(prevFails, solved, maxFails)` và helper âm báo Web Audio API `playAlertBeep()`, nối vào `trySolveCaptcha` & `tryContinueCaptchaSuccess` để đếm lỗi liên tiếp, reset khi thành công, và gọi `playAlertBeep()` + `stop(...)` khi đạt ngưỡng `#captcha-max-fails`.
- **FR-004**: Bổ sung các control cấu hình vào tab Cài đặt (`#general-settings` trong `src/ui/panel-markup.js`) với giá trị mặc định: `#anti-ban-jitter` (bật), `#anti-ban-break` (tắt), `#anti-ban-run-mins` (`45`), `#anti-ban-break-mins` (`4`), `#captcha-max-fails` (`3`).
- **FR-005**: Bảo toàn 100% thứ tự `MANIFEST` trong `scripts/build.js` và toàn bộ marker slice của 203 unit test cũ; thêm bộ test mới `tests/anti-ban-guard.test.cjs` và vượt qua `node scripts/build.js --verify`.

---

## Success Criteria *(mandatory)*

- **SC-001**: `node scripts/build.js --verify` đạt exit code `0` với `node --check PASS` và **100% unit test PASS** (203 test cũ + toàn bộ test mới trong `tests/anti-ban-guard.test.cjs`).
- **SC-002**: Không phát sinh file mới ngoài `src/`/`tests/`/`.specify/`, không thay đổi thứ tự `MANIFEST` hay phá vỡ `parseSettingsBackup`.
