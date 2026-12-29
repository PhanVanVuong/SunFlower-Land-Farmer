# Feature Specification: Giao diện Bảng Delivery Kiểu Trong Game

**Feature Branch**: `014-delivery-game-ui`  
**Created**: 2026-12-30  
**Status**: Approved  
**Target Version**: `v1.5.60`

## User Scenarios & Testing

### User Story 1 — Lưới thẻ đơn hàng giống game kèm avatar NPC động (Priority: P1)
Người chơi mở tab **Đơn** (`Delivery`) muốn nhìn nhanh danh sách đơn hàng theo bố cục trực quan giống bảng Delivery trong game Sunflower Land (avatar NPC động bên trái, icon vật phẩm yêu cầu kèm số lượng nhỏ bên phải, thanh đáy hiển thị dấu tích xanh hoặc số thưởng kèm icon, tim đỏ góc trên phải khi kho đã đủ món), đồng thời vẫn giữ tông màu tối đồng bộ của Auto Farmer và tag lời/lỗ P2P gọn.

**Acceptance Scenarios**:
1. Khi panel ở chế độ thường (`320px`), lưới đơn hiển thị **3 cột**; khi bật chế độ mở rộng (`:host([data-wide])`, `400px`), lưới tự mở rộng thành **4 cột**.
2. Cả 24 NPC giao đơn hiển thị avatar động qua endpoint `animated_webp/.../idle-small` của Sunflower Land và tự fallback sang `npcs/silhouette.webp` bằng JS listener CSP-safe khi CDN lỗi.
3. Đơn đã giao hiện thanh đáy xanh lá với icon `icons/confirm.png`; đơn sẵn sàng hiện thanh đáy vàng cam với số thưởng + icon và tim đỏ `delivery_heart.webp` góc trên phải; đơn bị bot chặn hiện số thưởng + icon trên thanh đáy đỏ/xám tối để phân biệt ngay.

### User Story 2 — Tiêu đề nhóm vé mùa động & huy chương đỏ (Priority: P1)
Tiêu đề các nhóm đơn (`FLOWER`, `Coins`, nhóm vé mùa hiện tại) hiển thị dạng pill kèm icon chuẩn của game và huy chương đỏ (`red_medal_short.webp`). Nhóm vé tự nhận tên và icon theo mùa hiện tại (ví dụ: `Duende Cap` + `beetle_wing.webp` cho mùa *Cave Dwellers*), fallback về `Tickets` + `ticket.png` khi sang mùa mới chưa có ánh xạ.

### User Story 3 — Chọn thẻ đơn & Khung chi tiết cố định kèm thao tác nhanh (Priority: P1)
Khi người chơi bấm vào bất kỳ thẻ đơn nào, thẻ được đánh dấu khung chọn 4 góc kiểu game và mở **khung chi tiết cố định ngay phía trên lưới đơn** (dưới thanh lọc, có nút `×` đóng) hiển thị đầy đủ avatar, tên NPC, tồn kho từng món (`có/cần`), phân tích P2P, lý do bot chặn và 3 nút thao tác nhanh:
- **Giao ngay**: gửi trực tiếp `order.delivered` (`friendship: true`) miễn chưa giao, đến giờ mở, đủ kho và hợp lệ với game (hoạt động cả khi `Auto Delivery` đang tắt hoặc bị bot lọc lỗ/blacklist).
- **Skip**: kích hoạt khi đơn đủ 24h (`deliveryCanSkipOrder`), gửi `order.skipped`.
- **Tắt NPC / Bật NPC**: bật/tắt nhanh NPC trong `deliveryDisabledNpcs`, lưu cấu hình và đồng bộ danh sách checkbox trong `Cài đặt Delivery`.

### User Story 4 — Kiểm thử tự động & xác thực tài nguyên (Priority: P2)
Toàn bộ 7 icon UI mới, 24 URI NPC, hàm nhận vé mùa, quy tắc chặn giao thủ công, hành động `Giao ngay`/`Skip`/`Tắt-Bật NPC` và tính CSP-safe (0 `onerror=` inline) đều được kiểm chứng bằng unit test và `node scripts/build.js --version 1.5.60 --verify`.

