# Data Model: Sửa Lỗi Lặp Mở Bulk Mixer Do Tính Sai Khẩu Phần & Sức Chứa Gà

**Feature**: `005-fix-hen-bulk-loop`
**Date**: 2026-12-26

## 1. `henTask.bulkCovered` (Mở rộng state phiên `henTask` trong `src/modules/hen-house.js`)

| Field | Type | Default / Init | Lifecycle & Constraints |
| --- | --- | --- | --- |
| `task.bulkCovered` | `Set<string>` | `new Set()` (khởi tạo khi tạo `henTask` và lười trong `tickHenMix`) | Lưu tên món (vd `"Mixed Grain"`) vừa được thẻ `Bulk Mixer` xác nhận `"All requests covered"` hoặc `"Free feeding active"`. Xóa sạch (`clear()`) ngay khi `task.pending` xác nhận gà đổi fingerprint hoặc khi `henTask = null`. |

## 2. `henSkillLevel(skills, name)` & `henFeedUnitCost(game, animal, now)`

| Function / Entity | Inputs | Output | Constraints |
| --- | --- | --- | --- |
| `henSkillLevel(skills, name)` | `skills: Record<string, number \| boolean>`, `name: string` | `number` (`0`..`3`) | Nếu `raw === true` trả về `1`; nếu là số hữu hạn > 0 trả về `Math.min(3, Math.floor(raw))`; ngược lại `0`. |
| `henFeedUnitCost(game, animal, now)` | `game: GameState`, `animal: Animal`, `now: number` | `number` (`> 0`) | Khởi tạo `qty = 1`, nhân dồn đủ 8 nhóm yếu tố (`Fat Chicken`, `Cluckulator`, `Efficient Feeding`, `Clucky Grazing`, 3 skill diet debuff, `Chonky Feed`, `Bantam Shrine` còn hạn, `Honey Treat`). |
| `henFeedableIds(game)` | `game: GameState` | `Set<string>` | Nếu tổng gà `<= henCapacity(game)` trả về toàn bộ ID. Nếu vượt quá, sort theo `createdAt` tăng dần (tie-break theo thứ tự chèn `index`), loại bỏ `total - capacity` con cũ nhất, trả về `Set` của các con mới nhất còn lại. |

## 3. State Transition Update (`tickHenMix` + `tickHen`)

```text
tickHen (Phaser branch):
  unitCost = henFeedUnitCost(game, animal, now)
  owned = Number(game.inventory[fav] || 0)
  covered = Boolean(task.bulkCovered?.has(fav))
  if (!covered && owned + 1e-9 < unitCost):
    -> mở task.mix (needed = Math.max(1, Math.ceil(unitCost)))
  else:
    -> gửi bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: fav })

tickHenMix (bulk-prepare):
  if henIsBulkMixerDone(dialog):
    if /all\s+requests\s+covered|free\s+feeding\s+active/i.test(dialog.textContent):
      task.bulkCovered.add(mix.item)
    mix.stage = "close"

tickHen (task.pending confirmed):
  if fingerprint(current) !== task.pending.before:
    task.bulkCovered?.clear()
```
