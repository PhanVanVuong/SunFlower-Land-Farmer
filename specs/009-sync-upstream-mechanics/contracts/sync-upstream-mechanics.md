# Internal Module Contracts: 009-sync-upstream-mechanics

## 1. `src/core/game-bridge.js`

**Slice-Boundary Invariant (BẮT BUỘC)**:
- Toàn bộ hằng số & hàm Weather mới (`WEATHER_GUARDIANS`, `WEATHER_THREAT_ITEMS`, `weatherSeasonAt`, `weatherGuardianOutAt`, `weatherIsCoveredByGuardian`, `weatherItemUsedUntil`, `weatherUnprotectedThreat`, `isBuildingTornadoDisabled`) PHẢI đặt **trước** `  function phaserPlotWeatherLocked(` (và sau `  function randomCropId(`) để `tests/boost-windows.test.cjs` và `tests/crafting-box.test.cjs` tự động nạp chúng trong `boostBody`.

### Function Contracts

- `weatherSeasonAt(at: number): "spring" | "summer" | "autumn" | "winter"`
  - Tính mùa theo chu kỳ 7 ngày kể từ `Date.UTC(2024, 11, 16)`.
- `weatherGuardianOutAt(game: object, startAt: number): boolean`
  - Trả `true` nếu Season Guardian ứng với `weatherSeasonAt(startAt)` đang đặt (`coordinates !== undefined && (placedAt ?? 0) <= startAt`) hoặc có cửa sổ `boostHistory[guardian]` chứa `startAt`.
- `weatherIsCoveredByGuardian(game: object, event: { name: string, startAt: number }): boolean`
  - Trả `true` khi `event?.name && event.name !== "heavyRains" && weatherGuardianOutAt(game, event.startAt)`.
- `weatherItemUsedUntil(game: object, item: string, placement: object, events: Array, now: number): number | undefined`
  - Nếu `placement?.usedUntil !== undefined` trả `placement.usedUntil`.
  - Nếu `placement?.coordinates === undefined` trả `undefined`.
  - Tìm sự kiện khớp `WEATHER_THREAT_ITEMS` đầu tiên giao với `[Math.max(placement.placedAt ?? 0, placement.weatherCheckedUntil ?? 0), now)` và chưa được Guardian bảo vệ; trả `ev?.endAt`.
- `weatherUnprotectedThreat(game: object, name: string, now?: number): { name: string, startAt: number, endAt: number } | null`
  - Trả `null` nếu `game?.island?.type === "basic"` hoặc không có sự kiện `name` trong `game?.weather?.forecast` thỏa `startAt <= now && now < endAt`.
  - Trả `null` nếu được Guardian bảo vệ hoặc có bản sao vật phẩm bảo vệ đang đặt với `usedUntil === undefined || usedUntil === ev.endAt`.
  - Ngược lại trả `ev`.
- `isBuildingTornadoDisabled(game: object, name: string, id?: string, now?: number): boolean`
  - Nếu có `game?.weather?.forecast`: kiểm tra `ev = weatherUnprotectedThreat(game, "tornado", now)`; nếu `!ev || game.weather?.tornado?.startAt !== ev.startAt` trả `false`.
  - Nếu không có `game?.weather?.forecast`: giữ fallback `game.calendar?.tornado` (24h, `!protected`) và `pick.startAt > now - 86400000`.
  - Đánh giá danh sách bản sao `game.buildings?.[name]` theo quy tắc `data-model.md §2`.
- `phaserPlotWeatherLocked(id: string, plot: object, game: object, now: number): boolean`
  - Ưu tiên kiểm tra `ev = weatherUnprotectedThreat(game, "greatFreeze", now)`: nếu khớp `game.weather?.greatFreeze?.startAt === ev.startAt` và `Array.isArray(game.weather.greatFreeze.plotIds)`, trả `plotIds.includes(id) || plotIds.includes(String(id))`.
  - Giữ fallback `game.calendar` cũ khi không có `forecast` Great Freeze đang chạy.

## 2. `src/data/game-data.js` & `src/modules/pets.js`

**Slice-Boundary Invariant (BẮT BUỘC)**:
- `PET_REQUEST_FOOD_XP`, `PET_REQUESTS`, `PET_FOOD_XP` PHẢI đặt trong `src/data/game-data.js` **giữa** `  const COOKING_BUILDINGS =` và `  const FLOWER_COMMON_SEEDS =` để `tests/pet-house.test.cjs` tự động cắt đúng.