## Functional Requirements

- **FR-001**: Giữ nguyên bảng màu Dark theme của Auto Farmer (`--bg: #101b1b`, `--card: #172625`, `--line: #344a44`, `--accent: #b4e181`) trong Shadow DOM.
- **FR-002**: Lưới `.delivery-board-grid` hiển thị 3 cột ở chế độ chuẩn và 4 cột ở `:host([data-wide])`.
- **FR-003**: Bổ sung 7 icon game đã xác thực vào `PANEL_GAME_ICONS` (`delivery-confirm`, `delivery-heart`, `delivery-medal`, `delivery-npc-fallback`, `delivery-ticket-duende`, `delivery-ticket-ascension`, `delivery-ticket-salt`).
- **FR-004**: Cung cấp `deliveryNpcAvatarUrls(npc)` cho đủ 24 NPC giao đơn sử dụng `https://animations.sunflower-land.com/animated_webp/<uri>/idle-small` với fallback `npcs/silhouette.webp`.
- **FR-005**: Cung cấp `deliveryChapterTicketInfo(now)` trả về `{ name, panelKey, icon }` theo lịch mùa game (hiện tại `Cave Dwellers` → `Duende Cap` / `beetle_wing.webp`), fallback về `Tickets` / `ticket.png`.
- **FR-006**: Thẻ đơn hiển thị tag lời/lỗ gọn, tim đỏ khi `!completed && hasAllItems`, avatar NPC, icon món kèm badge số lượng nhỏ (`×N`, tô đỏ khi thiếu), và thanh đáy trạng thái (`done` / `ready` / `skip`).
- **FR-007**: Bấm vào thẻ đơn sẽ chọn/bỏ chọn `deliverySelectedOrderId`, vẽ khung 4 góc chọn và hiển thị `#delivery-detail-panel` cố định ngay dưới `#delivery-filter-bar`.
- **FR-008**: Cung cấp `deliveryHasOrderItems(order, game)`, `deliveryManualDeliverBlockReason(order, game, now)`, `deliveryManualAction(mode, orderId)` và `deliveryToggleNpc(npcName)`.
- **FR-009**: Khi bot đang dừng (`!running`), thao tác thủ công vẫn tự theo dõi xác nhận (`deliveryManualPoll`) và gửi `SAVE` khi hoàn tất; `stop()` dọn sạch `deliveryManualPoll`.
- **FR-010**: Toàn bộ fallback ảnh trong `renderDeliveryOrders` dùng `addEventListener("error", ...)` CSP-safe, không dùng `onerror=` inline và không chứa ký tự tofu `🪨` / `🪙`.

## Edge Cases

- Đơn đang chọn bị skip hoặc biến mất khỏi `game.delivery.orders`: tự đóng `#delivery-detail-panel` và reset `deliverySelectedOrderId = null`.
- Người chơi bấm `Giao ngay` / `Skip` khi `deliveryTask` đang bận, đang thăm farm khác (`visitorId !== undefined`), có hộp thoại lỗi hoặc không ở trạng thái `playing`: chặn gửi trùng và báo trạng thái rõ ràng.
- CDN `animations.sunflower-land.com` lỗi hoặc chậm: tự chuyển sang `npcs/silhouette.webp` không làm vỡ layout.
- Khi `enabled.delivery === false`, sau khi xác nhận giao/skip thủ công tuyệt đối không tự chuỗi sang đơn tiếp theo.

## Success Criteria

- `node scripts/build.js --version 1.5.60 --verify` thoát mã `0`, `node --check` đạt và 100% unit tests PASS.
- `tests/assets-verify.test.cjs` xác nhận 100% icon mới tồn tại trong `assets/` và `assets/sunnyside.ts`, 0 `onerror=`, 0 `🪨`/`🪙`.
- `tests/delivery.test.cjs` bao phủ đủ 24 NPC URI, chuyển mùa vé, `deliveryManualDeliverBlockReason`, `deliveryManualAction` và `deliveryToggleNpc`.
