# Feature Specification: Sửa lỗi vòng lặp mở/đóng Aging Shed khi chạy Delivery (`003-fix-aging-shed-delivery-loop`)

**Feature Branch**: `003-fix-aging-shed-delivery-loop`

**Created**: 2026-12-15

**Status**: Completed — Đã sửa tận gốc & xác minh 211/211 PASS

**Input**: Khắc phục tận gốc vòng lặp mở/đóng dialog Aging Shed khi đơn Delivery yêu cầu đồng thời `Aged Tuna` (tab Aging) và `Refined Salt` (tab Spice), tuân thủ Hiến pháp Mục III, V, VI.

---

## Root Cause Analysis (từ điều tra mã nguồn)

1. **Đóng ngay khi `#auto-salt` tắt (`src/modules/salt-and-compost.js` dòng 450 & 474)**:
   - `tickSalt()` cho phép mở Aging Shed khi `isDeliverySalt` là `true` dù `#auto-salt` đang tắt, nhưng ngay khi mở xong dialog ở bước `select`, dòng 474 lại kiểm tra `if (!uiEl("auto-salt").checked || !saltWork(game)) { task.stage = "close"; return true; }`. Kết quả: vừa mở dialog đã tự đóng ngay mà không bấm Start, sau đó `tickDelivery` lại kích mở tiếp → vòng lặp vô tận.
2. **Mốc hoãn `deferUntil` bị mất khi đóng dialog**:
   - `task.deferUntil` được lưu trên object `saltTask` vốn bị gán `null` khi đóng/timeout, và không tách theo từng `rack:recipe`. Khi một món không bấm Start được, đóng dialog xong `tickDelivery` gọi lại sẽ mở lại ngay lập tức hoặc chặn nhầm cả rack còn lại.
3. **Thiếu Pre-flight Check đầy đủ trước khi mở Aging Shed**:
   - `deliveryFindCookCandidate()` chưa tính hệ số skill `Ager` (`mult = ager ? ager + 1 : 1`), chưa kiểm tra slot trống trên đúng rack (`aging` vs `spice`), và chưa kiểm tra `saltDeferUntil`. Khi rack `aging` đầy hoặc thiếu nguyên liệu theo `Ager`, Delivery vẫn chọn `Aged Tuna` và bỏ qua `Refined Salt` đang có slot trống ở rack `spice`.
4. **Chưa gom và chuyển tab trực tiếp khi Delivery cần cả 2 tab (`aging` & `spice`)**:
   - `deliverySaltRequest` chỉ giữ 1 yêu cầu đơn lẻ và dòng 450 không tiếp tục xử lý yêu cầu Delivery kế tiếp sau `verify`, nên bot phải đóng dialog rồi mở lại thay vì chuyển thẳng `agingRack <-> spiceRack`.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Không mở/đóng lặp Aging Shed khi `#auto-salt` tắt hoặc không thể Start (Priority: P1)

Khi đơn Delivery yêu cầu chế biến món trong Aging Shed (`Aged Tuna`, `Refined Salt`...) dù `#auto-salt` đang tắt, bot mở nhà và thực thi Start bình thường thay vì tự đóng ngay; nếu nút Start không khả dụng thì lưu `saltDeferUntil` theo `rack:recipe` ở cấp module để không mở lặp.

**Acceptance Scenarios**:

1. **Given** `#auto-salt` đang tắt và `deliverySaltRequest` yêu cầu `Aged Tuna` (đủ `Tuna` + `Salt`, còn slot `aging`), **When** `tickSalt` mở dialog và sang `select` → `act`, **Then** bot chọn `Tuna` và bấm `Start Aging`, KHÔNG tự đóng ngay ở bước `select`.
2. **Given** nút `Start Aging` không khả dụng khi ở bước `act`, **When** `tickSalt` đóng dialog và xóa `saltTask = null`, **Then** mốc hoãn vẫn được lưu trong `saltDeferUntil` ở cấp module theo khóa `aging:Tuna`, và `saltWork(game)` bỏ qua món này cho tới khi hết hạn hoãn.

---

### User Story 2 - Pre-flight Check trước khi mở Aging Shed (Priority: P1)

Trước khi mở Aging Shed cho nhu cầu Delivery hoặc chạy thường, `saltCanStartJob()` kiểm tra chắc chắn: Aging Shed đã đặt & sẵn sàng, đúng rack còn slot trống (`agingCap` / `slots`), đủ nguyên liệu theo hệ số `Ager` (`Tuna` + `Salt` cho Aging; `10 * mult Salt` cho Refined Salt), và chưa bị hoãn trong `saltDeferUntil`.

**Acceptance Scenarios**:

1. **Given** thiếu `Salt` hoặc thiếu `Tuna` (tính cả hệ số `Ager`), hoặc rack đã đầy slot, **When** `saltCanStartJob` / `saltWork` chạy, **Then** trả về `false` / `null` và không mở dialog Aging Shed.
2. **Given** rack `aging` đã đầy slot nhưng rack `spice` còn slot trống và đủ `Salt`, và Delivery cần cả `Aged Tuna` lẫn `Refined Salt`, **When** `saltWork` / `deliveryFindCookCandidate` chọn việc, **Then** bỏ qua `Aged Tuna` và chọn ngay `Refined Salt`.

---

### User Story 3 - Chuyển tab trực tiếp (`agingRack <-> spiceRack`) khi Delivery cần đồng thời cả 2 tab (Priority: P2)

Khi Delivery yêu cầu cả `Aged Tuna` (tab `aging`) và `Refined Salt` (tab `spice`), bot ưu tiên thu hoạch mẻ xong trước, sau đó Start món đủ điều kiện và khi xác nhận xong món 1 thì chuyển tab trực tiếp ngay trong dialog đang mở sang rack còn lại mà không đóng ra mở lại.

**Acceptance Scenarios**:

1. **Given** dialog Aging Shed đang mở ở tab `agingRack` và vừa xác nhận `Start` cho `Aged Tuna`, đồng thời Delivery vẫn cần `Refined Salt` (đủ `Salt`, còn slot `spice`), **When** `tickSalt` xử lý xong bước `verify`, **Then** `task.stage` chuyển sang `"tab"`, `task.rack = "spice"`, `task.recipe = "Refined Salt"` (KHÔNG chuyển sang `"close"`).

---

## Requirements *(mandatory)*

- **FR-001**: Lưu `saltDeferUntil` (Map theo khóa `rack:recipe`) ở cấp module trong `src/modules/salt-and-compost.js`, dọn sạch trong `stop()` và tự prune các mục hết hạn.
- **FR-002**: Tách hàm thuần `saltDeferKey`, `saltIsDeferred`, `saltCanStartJob` để kiểm tra pre-flight (đặt nhà, còn slot, đủ nguyên liệu theo `Ager`, chưa bị defer) trước khi mở Aging Shed.
- **FR-003**: Cho phép `tickSalt` tiếp tục chạy khi `isDeliverySalt` là `true` kể cả khi `#auto-salt` tắt; hỗ trợ nhiều yêu cầu Delivery đồng thời trên cả `aging` và `spice` và chuyển tab trực tiếp trong cùng dialog sau `verify`.
- **FR-004**: Cập nhật `deliveryFindCookCandidate` kiểm tra đúng hệ số `Ager`, slot trống trên rack và `saltDeferUntil` khi chọn ứng viên Aging Shed cho Delivery.
- **FR-005**: Bổ sung bộ unit test `tests/salt-aging.test.cjs` và vượt qua `node scripts/build.js --verify` (exit code 0, 100% test cũ và mới PASS).
