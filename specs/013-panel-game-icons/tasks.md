# Tasks: Thay Toàn Bộ Biểu Tượng Bảng Điều Khiển Bằng Ảnh Gốc Sunflower Land (`013-panel-game-icons`)

- [X] T001 [US1] Khai báo bảng `PANEL_GAME_ICONS`, hàm `panelIconHtml` và CSS `.panel-game-icon` trong `src/ui/panel-markup.js`, tuân thủ `data-model.md` (`PanelIconCatalog.entries`, `PanelIconElement.fallbackText`).
- [X] T002 [US1] Thay toàn bộ emoji trong các thẻ `<summary>` (xóa hẳn ký tự lỗi `🪨` tại `stone-settings`) trong `src/ui/panel-markup.js`.
- [X] T003 [US2] Thay toàn bộ `.hen-option-icon` và `.hen-food-icon` trong `#hen-settings` tại `src/ui/panel-markup.js` sang `panelIconHtml`.
- [X] T004 [US1] Thêm helper `createPanelGameIcon` + gắn `error` fallback listener CSP-safe cho toàn bộ `img.panel-game-icon` và cập nhật 8 tab `panelTabs` trong `src/ui/panel-controls.js`.
- [X] T005 [US2] Cập nhật phần dựng `.option-icon` (giữ nguyên chuỗi fallback trong `optionDescriptions`) và `.priority-tile-icon` trong `src/ui/panel-controls.js` dùng `createPanelGameIcon`.
- [X] T006 [US3] Bổ sung test `013-panel-icons` kiểm chứng 100% URL trong `PANEL_GAME_ICONS`, không còn `🪨` ở `<summary>` và không có inline `onerror=` trong `tests/assets-verify.test.cjs`.
- [X] T007 Chạy `node scripts/build.js --version 1.5.58 --verify`, xác nhận `node --check` và 100% unit test PASS, rồi commit & push lên `origin/main`.
