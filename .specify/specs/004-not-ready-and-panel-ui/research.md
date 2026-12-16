# Research: Sửa lỗi `Not ready` & Nâng cấp Bố cục Chung Panel (`004-not-ready-and-panel-ui`)

**Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

## 1. Gộp Boost Windows & Chống Nhân Chồng Totem

- **Decision**: Thêm hàm thuần `mergeBoostWindows(windows)` ngay trước `collectBoostWindows` trong `src/core/game-bridge.js` (nằm trong ranh giới slice `randomCropId` .. `phaserPlotWeatherLocked` của `tests/crafting-box.test.cjs`). Trong `collectBoostWindows`, gom cửa sổ theo từng loại boost rồi gọi `mergeBoostWindows`; riêng `Super Totem` và `Time Warp Totem` gom chung vào một nhóm `TOTEM_GROUP` trước khi gộp để tốc độ tối đa luôn là `2×`.
- **Rationale**: Trong mã nguồn gốc của Sunflower Land (`src/features/game/lib/boostWindows.ts` -> `getMergedTotemWindows`), `Super Totem` và `Time Warp Totem` không nhân chồng thành `4×` mà được hợp nhất thành 1 tập khoảng `2×`. Đồng thời, nhiều bản sao cùng loại boost hoặc bản ghi trùng giữa `collectibles` và `boostHistory` cũng phải gộp khoảng chồng lấn/liền kề (`next.from <= cur.to`).
- **Alternatives considered**: Giữ nguyên mảng cửa sổ thô và lọc trùng trong `workAccruedAt`/`computeReadyAt`. Bị loại vì `workAccruedAt` nhân tích tất cả cửa sổ tại điểm giữa (`acc * w.speed`) nên không phân biệt được 2 cửa sổ khác loại (được nhân chồng, ví dụ Hourglass `1.35×` + Totem `2×`) với 2 cửa sổ cùng loại hoặc cặp Totem (chỉ lấy `2×`).

## 2. Lọc Boost Chưa Đặt Trên Đảo & Thời Tiết `flood`

- **Decision**:
  1. Trong `collectBoostWindows`, chỉ thu thập collectible từ `surfaces` khi `item.coordinates !== undefined || item.removedAt !== undefined`. Đồ đang nằm trong kho chưa đặt không có `coordinates` (và không có `removedAt`) sẽ bị bỏ qua.
  2. Trong `phaserCropWindows`, ngoài `sunshower`, quét `game.weather?.forecast` cho sự kiện `ev.name === "flood"` (`Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) && ev.endAt > ev.startAt`). Nếu không có Season Guardian (`Spring/Summer/Autumn/Winter Guardian`) và không có `Sandbag` đang đặt trên đảo (hoặc trong `boostHistory`), đẩy cửa sổ `{ from: ev.startAt, to: ev.endAt, speed: 0.5 }` (khớp hằng số `FLOOD_SPEED = 0.5` trong `boostWindows.ts`).
- **Rationale**: Đồ boost trong kho nhưng có `createdAt` cũ vẫn bị cộng nhầm tốc độ nếu không kiểm tra `coordinates`. Thời tiết `flood` làm chậm `0.5×`; nếu không tính sẽ khiến bot báo chín sớm hơn server 2× trong suốt thời gian ngập lụt.
- **Alternatives considered**: Chỉ bỏ qua `flood` và dựa vào cooldown 30s. Bị loại vì cooldown chỉ là lớp bảo vệ thứ hai; tính đúng `0.5×` ngay từ đầu loại bỏ hoàn toàn các lệnh thu hoạch sớm không cần thiết.

## 3. Cô Lập Ô Lỗi `Not ready` Trong `tick()` (`src/core/loop.js`)

