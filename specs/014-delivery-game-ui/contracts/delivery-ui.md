# UI & Module Contract: 014-delivery-game-ui

## Public Helpers (`src/modules/delivery.js`)
- `deliveryNpcAvatarUrls(npc: string): string[]` — trả về `[animatedWebpUrl, silhouetteUrl]` nếu NPC nằm trong `DELIVERY_NPC_URIS`, ngược lại `[silhouetteUrl]`.
- `deliveryChapterTicketInfo(now?: number): { name, panelKey, icon }` — trả về thông tin vé mùa theo `now`, fallback về `DELIVERY_DEFAULT_TICKET`.
- `deliveryHasOrderItems(order, game): boolean` — kiểm tra kho (`inventory` / `coins` / `balance`) có đủ toàn bộ vật phẩm của đơn.
- `deliveryManualDeliverBlockReason(order, game, now?: number): string | null` — chỉ kiểm tra điều kiện hợp lệ từ game (chưa giao, đến giờ mở, không bị khóa FLOWER, đủ Cropkeeper, đủ vật phẩm); không áp dụng bộ lọc lời/lỗ, blacklist hay `disabledNpcs`.
- `deliveryManualAction(mode: "deliver" | "skip", orderId: string): boolean` — gửi trực tiếp `{ type: "order.delivered", id, friendship: true }` hoặc `{ type: "order.skipped", id }` khi hợp lệ, chống gửi trùng qua `deliveryTask`.
- `deliveryToggleNpc(npcName: string): boolean` — bật/tắt NPC trong `deliveryDisabledNpcs`, đồng bộ `renderDeliveryNpcControls()` và `saveSettings()`, trả về trạng thái bật mới.

## DOM & CSP Contract
- `#delivery-detail-panel`: đặt cố định ngay giữa `#delivery-filter-bar` và `#delivery-orders-list`, ẩn mặc định (`hidden`).
- `.delivery-board-grid`: 3 cột mặc định, 4 cột khi `:host([data-wide])`.
- Mọi ảnh trong `renderDeliveryOrders` gắn fallback bằng `addEventListener("error", ...)` — cấm dùng `.onerror =` và `onerror=` inline.
- Mọi nút thao tác tạm trong `#delivery-detail-panel` gắn `type="button"` và `data-ui-only="true"`.
