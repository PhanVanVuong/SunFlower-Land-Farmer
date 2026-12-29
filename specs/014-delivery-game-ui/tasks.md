# Tasks: 014-delivery-game-ui

- [X] T001 Cập nhật `.specify/feature.json` và tạo bộ tài liệu Spec-Kit trong `specs/014-delivery-game-ui/`
- [X] T002 [US1] [US2] Bổ sung 7 icon Delivery vào `PANEL_GAME_ICONS`, thêm `#delivery-detail-panel` và nâng cấp CSS lưới 3/4 cột + card kiểu game + detail drawer trong `src/ui/panel-markup.js`
- [X] T003 [US1] [US2] Bổ sung `DELIVERY_NPC_URIS` (24 NPC), `DELIVERY_CHAPTER_TICKETS`, `deliveryNpcAvatarUrls`, `deliveryChapterTicketInfo`, `deliveryHasOrderItems`, `deliveryManualDeliverBlockReason` trong `src/modules/delivery.js`
- [X] T004 [US3] Triển khai `deliveryToggleNpc`, `deliveryManualAction` (kèm `deliveryManualPoll` khi `!running`) và nâng cấp `renderDeliveryOrders` với thẻ kiểu game + khung chi tiết cố định CSP-safe trong `src/modules/delivery.js`
- [X] T005 [US3] Cập nhật re-render tức thì cho `#delivery-filter-bar` trong `src/ui/panel-controls.js` và dọn `deliveryManualPoll` trong `stop()` ở `src/core/runtime.js`
- [X] T006 [US4] Bổ sung unit test cho 24 NPC URI, lịch vé mùa, giao/skip thủ công, bật/tắt NPC trong `tests/delivery.test.cjs` và kiểm tra asset + CSP-safe trong `tests/assets-verify.test.cjs`
- [X] T007 Chạy `node scripts/build.js --version 1.5.60 --verify`, đánh dấu hoàn thành `tasks.md`, commit và push lên `origin main`
