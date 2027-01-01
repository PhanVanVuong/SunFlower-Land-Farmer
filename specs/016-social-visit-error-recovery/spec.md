# Feature Specification: Tự phục hồi khi lỗi thăm farm bạn bè (HTTP 500 / Failed)

**Feature Branch**: `016-social-visit-error-recovery`  
**Created**: 2027-01-01  
**Status**: Approved  
**Target Version**: `v1.5.64`

## User Scenarios & Testing

### User Story 1 — Tự thoát & bỏ qua farm lỗi `500` / `landToVisitNotFound` / `visitingFailed` / timeout (Priority: P1)
Khi bot chạy danh sách **Bạn bè (Help farm)** và gặp farm bị server trả HTTP `500` (`landToVisitNotFound`), lỗi tải (`visitingFailed`) hoặc quá hạn `25s`, bot không tắt toàn bộ tool mà tự gửi `END_VISIT`, đổi hash về `#/`, xác nhận đã về farm nhà (`playing`) rồi bỏ qua farm lỗi và tiếp tục các farm còn lại (không đánh dấu `socialDoneToday` để lần chạy lại sau vẫn thử lại được).

### User Story 2 — Tự phục hồi khi lỗi `helpingFarmFailed` / `cheeringFarmVisitingFailed` (Priority: P1)
Khi đang ở farm bạn bè mà gửi Help/Cheers bị server báo lỗi (`helpingFarmFailed` hoặc `cheeringFarmVisitingFailed`), bot ghi log cảnh báo, gửi `CONTINUE` để quay lại trạng thái `visiting`, sau đó chuyển sang `return` (`END_VISIT` → `home`) để quay về farm nhà an toàn và sang farm kế tiếp thay vì tắt bot giữa chừng.

### User Story 3 — Không khóa nhầm phiên khi dừng giữa chừng & chuẩn hóa kiểm tra URL (Priority: P1)
Khi bị dừng giữa chừng do mất mạng, CAPTCHA, chuyển trang thủ công hoặc timeout 120s, bot xóa khóa `task.key` tạm trong `localStorage` và reset `socialLastKey` để người dùng bật lại không bị bỏ qua các farm còn lại; đồng thời chuẩn hóa so sánh URL `/play/` ↔ `/play/#/` và chấp nhận hash `#/visit/<target>` của chính bot.

### User Story 4 — Kiểm thử tự động (Priority: P2)
Bổ sung unit test trong `tests/social.test.cjs` cho `landToVisitNotFound`, `helpingFarmFailed`, `cheeringFarmVisitingFailed` và dọn `localStorage` khi abort giữa chừng; kiểm chứng qua `node scripts/build.js --version 1.5.64 --verify`.

## Functional Requirements

- **FR-001**: Gỡ nhánh `stop()` sớm cho `landToVisitNotFound` và thay bằng `abortVisitAndSkip(msg)` gửi `END_VISIT` + đưa `location.hash = "#/"` + `advance("home")`.
- **FR-002**: Xử lý `helpingFarmFailed` và `cheeringFarmVisitingFailed` bằng `CONTINUE` → `advance("return")` để thoát về farm nhà rồi đi tiếp farm kế tiếp.
- **FR-003**: Xử lý `visitingFailed` và timeout `25s` ở bước `loaded` thông qua `abortVisitAndSkip(...)` thay vì nhảy trực tiếp sang `next` khi game chưa ở `playing`.
- **FR-004**: Dọn `localStorage.removeItem(task.key)` và `socialLastKey = ""` khi dừng giữa chừng do mất mạng / CAPTCHA / chuyển trang thủ công / timeout.
- **FR-005**: Chuẩn hóa so sánh URL `/play/` ↔ `/play/#/` và cho phép `#/visit/<target>` trong các bước thăm farm hợp lệ.

## Success Criteria

- `node scripts/build.js --version 1.5.64 --verify` thoát mã `0`, `node --check` PASS, 100% unit test PASS.