### Function Contract
- `petSortFoods(foods: string[], order: "default" | "easy" | "hard"): string[]`
  - Nếu `order !== "easy" && order !== "hard"` trả nguyên `foods`.
  - So sánh `rank[petFoodDifficulty(a)]` với `rank[petFoodDifficulty(b)]` trước (`easy: 0`, `medium: 1`, `hard: 2`).
  - Khi cùng độ khó: so sánh `xpA = Number(PET_FOOD_XP?.[a] || 0)` với `xpB = Number(PET_FOOD_XP?.[b] || 0)`:
    - `order === "easy"`: trả `xpA - xpB` (XP thấp trước).
    - `order === "hard"`: trả `xpB - xpA` (XP cao trước).

## 3. `src/modules/cooking.js`

**Slice-Boundary Invariant (BẮT BUỘC)**:
- `COOKING_OIL_RATE`, `COOKING_OIL_CLOCK_RATE`, `cookingQueueReadyAts` PHẢI đặt ngay sau `  function buildingJobs(` và **trước** `  function cookingHasReady(`.
- KHÔNG chèn hàm mới vào khoảng `  function cookingCapacity(` .. `  function cookingQueueFull(` vì `tests/crafting-box.test.cjs` cắt chính xác đoạn đó cho `vipBody`.

### Function Contracts
- `cookingQueueReadyAts(building: object, game?: object | null, buildingName?: string | null): number[]`
  - Đọc `jobs = buildingJobs(building)`. Nếu `buildingName === "Fish Market"` hoặc `Array.isArray(building?.processing)` hoặc không có `game` hoặc không có `collectBoostWindows`/`computeReadyAt`/`workAccruedAt`, trả `jobs.map(j => Number(j.readyAt))`.
  - Tính `windows` với `COOKING_BOOST_SPEED` (`Super Totem` 2, `Time Warp Totem` 2, `Gourmet Hourglass` 2, `Legendary Shrine` 2, `Boar Shrine` 1.25) và nối chuỗi tuần tự (có hỗ trợ bình dầu `oilSettledAt` theo `data-model.md §4`).
- `cookingHasReady(building, nodes, now = Date.now(), game = null, kind = null): boolean`
  - Dùng `cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null)` để kiểm tra có món nào `readyAt <= now` không (giữ kiểm tra live props `readyRecipes?.length > 0` làm dự phòng).
- `cookingWaitingUntil(building, nodes, now = Date.now(), game = null, kind = null): number`
  - Dùng `cookingQueueReadyAts(...)` để trả `Math.min(...readyAts)` khi mọi món đều `> now`, ngược lại `0`.
- `cookingQueueFull(game, building, nodes, now = Date.now(), kind = null): boolean`
  - Dùng `cookingQueueReadyAts(...)` khi `live` props không mount (trường hợp chuẩn trên Phaser) để kiểm tra `readyAts.every(t => Number.isFinite(t) && t > now)`.
- `tickCooking` Tornado guard:
  - Khi chọn `building` (trường hợp không có `plan.pending`), ưu tiên bản sao `b.coordinates && (b.readyAt || 0) <= now && !(typeof isBuildingTornadoDisabled === "function" && isBuildingTornadoDisabled(game, COOKING_BUILDINGS[kind], b.id, now))`.
  - Nếu có bản sao đã xây trên đảo nhưng toàn bộ đều bị Tornado khóa: gán `label.textContent = \`${COOKING_BUILDINGS[kind]} đang bị khóa bởi bão Tornado.\``, `cookingNextCheck.set(kind, now + 15000)`, trả `false`.

## 4. Tornado Guard tại `crafting-box.js`, `salt-and-compost.js`, `hen-house.js`

- Mọi lời gọi từ module có test slice độc lập PHẢI bọc `typeof isBuildingTornadoDisabled === "function" && isBuildingTornadoDisabled(...)`.
- **`src/modules/crafting-box.js`**: `isCraftingBoxDisabled(game, now)` gọi `isBuildingTornadoDisabled(game, "Crafting Box", undefined, now)` khi có sẵn.
- **`src/modules/salt-and-compost.js`**:
  - `tickComposter`: trước khi mở mỗi `name` (`Compost Bin`, `Turbo Composter`, `Premium Composter`), nếu bị Tornado khóa thì `compostRetry.set(name, Date.now() + 15000); continue;`.
  - `tickSalt`: khi `!saltTask`, nếu `Aging Shed` bị Tornado khóa thì cập nhật `#ferm-status` (nếu có) thành `"Aging Shed đang bị khóa bởi bão Tornado."`, đặt `nextSaltCheck = Date.now() + 15000`, trả `false`.
- **`src/modules/hen-house.js`**:
  - `henSchedule(game, now)`: nếu `Hen House` bị Tornado khóa, trả `{ ready: false, next: Infinity, nextKind: "" }`.
  - `tickHen(startGame, sharedNodes)`: khi `!henTask`, nếu `Hen House` bị Tornado khóa, cập nhật `#hen-timing-status` thành `"Hen House đang bị khóa bởi bão Tornado."`, đặt `nextHenCheck = now + 15000`, trả `false`.
