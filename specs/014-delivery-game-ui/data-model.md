# Data Model: 014-delivery-game-ui

- **`DELIVERY_NPC_URIS`** (`Object.freeze<Record<string, string>>`): Ánh xạ 24 tên NPC chữ thường sang chuỗi `0_v1_<ids>` để tạo URL `https://animations.sunflower-land.com/animated_webp/<uri>/idle-small`.
- **`DELIVERY_CHAPTER_TICKETS`** (`Array<{ name: string, panelKey: string, icon: string, start: number, end: number }>`): Bảng lịch vé mùa theo UTC timestamp kèm `DELIVERY_DEFAULT_TICKET` (`Tickets`, `delivery-ticket`, `icons/ticket.png`).
- **`deliverySelectedOrderId`** (`string | null`): ID của đơn hàng đang được chọn để hiển thị trong `#delivery-detail-panel`.
- **`deliveryManualPoll`** (`number | null`): ID timer dùng để theo dõi xác nhận và gửi `SAVE` sau thao tác thủ công khi bot đang ở trạng thái dừng (`!running`). Được dọn sạch trong `stop()`.
- **`DeliveryRowView`**:
  - `id`, `order`, `npc`, `cat` (`"sfl" | "coins" | "ticket"`), `state` (`"done" | "ready" | "skip"`)
  - `items`: `Array<{ name, amount, have, short }>`
  - `hasItems`: `boolean` (`deliveryHasOrderItems`)
  - `manualBlock`: `string | null` (`deliveryManualDeliverBlockReason`)
  - `canSkip`: `boolean` (`deliveryCanSkipOrder`)
  - `rewardAmountText`, `rewardIconUrl`, `rewardLabel`, `profitText`, `profitCls`, `econ`, `rew`, `completed`, `reason`
