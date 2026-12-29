# Contracts: `013-panel-game-icons`

- `PANEL_GAME_ICONS` (`src/ui/panel-markup.js`): Mọi URL phải tồn tại trong `assets/sunnyside.ts` hoặc `assets/`, ưu tiên `game-assets`.
- `panelIconHtml(key, fallback)` (`src/ui/panel-markup.js`): Trả về `<img class="panel-game-icon" src="..." alt="" loading="lazy" data-fallback="...">` (không có inline `onerror=`).
- `createPanelGameIcon(key, fallback)` (`src/ui/panel-controls.js`): Tạo `<img>` có `addEventListener("error", ...)` tự thay thế bằng `TextNode(fallback)`.
- `tests/assets-verify.test.cjs`: Kiểm chứng 100% URL trong `PANEL_GAME_ICONS`, không còn `🪨` trong `<summary>`, không có `onerror=`.
