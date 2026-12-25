# Data Model: Trộn Thức Ăn Gà Nhanh Bằng Bulk Mixer

**Feature**: `004-hen-bulk-mixer`
**Date**: 2026-12-26

## 1. `task.mix` (Hen Mix Session — trong `src/modules/hen-house.js`)

Mở rộng cấu trúc object `task.mix` hiện có (chỉ tồn tại trong RAM khi `henTask` đang chạy, được giải phóng cùng `henTask = null` trong `stop()`):

| Field | Type | Default / Init | Description |
| --- | --- | --- | --- |
| `id` | `string` | `animalId` | ID con gà kích hoạt phiên trộn |
| `item` | `string` | `fav` / `request` | Loại thức ăn con gà kích hoạt đang thiếu (ưu tiên khi giải xung đột nguyên liệu) |
| `needed` | `number` | `batch` / `quantity` | Tổng số lượng thức ăn con gà kích hoạt cần (dùng cho nhánh fallback `Mix 1`/`Mix 10`) |
| `stage` | `string` | `"open"` | Trạng thái hiện tại của máy trạng thái trộn |
| `at` | `number` | `Date.now()` | Mốc thời gian bước hiện tại để kiểm soát interval & timeout 20s |
| `dialog` | `HTMLElement \| null` | `null` | Tham chiếu dialog Feeder Machine đang thao tác |
| `bulkTabClicked` | `boolean` | `false` | Đã bấm chuyển sang thẻ `Bulk Mixer` hay chưa |
| `foodTabClicked` | `boolean` | `false` | Đã bấm quay lại thẻ `Food` khi fallback hay chưa |
| `bulkBefore` | `Record<string, number> \| null` | `null` | Ảnh chụp `game.inventory[item]` của các món đang chọn ngay trước khi bấm `Bulk Mix` |
| `bulkBatches` | `number` | `0` | Số lượt bấm `Bulk Mix` đã xác nhận trong phiên mở máy hiện tại (giới hạn an toàn tối đa 10) |
| `before` | `number` | `undefined` | Số lượng kho trước khi bấm `Mix 1`/`Mix 10` (nhánh fallback) |
| `amount` | `number` | `undefined` | Số lượng vừa bấm `Mix 1`/`Mix 10` (nhánh fallback) |
| `closeSent` | `boolean` | `false` | Đã gửi lệnh đóng modal ở stage `close` hay chưa |
| `timedOut` | `boolean` | `false` | Đánh dấu phiên đóng do timeout 20s (ép dọn sau 5s nếu modal không tự mất) |
| `captchaInterrupted` | `boolean` | `undefined` | Đánh dấu phiên bị CAPTCHA xen ngang để phục hồi sau khi giải xong |

## 2. `BulkMixRow` (Parsed DOM Row — đối tượng tạm trong `henBulkMixerRows(dialog)`)

| Field | Type | Description |
| --- | --- | --- |
| `item` | `string` | Tên món đọc từ `aria-label` của phần tử `[role="checkbox"]` (vd `"Kernel Blend"`, `"Hay"`, `"Barn Delight"`) |
| `el` | `HTMLElement` | Phần tử checkbox DOM (`[role="checkbox"]`) để bấm bỏ chọn khi cần |
| `checked` | `boolean` | `el.getAttribute("aria-checked") === "true"` |
| `disabled` | `boolean` | `el.getAttribute("aria-disabled") === "true"` |
| `allowed` | `boolean` | Kết quả từ `henBulkItemAllowed(item)` theo checkbox cấu hình trên panel |

## 3. State Transitions (`tickHenMix`)

```text
open
  ├── (mở được Feeder Machine) ──────────────────────────────► bulk-tab
  └── (timeout 20s + auto-recover) ──────────────────────────► close

bulk-tab
  ├── (đang ở thẻ Bulk Mixer) ───────────────────────────────► bulk-prepare
  ├── (tìm thấy tab "Bulk Mixer" -> click) ──────────────────► bulk-tab (chờ render)
  └── (không tìm thấy tab "Bulk Mixer" hoặc sau 2s chưa vào) ► food-tab (fallback)

bulk-prepare
  ├── (tắt auto-hen / hen-feed / món chính bị tắt) ──────────► close
  ├── (trạng thái "All requests covered" / "Free feeding active" / "No requests right now") ─► close
  ├── (còn món không được phép đang checked -> click bỏ tick)► bulk-prepare (chờ render)
  ├── (món chính bị disabled hoặc không có dòng nào cho món chính, nhưng kho vẫn thiếu món chính & không còn món hợp lệ nào bật được) ► food-tab (fallback trộn lẻ)
  ├── (còn >= 2 món hợp lệ đang checked nhưng nút "Bulk Mix" bị disabled -> bỏ tick 1 món phụ khác mix.item) ─► bulk-prepare
  ├── (nút "Bulk Mix" khả dụng & >= 1 món hợp lệ checked -> lưu bulkBefore, click "Bulk Mix") ─► bulk-verify
  └── (không còn món hợp lệ nào cần trộn và món chính đã đủ kho) ─► close

bulk-verify
  ├── (ít nhất 1 món trong bulkBefore có inventory tăng) ────► bulk-prepare (nếu bulkBatches < 10) hoặc close
  └── (captchaInterrupted quá 4s chưa thấy tăng) ────────────► bulk-prepare

food-tab (fallback về thẻ Food)
  ├── (đang ở thẻ Food — thấy ô món hoặc nút "Mix 1") ────────► select
  ├── (tìm thấy tab "Food" -> click) ────────────────────────► food-tab (chờ render)
  └── (không có tab "Food" -> thử trực tiếp) ────────────────► select

select -> mix -> verify -> close (giữ nguyên luồng trộn lẻ hiện có + timeout 20s)
```

## 4. Validation Rules

- **FR-003 (Lọc món)**: `henBulkItemAllowed(item)` chỉ trả về `true` khi:
  - `item` thuộc `henFoodControls` và `Boolean(uiEl(henFoodControls[item])?.checked)` là `true`, HOẶC
  - `item === "Barn Delight"` và `Boolean(uiEl("hen-cure")?.checked)` là `true`.
- **FR-004 (Không dùng Omnifeed)**: Không bao giờ bấm vào nút `aria-label` chứa `"Choose how to mix"` hay các ô `Box` chọn `Omnifeed`.
- **FR-006 (Chống lặp vô hạn)**: Giới hạn tối đa `HEN_BULK_MAX_BATCHES = 10` lượt `Bulk Mix` liên tiếp trong một phiên mở máy.
- **FR-010 (CAPTCHA & Timeout)**: `tickHen` tiếp tục đóng băng `task.mix.at = now` và đặt `task.mix.captchaInterrupted = true` khi `snapshot.blocked` là `true`; quá 20 giây ở mọi stage khác `"close"` sẽ gọi `henCloseMixerDialog`, thêm `mix.id` vào `task.skipped` và đặt `mix.timedOut = true`.
