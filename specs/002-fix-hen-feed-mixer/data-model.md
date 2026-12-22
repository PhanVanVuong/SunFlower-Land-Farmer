# Data Model: Sửa Lỗi Kẹt Trộn Thức Ăn Trong Hen House

**Feature**: `002-fix-hen-feed-mixer`  
**Date**: 2026-12-23

## 1. FeedMixSession (`henTask.mix` trong `src/modules/hen-house.js`)

| Field | Type | Constraints / Validation | Description |
|---|---|---|---|
| `id` | `string` | Non-empty chicken ID | Mã con gà đang cần thức ăn |
| `item` | `"Kernel Blend" \| "Hay" \| "NutriBarley" \| "Mixed Grain"` | Thuộc `henFoods` | Tên loại thức ăn cần trộn |
| `needed` | `number` | Số dương (> 0) | Tổng lượng thức ăn con gà cần |
| `stage` | `"open" \| "select" \| "mix" \| "verify" \| "close"` | Enum cố định | Giai đoạn hiện tại của phiên trộn |
| `at` | `number` | Epoch ms hữu hạn | Mốc thời gian bước hiện tại (dùng cho timeout 20s và đóng băng khi gặp CAPTCHA) |
| `dialog` | `Element \| null` | DOM element của modal máy trộn | Tham chiếu hộp thoại gắn với phiên trộn |
| `before` | `number?` | Số không âm | Tồn kho `mix.item` trước khi bấm `Mix` |
| `amount` | `1 \| 10` | Chỉ `1` hoặc `10` | Số lượng đã bấm trộn ở lượt hiện tại |
| `closeSent` | `boolean?` | Mặc định `false` | Đánh dấu đã gửi thao tác đóng modal |
| `timedOut` | `boolean?` | Mặc định `false` | Đánh dấu đang ở pha đóng phục hồi sau timeout (giới hạn chờ đóng tối đa 5s) |
| `captchaInterrupted` | `boolean?` | Gắn bởi `tickHen` khi `snapshot.blocked` | Cờ đóng băng timeout khi gặp CAPTCHA |

### State Transitions

```text
open   --(mở máy trộn qua DOM hoặc bridge.animalHouseModal.set("feeder"))--> select
select --(tìm thấy box trong dialog/root fibers & click, HOẶC món đã chọn sẵn + có nút Mix 1)--> mix
mix    --(đủ nguyên liệu & bấm Mix 1 / Mix 10)--> verify
mix    --(thiếu nguyên liệu: skip mix.id + ghi BlockedMealEntry chuẩn)--> close
mix    --(kho đã đủ / tắt tùy chọn)--> close
verify --(owned >= before + amount)--> mix
any(!close) --(quá 20s & auto-recover bật: skip mix.id, timedOut=true, đóng modal)--> close
close  --(!dialog HOẶC timedOut && quá 5s)--> [task.mix = null]
```

## 2. BlockedMealEntry (`henBlockedMeals.get(animalId)`)

| Field | Type | Constraints / Validation | Description |
|---|---|---|---|
| `key` | `string` | `animalId` (KHÔNG dùng tên món `mix.item`) | Khóa trong `Map` `henBlockedMeals` |
| `item` | `string` | Thuộc `henFoods` | Tên loại thức ăn bị thiếu nguyên liệu |
| `needed` | `number` | Số dương | Số lượng thức ăn cần cho con gà |
| `animal` | `string` | `fingerprint(animal)` | Dấu vân tay trạng thái gà để tự bỏ chặn khi trạng thái thay đổi |
| `resources` | `Record<string, number>` | Số lượng nguyên liệu cần | Dùng cho `requirementsAvailable()` |
| `coins` | `number` | Số không âm | Xu yêu cầu |

## 3. HenHouseDialogGuard (`henTask.dialogStuckAt`)

| Field | Type | Constraints / Validation | Description |
|---|---|---|---|
| `dialogStuckAt` | `number` | `0` khi không có hộp thoại chặn; epoch ms khi phát hiện hộp thoại tồn đọng không phải CAPTCHA với `!task.mix` | Khi `auto-recover` bật và `now - dialogStuckAt > 10000`, tự đóng hộp thoại an toàn bằng `workbenchCloseButton(d) || powerCloseButton(d)` + `gameBridge(nodes)?.animalHouseModal?.set?.(null)` |
