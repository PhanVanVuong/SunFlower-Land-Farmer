# Implementation Plan: Sửa lỗi vòng lặp mở/đóng Aging Shed khi chạy Delivery (`003-fix-aging-shed-delivery-loop`)

**Branch**: `003-fix-aging-shed-delivery-loop` | **Date**: 2026-12-15 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/.specify/specs/003-fix-aging-shed-delivery-loop/spec.md)

---

## Summary

Sửa triệt để vòng lặp mở/đóng Aging Shed bằng 4 thay đổi đồng bộ:
1. Thêm `saltDeferUntil` (module-level `Map`) và bộ hàm thuần `saltDeferKey` / `saltIsDeferred` / `saltCanStartJob` trong `src/modules/salt-and-compost.js` (nằm gọn trong ranh giới slice `saltWork`..`tickSalt` để tương thích 100% với `tests/salt-work.test.cjs`).
2. Sửa điều kiện đóng sớm ở dòng 450 & 474 của `tickSalt()` để chấp nhận `isDeliverySalt` khi `#auto-salt` tắt, đồng thời chuyển tab trực tiếp (`agingRack <-> spiceRack`) khi còn yêu cầu Delivery/Auto-Salt khác trên rack còn lại.
3. Nâng cấp `deliverySaltRequest` hỗ trợ danh sách nhiều yêu cầu Aging Shed (`requests: [...]`) và cập nhật pre-flight check trong `deliveryFindCookCandidate()` (tính `Ager`, slot trống từng rack, `saltDeferUntil`).
4. Dọn sạch `saltDeferUntil` trong `stop()` (`src/core/runtime.js`) và prune định kỳ trong `src/core/loop.js`, bổ sung `tests/salt-aging.test.cjs` và chạy `node scripts/build.js --verify`.

---

## Constitution Check

| Mục Hiến pháp | Trạng thái | Đối chiếu |
|---|---|---|
| **I. Kiến trúc `src/` + `MANIFEST` + `build.js --verify`** | PASS | Không thêm file mới vào `MANIFEST`, sửa trực tiếp trên `src/` và verify bằng `node scripts/build.js --verify` |
| **III. Unified Building Task Runner (`open -> select -> act -> verify -> close`)** | PASS | Giữ nguyên vòng đời chuẩn, chuyển tab trực tiếp trong dialog đang mở thay vì đóng/mở lặp |
| **V. Quản lý State & dọn dẹp trong `stop()`** | PASS | `saltDeferUntil` được prune trong `tick()` và `.clear()` sạch sẽ trong `stop()` |
| **VI. Pure functions & Unit Tests** | PASS | Tách hàm thuần `saltDeferKey`, `saltIsDeferred`, `saltCanStartJob` và kiểm thử độc lập trong `tests/salt-aging.test.cjs` |

---

## File Modification Plan

1. **`src/modules/salt-and-compost.js`**:
   - Khai báo `const saltDeferUntil = new Map();` cạnh `saltTask` (dòng 156).
   - Đặt các hàm thuần `saltDeferKey(rack, recipe)`, `saltIsDeferred(deferMap, rack, recipe, now)`, `saltCanStartJob(game, rack, recipe, agingCap, now, deferMap)` ngay sau `saltWork` và trước `tickSalt` (JS function hoisting giúp `saltWork` gọi trực tiếp, đồng thời nằm trọn trong slice `tests/salt-work.test.cjs`!).
   - Trong `saltWork(game, now = Date.now())`:
     - Thu hoạch (`Collect`) luôn ưu tiên trước trên cả `aging` và `spice` (giữ nguyên giá trị trả về `{ action: "Collect", id: readySpice.id }` cho `spice` để không vỡ `tests/salt-work.test.cjs`).
     - Với `deliverySaltRequest`: chuẩn hóa thành danh sách `reqs = Array.isArray(deliverySaltRequest.requests) ? deliverySaltRequest.requests : [deliverySaltRequest]`; lọc bỏ `collectOnly`, duyệt từng `req`, chỉ chọn món khi chưa đủ tồn kho+đang chạy (`owned + queued < needed` nếu có `needed`) và `saltCanStartJob(...)` trả về `true`.
     - Với chế độ `#auto-salt` thường: gọi `saltCanStartJob(...)` cho cá ưu tiên (`aging`) và `Refined Salt` (`spice`).
   - Trong `tickSalt()`:
     - Thay `!uiEl("auto-salt").checked` ở dòng 450 và 474 bằng `const saltActive = uiEl("auto-salt").checked || isDeliverySalt;`.
     - Sau khi `verify` xác nhận xong 1 job (`line 450`): gọi `saltWork(game)` khi `saltActive` là `true`; nếu còn job kế tiếp thì chuyển thẳng `"tab"` (nếu khác rack) hoặc `"select"` (nếu cùng rack), cập nhật đầy đủ `task.deliveryItem = next.deliveryItem`.
     - Ở bước `act` khi không bấm được nút `Start` / `Start Aging`: lưu `saltDeferUntil.set(saltDeferKey(task.rack || "spice", task.recipe || "Refined Salt"), deferAt)` (ngoài `saltTask`!) và nếu có `task.deliveryItem` thì đặt `deliveryCookBlocked.set(task.deliveryItem, deferAt)`.
     - Nếu `task.stage === "close"` đóng dialog xong: giữ nguyên `saltDeferUntil` (không xóa!), chỉ đặt `nextSaltCheck = Date.now() + 3000` (hoặc `defer` nếu toàn bộ rack đều đang chờ) để rack còn lại không bị kẹt.
2. **`src/modules/delivery.js`**:
   - Thêm helper `deliveryAgingCandidates(orders, game, cfg, now)` (hoặc gom danh sách Aging Shed candidates ngay trong `deliveryFindCookCandidate`) để:
     - Kiểm tra pre-flight `saltCanStartJob` (tính đúng `Ager` multiplier, slot trống trên rack `aging`/`spice`, và `saltDeferUntil`) trước khi chọn món Aging Shed.
     - Khi có nhiều đơn/món Delivery cần Aging Shed trên 1 hoặc cả 2 rack (`aging` & `spice`), gắn toàn bộ danh sách khả thi vào `requests` của `deliverySaltRequest` để `tickSalt` xử lý nối tiếp trong 1 lần mở nhà.
3. **`src/core/runtime.js`**:
   - Trong `stop()`: thêm `if (typeof saltDeferUntil !== "undefined") saltDeferUntil.clear();`.
4. **`src/core/loop.js`**:
   - Đưa `saltDeferUntil` vào danh sách `maps` của `pruneExpiredMaps`.
5. **`tests/salt-aging.test.cjs`**:
   - Test hàm thuần `saltCanStartJob`, `saltIsDeferred` (kiểm tra đủ nguyên liệu theo `Ager`, slot trống từng rack, defer theo `rack:recipe`).
   - Test `saltWork` + `tickSalt` khi `#auto-salt` tắt nhưng có `deliverySaltRequest` (không tự đóng ở bước `select`).
   - Test khi nút `Start Aging` thất bại → lưu `saltDeferUntil` ở cấp module → đóng dialog xong `saltWork` không mở lại món bị defer nhưng vẫn chạy được món ở rack còn lại.
   - Test Delivery cần đồng thời `Aged Tuna` (`aging`) và `Refined Salt` (`spice`) → chuyển tab trực tiếp từ `agingRack` sang `spiceRack` trong cùng 1 dialog mà không đóng.
