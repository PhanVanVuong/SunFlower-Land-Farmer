# Contract: Chicken Batch Feed Cost & Safe Dispatch Fallback

**Feature**: `008-fix-hen-batch-feed` | **Date**: 2026-12-26

## 1. `src/modules/hen-house.js` — Slice `henFeedShortfall .. tickHen`

> Đặt ngay sau `henFeedUnitCost` để nằm trọn trong slice `source.indexOf("  function henFeedShortfall(")` → `source.indexOf("  function tickHen(startGame")` của `tests/hen-feed-mix.test.cjs`.

- **`henXpUntilReady(xp)`**:
  - Input: `xp` (`number`, mặc định `0`).
  - Output: `number > 0` — số XP còn thiếu để đạt cấp kế tiếp (Lv0–14) hoặc hoàn tất chu kỳ `320 XP` ở cấp tối đa Lv15 (`>= 2720`).
- **`henFeedBatchSize(game, animal)`**:
  - Input: `game` (GameState), `animal` (Chicken object).
  - Output: Số nguyên `>= 1` — số phần ăn tiêu thụ trong 1 cú `animal.fed`, tính đủ `baseFoodXp` (`60` cho Lv0–9, `80` cho Lv10–15), `Chonky Feed` XP (`[2, 2.5, 3]`), `Pig Onesie` (`1.05`), và `Mud` (`1.25`).
- **`henFeedBatchCost(game, animal, now = Date.now())`**:
  - Input: `game`, `animal`, `now`.
  - Output: `number` — `henFeedUnitCost(game, animal, now) * henFeedBatchSize(game, animal)`.

## 2. `src/modules/hen-house.js` — `tickHen` (Phaser Feed Branch)

- Khi tạo `henTask`: khởi tạo thêm `mixFallbackIds: new Set()`.
- Tính `batchCost = henFeedBatchCost(game, animal, now)`.
- Kiểm tra kho: `if (!task.bulkCovered?.has(fav) && owned + 1e-9 < batchCost)` → mở `task.mix` với `needed = Math.max(1, Math.ceil(batchCost))` và log `Hen House (Phaser): thiếu ${fav} (cần ${Number(batchCost.toFixed(3))}); chuẩn bị trộn thức ăn cho gà ${id}.`.
- Gửi lệnh trong `try/catch`:
  - Gọi `bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: fav })` trước khi gán `task.pending`.
  - Nhánh `catch`: dọn `task.pending = null`; nếu `/not enough/i.test(msg)` thì `task.bulkCovered?.delete?.(fav)` và mở `task.mix` tối đa 1 lần mỗi `id` qua `task.mixFallbackIds`; ngược lại hoặc đã fallback rồi thì `task.skipped.add(id)`. Luôn trả `true` để không làm sập `tick()`.
