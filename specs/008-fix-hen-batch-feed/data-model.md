# Data Model: Tính Chuẩn Tổng Thức Ăn Cả Lượt Cho Gà Ăn & Phục Hồi An Toàn

**Feature**: `008-fix-hen-batch-feed` | **Date**: 2026-12-26

## 1. Entity: `ChickenFeedBatch`

| Field | Type | Constraints / Rules |
|---|---|---|
| `xp` | `number` | `Math.max(0, Number(animal?.experience || 0))`. |
| `level` | `number` | `0..15` theo `CHICKEN_LEVEL_XP` (`[0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720]`). |
| `xpUntilReady` | `number` | `xp < 2720 ? levels[level + 1] - xp : 320 - ((xp - 2720) % 320)`; luôn `> 0`. |
| `baseFoodXp` | `number` | `level >= 10 ? 80 : 60` (theo `ANIMAL_FOOD_EXPERIENCE.Chicken` cho món yêu thích). |
| `chonkyXpMul` | `number` | `[1, 2, 2.5, 3][henSkillLevel(skills, "Chonky Feed")]`. |
| `pigOnesieMul` | `number` | `1.05` nếu Bumpkin hoặc Farm Hand đang mặc `"Pig Onesie"`, ngược lại `1`. |
| `mudMul` | `number` | `1.25` nếu `Number(animal?.mud?.harvestsRemaining || 0) > 0`, ngược lại `1`. |
| `foodXp` | `number` | `baseFoodXp * chonkyXpMul * pigOnesieMul * mudMul`. |
| `batchSize` | `number` | `Math.max(1, Math.ceil((xpUntilReady - 1e-9) / foodXp))` (số nguyên dương `>= 1`). |
| `unitCost` | `number` | Kết quả `henFeedUnitCost(game, animal, now)`. |
| `batchCost` | `number` | `unitCost * batchSize`; ngưỡng so sánh kho `owned + 1e-9 < batchCost`. |

## 2. Entity: `FeedMixFallbackState`

| Field | Type | Constraints / Rules |
|---|---|---|
| `task.mixFallbackIds` | `Set<string>` | Khởi tạo trong `henTask` mới (và khởi tạo lười nếu thiếu); mỗi `id` chỉ được mở máy trộn dự phòng tối đa 1 lần trong 1 lượt vào chuồng. |
| `task.bulkCovered` | `Set<string>` | Xóa `fav` khi `bridge.dispatch` ném lỗi `/not enough/i`. |
| `task.skipped` | `Set<string>` | Nhận `id` khi `dispatch` ném lỗi lần 2 (đã có trong `mixFallbackIds`) hoặc lỗi không phải thiếu thức ăn. |
| `task.pending` | `object \| null` | Chỉ gán **sau khi** `bridge.dispatch` không ném lỗi; luôn là `null` trong nhánh `catch`. |

**Chuyển trạng thái khi gửi `animal.fed` (Phaser):**
1. `owned + 1e-9 < batchCost` (và `!task.bulkCovered?.has(fav)`) → mở `task.mix` với `needed = Math.max(1, Math.ceil(batchCost))`.
2. `bridge.dispatch` thành công → gán `task.pending = { id, before, at: Date.now(), mode: "idle" }`.
3. `bridge.dispatch` ném `/not enough/i` lần 1 (`!mixFallbackIds.has(id)`) → xóa `bulkCovered.delete(fav)`, thêm `mixFallbackIds.add(id)`, mở `task.mix` ngay (`pending = null`).
4. `bridge.dispatch` ném `/not enough/i` lần 2 (`mixFallbackIds.has(id)`) hoặc lỗi khác → `pending = null`, `task.skipped.add(id)`.
