# Tasks: Sửa lỗi vòng lặp mở/đóng Aging Shed khi chạy Delivery (`003-fix-aging-shed-delivery-loop`)

**Input**: [spec.md](file:///e:/sunflower-land-famer/.specify/specs/003-fix-aging-shed-delivery-loop/spec.md), [plan.md](file:///e:/sunflower-land-famer/.specify/specs/003-fix-aging-shed-delivery-loop/plan.md)

- [x] T001 Thêm `saltDeferUntil` ở cấp module và các hàm thuần `saltDeferKey`, `saltIsDeferred`, `saltCanStartJob` vào `src/modules/salt-and-compost.js`.
- [x] T002 Cập nhật `saltWork()` và `tickSalt()` trong `src/modules/salt-and-compost.js`: sửa điều kiện đóng sớm khi `#auto-salt` tắt + `isDeliverySalt`, lưu `saltDeferUntil` ngoài `saltTask`, hỗ trợ chuyển tab trực tiếp giữa `agingRack` và `spiceRack` khi có nhiều yêu cầu Delivery.
- [x] T003 Cập nhật `deliveryFindCookCandidate()` và `tickDelivery()` trong `src/modules/delivery.js` để kiểm tra pre-flight (`Ager`, slot trống, `saltDeferUntil`) và truyền đủ danh sách yêu cầu Aging Shed (cả `aging` và `spice`) sang `deliverySaltRequest`.
- [x] T004 Dọn sạch `saltDeferUntil` trong `stop()` (`src/core/runtime.js`) và bổ sung vào `pruneExpiredMaps` (`src/core/loop.js`).
- [x] T005 Tạo `tests/salt-aging.test.cjs` kiểm thử toàn bộ hàm thuần, defer ngoài `saltTask`, `#auto-salt` tắt với Delivery, và chuyển tab trực tiếp giữa 2 rack.
- [x] T006 Chạy `node scripts/build.js --verify` đảm bảo exit code 0 và 100% test cũ & mới PASS.
