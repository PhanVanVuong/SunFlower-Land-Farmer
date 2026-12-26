# Contract: Internal Boost & Timer Helpers

**Feature**: `006-sync-boost-timers` | **Date**: 2026-12-26

## 1. `src/core/game-bridge.js` (trong slice `randomCropId .. phaserPlotWeatherLocked`)

- **`BOOST_EXPIRY_MS`**: Object ánh xạ tên vật phẩm tạm thời sang thời hạn ms (theo bảng trong `data-model.md`).
- **`GOLDEN_SHRINE_BUFFS`**: `Set` gồm `Obsidian Shrine` và toàn bộ Pet Shrine được Golden Shrine đại diện (loại trừ `Legendary Shrine`, `Trading Shrine`).
- **`goldenShrinePeriods(game)`**:
  - Input: `game` (GameState snapshot).
  - Output: Mảng `{ from: number, to: number }[]` hợp nhất từ mọi bản ghi `"Golden Shrine"` trên 4 bề mặt (`collectibles`, `home.collectibles`, `interior.ground.collectibles`, `interior.level_one.collectibles`) có `coordinates !== undefined && Number.isFinite(placedAt)` (`to = Number.MAX_SAFE_INTEGER`), cộng với `game.boostHistory?.["Golden Shrine"]`.
- **`collectBoostWindows(game, speedMap, extra = [])`**:
  - Giữ nguyên chữ ký hàm.
  - Nếu `GOLDEN_SHRINE_BUFFS.has(name)`, tự động đưa `goldenShrinePeriods(game)` vào cùng `bucket` của `name` trước khi `mergeBoostWindows(bucket)` để không bao giờ nhân đôi tốc độ với Shrine gốc.
- **`weatherFloodWindows(game)`**:
  - Input: `game`.
  - Output: Mảng `BoostWindow[]` (`speed: 0.5`) đã gộp từ `game.weather?.forecast` (`name === "flood"`), trả về `[]` nếu có bất kỳ Season Guardian hoặc Sandbag đặt trên 4 bề mặt hoặc trong `boostHistory`.
- **`ONE_DAY_WEATHER_FROM`**: `Date.UTC(2026, 11, 28)` (`1798416000000`).
- **`phaserCropWindows(plot, game)`**:
  - Dùng `weatherFloodWindows(game)`.
  - Với mỗi `ev` loại `"sunshower"` trong `game.weather?.forecast`: nếu `ev.startAt >= ONE_DAY_WEATHER_FROM || (ev.endAt - ev.startAt) <= 86400000`, dùng `{ base: 2, boosted: 3, both: 4 }`; ngược lại dùng `{ base: 1.3, boosted: 1.6, both: 2 }`.
- **`phaserFruitStage(patch, game, now)`**, **`phaserTreeReadyAt(tree, game)`**, **`phaserStoneReadyAt(rock, game)`**:
  - Truyền `weatherFloodWindows(game)` vào tham số `extra` của `collectBoostWindows`.

## 2. `src/modules/hen-house.js`

- **`henAwakeAt(animal, game)`**:
  - Giữ nguyên chữ ký và giữ nguyên vị trí bắt đầu slice `  function henAwakeAt(` cho `tests/wait-timers.test.cjs` và `tests/hen-cure.test.cjs`.
  - Nếu `animal.baseDurationMs === undefined`, trả về `Number(animal.awakeAt || 0)`.
  - Xác định Shrine theo `animal.type || "Chicken"`: `Chicken → "Bantam Shrine"`, `Cow`/`Sheep → "Collie Shrine"`, khác (`Pig`, ...) → `null`.
  - Nếu không có Shrine: trả về `Number(animal.asleepAt) + Math.max(0, Number(animal.baseDurationMs))`.
  - Nếu có Shrine: dùng `collectBoostWindows(game, { [shrineName]: 1.35 })` + `computeReadyAt` khi sẵn có; có nhánh fallback nội tuyến tính đúng `shrineName` + `Golden Shrine` khi chạy độc lập trong `tests/wait-timers.test.cjs`.
- **`henHasActiveBantamShrine(game, now = Date.now())`**:
  - Trả về `true` nếu có `Bantam Shrine` đang đặt chưa hết hạn **hoặc** có `Golden Shrine` đang đặt (`coordinates !== undefined && Number.isFinite(placedAt) && placedAt <= now`).

## 3. `src/modules/flowers.js`

- **`flowerHarvestChoice(game, nodes)`**:
  - Nhánh Phaser dùng `collectBoostWindows(game, { "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 }, typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : [])`.

## 4. `src/modules/power-skills.js`

- **`Petal Blessed`**: dùng `{ "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 }` + `weatherFloodWindows(game)`.
- **`Greenhouse Guru`**: dùng `collectBoostWindows` với `Super Totem: 2`, `Time Warp Totem: 2`, `Tortoise Shrine: 1.5`, cộng `Harvest Hourglass: 1.35` (`Rice`/`Olive`) hoặc `Orchard Hourglass: 1.35` (`Grape`), cộng `Greenhouse Glow: 1.25` (nếu có `pot.fertiliser?.name === "Greenhouse Glow"` và `Number.isFinite(pot.fertiliser.fertilisedAt)`), và `computeReadyAt`.
- **`Grease Lightning`**: dùng `{ "Stag Shrine": 1.35 }` + `weatherFloodWindows(game)`.
- **`powerReadyAt(game, name)`**: giữ nguyên giao diện và công thức đã xác nhận khớp 100% upstream.
