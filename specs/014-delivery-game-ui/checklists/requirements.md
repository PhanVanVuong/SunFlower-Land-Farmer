# Specification Quality Checklist: 014-delivery-game-ui

- [x] Không chứa thông tin nhạy cảm hoặc giả định chưa xác thực về asset.
- [x] Bao phủ đủ 4 nhánh quyết định đã chốt qua `/grill-me` (Dark theme + layout game, card gọn + detail panel cố định, lưới 3/4 cột, nút nhanh Giao ngay / Skip / Tắt-Bật NPC).
- [x] Ràng buộc rõ tính tương thích ngược với cấu hình `localStorage` và backup JSON.
- [x] Xác định rõ giới hạn thao tác thủ công (bỏ qua bộ lọc lời/lỗ & blacklist của bot, vẫn giữ chặn game: thiếu món, chưa mở, ban FLOWER, thiếu Cropkeeper).
- [x] Xử lý rõ trường hợp bấm thao tác thủ công khi bot đang tắt (`!running`) bằng `deliveryManualPoll` và dọn sạch trong `stop()`.
- [x] Xác định rõ cơ chế nhận diện vé mùa (`Duende Cap`, `Shiny Feather`, `Salt Rock`) và fallback `Tickets`.
- [x] Xác định rõ toàn bộ 24 NPC avatar URI được tính từ nguồn game `NPC_WEARABLES` + `ITEM_IDS`.
- [x] Đảm bảo không phá vỡ các mốc slice của `tests/delivery.test.cjs` và `tests/assets-verify.test.cjs`.
- [x] Đảm bảo CSP-safe: không dùng inline `onerror=` hay `.onerror =` mới trong `renderDeliveryOrders`.
- [x] Đảm bảo không phát sinh ký tự emoji lỗi `🪨` / `🪙`.
- [x] Mọi nút thao tác tạm thời trên UI gắn `data-ui-only="true"`.
- [x] Toàn bộ chữ UI và log dùng tiếng Việt có dấu; tên vật phẩm/NPC/event giữ nguyên tiếng Anh gốc.
- [x] Hỗ trợ đầy đủ chế độ chuẩn (`320px`, 3 cột) và mở rộng (`400px` `data-wide`, 4 cột).
- [x] Quy định rõ cập nhật tức thì khi bấm thanh lọc `#delivery-filter-bar`.
- [x] Định nghĩa rõ tiêu chí chấp nhận qua `node scripts/build.js --version 1.5.60 --verify`.
- [x] Trạng thái sau build là `Not verified in-game` cho đến khi người dùng kiểm chứng trực tiếp trên Tampermonkey.
