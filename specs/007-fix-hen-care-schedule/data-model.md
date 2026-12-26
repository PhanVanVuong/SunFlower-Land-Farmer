# Data Model: Tính Toán Lại Thời Gian Chăm Gà & Đồng Bộ Lịch Vào Hen House

**Feature**: `007-fix-hen-care-schedule` | **Date**: 2026-12-26

## 1. Entity: `AnimalSleepCycle`

Dữ liệu của một con gà/thú đọc từ `game.henHouse.animals[id]` (hoặc `game.barn.animals[id]`):

| Field | Type | Constraints / Rules |
|---|---|---|
| `type` | `"Chicken" \| "Cow" \| "Sheep" \| "Pig" \| undefined` | Mặc định `"Chicken"` nếu thiếu; ánh xạ Shrine: `Chicken → Bantam Shrine`, `Cow/Sheep → Collie Shrine`, khác → `null`. |
| `asleepAt` | `number` | Unix ms bắt đầu ngủ. Nếu `<= 0` hoặc không hữu hạn thì chưa vào giấc ngủ. |
| `awakeAt` | `number` | Unix ms dự kiến thức do game lưu. Dùng làm fallback khi `baseDurationMs === undefined`. |
| `baseDurationMs` | `number \| undefined` | Thời lượng ngủ cơ bản (đã gộp buff vĩnh viễn). Nếu `undefined` và `asleepAt > 0 && awakeAt > asleepAt`, dùng `awakeAt - asleepAt` làm thời lượng đầu vào cho cửa sổ Shrine. |
| `lovedAt` | `number` | Unix ms lần chăm gần nhất (mặc định `0`). Nếu `lovedAt <= asleepAt` thì số lượt chăm trong giấc ngủ hiện tại bằng `0`. |
| `lovesThisSleep` | `number \| undefined` | Số lượt chăm đã dùng trong giấc ngủ hiện tại; nếu `lovedAt > asleepAt` mà thiếu trường này thì mặc định `1`. Tối đa `2` lượt/giấc. |
| `state` | `"idle" \| "happy" \| "ready" \| "sick" \| "sleeping"` | Trạng thái `"ready"` KHÔNG chặn chăm/vuốt khi `now < awakeAt`. |
| `item` | `"Petting Hand" \| "Brush" \| "Music Box"` | Vật phẩm chăm đang yêu cầu; phải nằm trong `henTools` và có số lượng `>= 1` trong `game.inventory`. |
| `experience` | `number` | XP hiện tại dùng xác định cấp độ (`henLevelFromXp`) và thức ăn yêu thích (`henFavFood`). |
| `reward.items` | `Array \| undefined` | Nếu có phần tử (`length > 0`), gà `state === "ready"` bị bỏ qua ở cả `henSchedule` và `tickHen`. |

**Công thức dẫn xuất:**
- `awakeAt = henAwakeAt(animal, game)`
- `careAt = henCareAt(animal, awakeAt)`:
  - Yêu cầu `Number.isFinite(asleepAt) && Number.isFinite(awakeAt) && awakeAt > asleepAt` (không chặn `state === "ready"`).
  - `count = lovedAt <= asleepAt ? 0 : Number(animal.lovesThisSleep ?? 1)`. Nếu `count >= 2` → `Infinity`.
  - `third = (awakeAt - asleepAt) / 3`, `at = Math.max(asleepAt + third, lovedAt + third)`.
  - Trả về `at < awakeAt ? at : Infinity`.

## 2. Entity: `HenScheduleResult`

Kết quả trả về từ `henSchedule(game, now)`:

| Field | Type | Constraints / Rules |
|---|---|---|
| `ready` | `boolean` | `true` chỉ khi có ít nhất 1 hành động hợp lệ thực thi được ngay trong `tickHen`. |
| `next` | `number` | Thời điểm Unix ms sớm nhất của mốc hợp lệ kế tiếp (đã cộng đệm `+ 1000ms`), hoặc `Infinity` nếu không có. |
| `nextKind` | `"Chăm" \| "Thức" \| ""` | Loại mốc tương ứng với `next`; `""` khi `next === Infinity`. |

**Bảng đồng bộ điều kiện (`henSchedule` ↔ `tickHen`):**

| Hành động | Điều kiện chung bắt buộc | Ghi chú đồng bộ |
|---|---|---|
| **Chăm (`needslove`)** | `!henHasGoldEgg(game)` && `hen-care` bật && `now < awakeAt` && `henTools.has(animal.item)` && `inventory[item] >= 1` && `careAt < awakeAt` | Không chặn `animal.state === "ready"`. |
| **Thu sản phẩm (`ready`)** | `animal.state === "ready"` && `hen-collect` bật && `!animal.reward?.items?.length` | Sẵn sàng khi `awakeAt <= now`, ngược lại hẹn `awakeAt + 1000` (`"Thức"`). |
| **Cho ăn (`idle`/`happy`)** | `animal.state !== "ready"` && `hen-feed` bật && `feedableIds.has(id)` && (`hasGoldEgg` \|\| checkbox `hen-food-*` bật) && không bị `henBlockedMeals` khóa | Sẵn sàng khi `awakeAt <= now`, ngược lại hẹn `awakeAt + 1000` (`"Thức"`). |
| **Chữa bệnh (`sick`)** | `animal.state === "sick"` && `hen-cure` bật && `inventory["Barn Delight"] >= henCureCost(game)` | `Oracle Syringe` → `0`, `Medic Apron` → `0.5`, mặc định `1`. |
| **Bounty gà ốm** | `animal.state === "sick"` khớp deal đang bật (`level >= d.level && level - d.level <= maxDiff`) | Nếu đang thức → `ready = true`; nếu đang ngủ (`awakeAt > now`) → đưa `awakeAt + 1000` (`"Thức"`) vào `next`. |

## 3. Entity: `HenExitCooldown`

| Field | Type | Constraints / Rules |
|---|---|---|
| `tickHen._cooldownUntil` | `number` | Unix ms hết thời gian nghỉ bảo vệ thoát chuồng (mặc định `0`). |

**Chuyển trạng thái:**
- Khởi động / `stop()` (`src/core/runtime.js`): `tickHen._cooldownUntil = 0`, `nextHenCheck = 0`.
- Thoát chuồng sạch (`task.stage === "exit"`, `!inside`, `task.skipped.size === 0`): `tickHen._cooldownUntil = 0`, `nextHenCheck = 0`.
- Thoát chuồng còn mục bị bỏ qua (`task.stage === "exit"`, `!inside`, `task.skipped.size > 0`): `tickHen._cooldownUntil = Date.now() + 60000`.
- Auto-recover timeout ở nhánh `bounty`: `tickHen._cooldownUntil = Date.now() + 60000`.
- Đầu `tickHen` (khi `!henTask`): nếu `now < (tickHen._cooldownUntil || 0)` thì trả về `false` ngay.
