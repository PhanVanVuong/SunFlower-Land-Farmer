# Data Model: `013-panel-game-icons`

- **`PanelIconCatalog.entries`**: Từ điển bất biến `PANEL_GAME_ICONS` ánh xạ khóa ngữ nghĩa (`tab-*`, card/priority keys, `hen-*`, option toggle IDs) sang URL `https://` không chứa khoảng trắng, tồn tại trong `assets/sunnyside.ts` (`game-assets`) hoặc `assets/` (`raw`).
- **`PanelIconElement.fallbackText`**: Thuộc tính `data-fallback` (an toàn CSP, không chứa ký tự `🪨` dễ lỗi phông) dùng khi sự kiện `error` xảy ra trên thẻ `<img>`.
