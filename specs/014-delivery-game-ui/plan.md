# Implementation Plan: 014-delivery-game-ui

**Target Version**: `1.5.60`  
**Modules Affected**: `src/ui/panel-markup.js`, `src/modules/delivery.js`, `src/ui/panel-controls.js`, `src/core/runtime.js`, `tests/delivery.test.cjs`, `tests/assets-verify.test.cjs`, `src/meta.js`, `sunflower_land_auto_farmer.js`

## Constitution Check (`.specify/memory/constitution.md` v1.0.0)

1. **I. Mục tiêu & Kiến trúc phát hành** — **PASS**: Chỉ chỉnh sửa trong `src/` và `tests/`, không sửa tay file bundle; build & verify qua `node scripts/build.js --version 1.5.60 --verify`; giữ nguyên thứ tự `MANIFEST` và toàn bộ mốc slice test; UI/log tiếng Việt có dấu.
2. **II. Giao diện Shadow DOM & Preset nhanh** — **PASS**: Giữ nguyên Shadow DOM `#sfl-auto-farmer`, giữ nguyên bảng màu Dark (`--bg: #101b1b`, `--card: #172625`, `--accent: #b4e181`, `--line: #344a44`); mọi nút tạm thời trong `#delivery-detail-panel` gắn `data-ui-only="true"`; hỗ trợ đầy đủ 320px (3 cột), 400px `data-wide` (4 cột) và thu gọn.
3. **III. Tương tác Game & Chuẩn hóa Task** — **PASS**: `deliveryManualAction` đọc live state qua `fibers(reactRoot())` → `gameContext()`, kiểm tra `visitorId === undefined`, `snapshot.matches("playing")`, `!errorDialogSnapshot().blocked`, `!danger()`, dùng `bridge?.dispatch || service.send`, lưu `deliveryTask` và chờ xác nhận state thực tế.
4. **IV. Anti-Ban & Session Guard** — **PASS**: Thao tác thủ công chỉ chạy khi người dùng chủ động bấm nút, có khóa chống gửi trùng (`deliveryTask`) và không tự chuỗi sang đơn khác khi `Auto Delivery` đang tắt.
5. **V. Quản lý State, Lưu trữ & Hiệu năng** — **PASS**: Không thêm/đổi storage key; giữ nguyên định dạng `deliveryDisabledNpcs` trong `localStorage` và backup JSON; `renderDeliveryOrders` vẫn bỏ qua khi tab ẩn / thu gọn / tab khác đóng và dùng chữ ký `deliveryRenderSig` tránh dựng lại DOM thừa; `stop()` giải phóng `deliveryManualPoll`.
6. **VI. Tiêu chuẩn Kiểm thử & Bàn giao** — **PASS**: Bổ sung unit test đầy đủ cho 24 NPC URI, lịch vé mùa, `deliveryManualDeliverBlockReason`, `deliveryManualAction`, `deliveryToggleNpc`, và kiểm tra asset + CSP-safe trong `tests/assets-verify.test.cjs`.
