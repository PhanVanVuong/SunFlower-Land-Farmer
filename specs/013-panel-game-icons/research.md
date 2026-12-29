# Research, Data Model & Contracts: `013-panel-game-icons`

- **R1 — Tập trung `PANEL_GAME_ICONS` tại `src/ui/panel-markup.js`**: Dùng `PANEL_GA = "https://sunflower-land.com/game-assets"` cho mọi icon có mặt trong `assets/sunnyside.ts` và `PANEL_RAW = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets"` cho ảnh chỉ tồn tại trong `assets/`.
- **R2 — An toàn CSP & Fallback mượt**: Không đặt `onerror="..."` nội tuyến trong HTML string; gắn `addEventListener("error", ..., { once: true })` trong `src/ui/panel-controls.js` để chuyển `<img>` sang `<span>` chứa ký hiệu dự phòng `data-fallback`.
- **R3 — Bảo toàn 100% `tests/ui-settings.test.cjs`**: Giữ nguyên chuỗi emoji dự phòng trong bảng `optionDescriptions`, chỉ nâng cấp phần dựng DOM `.option-icon` bằng `createPanelGameIcon(id, icon)`.
- **R4 — Xóa dứt điểm ô vuông `🪨`**: Mục `stone-settings` dùng `PANEL_GAME_ICONS.stone` (`${PANEL_GA}/resources/stone.png`) với fallback `"◆"` (không dùng `🪨`).
