# Data Model: Sửa lỗi `Not ready` & Nâng cấp Bố cục Chung Panel (`004-not-ready-and-panel-ui`)

**Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

## 1. Boost Window (`src/core/game-bridge.js`)

Đại diện cho một khoảng thời gian tăng/giảm tốc độ lớn hoặc hồi phục của tài nguyên trên đảo.

| Field | Type | Constraints / Semantics |
|-------|------|-------------------------|
| `from` | `number` (epoch ms) | Mốc bắt đầu hiệu lực (`Number.isFinite`, `from < to`) |
| `to` | `number` (epoch ms) | Mốc kết thúc hiệu lực (`to > from`, có thể là `Number.MAX_SAFE_INTEGER` cho phân bón) |
| `speed` | `number` | Hệ số tốc độ (`> 0`, ví dụ `2` cho Totem, `1.35` cho Hourglass/Shrine, `0.5` cho `flood`) |

### Quy tắc chuẩn hóa (`mergeBoostWindows`)
- Đầu vào: mảng các `{ from, to, speed }` của **cùng 1 nhóm boost** (cùng `speed`).
- Lọc bỏ phần tử không hợp lệ (`!Number.isFinite(from) || !Number.isFinite(to) || to <= from`).
- Sắp xếp tăng dần theo `from`, sau đó `to`.
- Gộp các khoảng chồng lấn hoặc chạm biên (`next.from <= current.to` -> `current.to = Math.max(current.to, next.to)`).
- Đầu ra: mảng các khoảng rời nhau hoàn toàn, giữ nguyên `speed`.

### Quy tắc gom nhóm (`collectBoostWindows`)
- Nhóm `TOTEM_NAMES = new Set(["Super Totem", "Time Warp Totem"])`: gom chung tất cả cửa sổ từ `collectibles` (chỉ khi `item.coordinates !== undefined || item.removedAt !== undefined`) và `boostHistory` của cả hai loại Totem, sau đó gộp 1 lần duy nhất với `speed = 2`.
- Các boost khác trong `speedMap` (Hourglass, Shrine): gom và gọi `mergeBoostWindows` riêng theo từng tên boost.
- Thời tiết `flood` trong `phaserCropWindows`: mỗi sự kiện `weather.forecast` có `name === "flood"` tạo `{ from: ev.startAt, to: ev.endAt, speed: 0.5 }` khi `!hasGuardian && !hasSandbag`.

## 2. Target Cooldown Entry (`failures` Map trong `src/core/loop.js`)

Tái sử dụng `failures: Map<string, number>` hiện có.

| Field | Type | Constraints / Semantics |
|-------|------|-------------------------|
| `key` (`target.key`) | `string` | Định danh duy nhất của mục tiêu (ví dụ `crop:12`, `fruit:4`) |
| `retryAfter` | `number` (epoch ms) | `Date.now() + 30000` (tạm hoãn 30 giây sau khi `click(target)` ném lỗi) |

### Vòng đời trạng thái
1. `Ready` -> `tick()` gán `lastAttemptedKey = target.key`, gọi `click(target)`.
2. Nếu `click(target)` ném lỗi -> `catch` đặt `failures.set(lastAttemptedKey, Date.now() + 30000)` -> chuyển sang `Deferred (30s)`.
3. Trong 30 giây: `scan()` bỏ qua mục tiêu có `failures.get(key) > now`, cho phép chọn ô/nhóm khác (`saltNode`, v.v.).
4. Hết 30 giây: `pruneExpiredMaps()` xóa mục hết hạn -> quay lại `Ready`.

## 3. Panel Shell UI State (`src/ui/panel-markup.js`, `src/ui/panel-controls.js`, `src/core/state.js`)

| Attribute / Control | Location | Values / Behavior |
|---------------------|----------|-------------------|
| `:host([data-wide])` | `host` | Độ rộng `400px` (mặc định `320px`) |
| `:host([data-collapsed])` | `host` | Mini-Bar rộng `250px`; ẩn `#panel-controls`, `#panel-content`, `#width-btn`, `#status-head`, `#status-log-panel`; hiện `#mini-toggle-btn` và 1 dòng `#status` (`ellipsis`) |
| `#mini-toggle-btn` | `.header-actions` | Button điều khiển nhanh (`data-ui-only` không áp dụng vì không phải `input/select/textarea`, không lưu vào `settingsControls`); hiển thị `▶` khi tắt, `■` khi chạy, `■!` khi đang chờ xác nhận tắt lần 2 |
| `panelTabs` (8 mục) | `.panel-nav` | Lưới `4×2`, mỗi nút có `data-tab`, `.tab-icon`, `.tab-label`, `aria-pressed`, và `.has-active` |

- **Storage impact**: Không thêm/đổi bất kỳ key nào trong `localStorage` hoặc `sessionStorage`; hoàn toàn tương thích ngược với `parseSettingsBackup`.