- **Decision**: Trong `tick()`, khai báo `let lastAttemptedKey = null;` đầu hàm và gán `lastAttemptedKey = target.key;` ngay trước khi gọi `click(target)` (ở cả nhánh `isMining` và nhánh thường). Trong khối `catch (error)`, nếu `lastAttemptedKey && typeof failures !== "undefined"` (bảo vệ tương thích harness `tests/serial-actions.test.cjs`), gọi `failures.set(lastAttemptedKey, Date.now() + 30000)` và ghi log tên khóa bị tạm hoãn 30 giây.
- **Rationale**: Trước đây khi `click(target)` ném `Error: Not ready`, `tick()` bắt lỗi, đặt `pending = null; preparedTarget = null;` nhưng không đưa `target.key` vào `failures`. Lượt sau `scan()` vẫn chọn đúng ô đó và reset `tick._errCount = 0`, gây vòng lặp `(1/4)` vô tận và làm đói các nhóm ưu tiên thấp hơn (như `saltNode` — Cào muối). Đưa vào `failures` 30s tận dụng ngay cơ chế lọc cooldown có sẵn trong `scan()` mà không cần cấu trúc dữ liệu mới.
- **Alternatives considered**: Tạo thêm `Map` cooldown riêng cho `Not ready`. Bị loại vì `failures` đã được `scan()` kiểm tra và `pruneExpiredMaps()` dọn tự động; tái sử dụng là giải pháp tối giản nhất.

## 4. Nâng Cấp Bố Cục Chung Panel & Mini-Bar `250px`

- **Decision**:
  1. **Header 1 tầng (`src/ui/panel-markup.js`)**: Thu nhỏ `.brand-icon` xuống `28×28px` (`img` `24×24px`), bỏ `.brand-caption` (`Sunflower Land`), đặt `.brand-title` (`Auto Farmer`) + `#brand-ver` (giữ nguyên chuỗi `GM_info?.script?.version ? GM_info.script.version : "..."` để `scripts/build.js --version` đồng bộ tự động) + `#run-state` dạng pill gọn trên cùng hàng/nhóm thoáng ở cả `320px` và `400px`.
  2. **Tab 4×2 có icon (`src/ui/panel-controls.js` + `src/ui/panel-markup.js`)**: Cập nhật `panelTabs` thành 8 cặp `[tab, icon, label]` (`🌱 Trồng`, `⛏ Khai thác`, `🐾 Chăm sóc`, `🍳 Bếp`, `🔨 Craft`, `📦 Đơn`, `🤝 Bạn bè`, `⚙ Cài đặt`), render `<span class="tab-icon">` trên `<span class="tab-label">`, giữ nguyên `button.dataset.tab` và `syncPanelTabDots()`.
  3. **Mini-Bar thu gọn `250px`**: Thêm `<button id="mini-toggle-btn" type="button">` trong `.header-actions` ngay trước `#minimize-btn`. Mặc định ẩn khi mở rộng; khi `:host([data-collapsed])`: `section { width: 250px }`, `#width-btn` ẩn, `#mini-toggle-btn` hiện (`▶` / `■`), `#status-wrap` giữ hiển thị nhưng ẩn `#status-head` và `#status-log-panel`, đồng thời `#status` cắt 1 dòng `ellipsis`. Click `#mini-toggle-btn` gọi `running || autoStartPending ? uiEl("stop")?.click() : uiEl("start")?.click()` để đi qua đúng luồng xác nhận 2 chạm (`stopArmUntil`) của `#stop`. Đồng bộ icon/title của `#mini-toggle-btn` trong `log()` (`src/core/state.js`) và `resetStopConfirm()` / `#stop` handler (`src/core/loop.js`).
- **Rationale**: Tuân thủ 100% Hiến pháp Mục II (Shadow DOM, bảng màu chuẩn, chặn rò rỉ sự kiện, không đổi ID control cài đặt, không tăng chi phí DOM khi thu gọn). Việc định tuyến `#mini-toggle-btn` qua `#start`/`#stop` đảm bảo không nhân đôi logic khởi động/dừng 2 chạm.
- **Alternatives considered**: Để `#mini-toggle-btn` gọi thẳng `stop()`. Bị loại vì vi phạm yêu cầu xác nhận 2 chạm khi dừng ở chế độ thu gọn (Spec US3 Scenario 3).
