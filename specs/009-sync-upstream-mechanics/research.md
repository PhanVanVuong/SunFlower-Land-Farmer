# Research & Technical Decisions: 009-sync-upstream-mechanics

**Date**: 2026-12-26 | **Upstream Reference**: `sunflower-land/sunflower-land` (`main`, tới `v3.2.2-small-fixes`)

## R1 — Hệ thống Weather Multi-day Threats & Protection Cover

- **Upstream Sources**:
  - `src/features/game/types/weather.ts`
  - `src/features/game/lib/weatherItemCover.ts`
  - `src/features/game/types/weatherItems.ts`
  - `src/features/game/lib/getActiveGuardian.ts`
  - `src/features/game/lib/season.ts`
- **Decision**:
  Bổ sung nhóm hàm thuần xác định thời tiết & lớp bảo vệ vào `src/core/game-bridge.js`, đặt **trước** `function phaserPlotWeatherLocked(` để cả `tests/boost-windows.test.cjs` lẫn `tests/crafting-box.test.cjs` (đều cắt `boostBody` tới mốc `function phaserPlotWeatherLocked(`) tự động nạp đủ:
  - `WEATHER_GUARDIANS = { spring: "Spring Guardian", summer: "Summer Guardian", autumn: "Autumn Guardian", winter: "Winter Guardian" }`
  - `WEATHER_THREAT_ITEMS = { flood: "Sandbag", tornado: "Balk", insectPlague: "Pest Smoker", greatFreeze: "Thaw Stone", heavyRains: "Merino Wool Insulation" }`
  - `weatherSeasonAt(at)`: tái hiện `populateSeason(createdAt)` với `FIRST_WEEK_START_AT = Date.UTC(2024, 11, 16)`, `weeksSinceStart = Math.max(Math.floor((at - FIRST_WEEK_START_AT) / (7 * 86400000)), 0)`, trả mùa tương ứng trong `["spring", "summer", "autumn", "winter"][weeksSinceStart % 4]`.
  - `weatherGuardianOutAt(game, startAt)`: kiểm tra Guardian ứng với mùa của `startAt` có bản sao đang đặt (`coordinates !== undefined && (placedAt ?? 0) <= startAt`) trên `collectibleSurfaces(game)` hoặc có khoảng trong `game.boostHistory?.[guardian]` thỏa `w.from <= startAt && startAt < w.to`.
  - `weatherIsCoveredByGuardian(game, event)`: đúng với các threat bảo vệ (`event.name !== "heavyRains"`) khi `weatherGuardianOutAt(game, event.startAt)` đúng.
  - `weatherItemUsedUntil(game, item, placement, events, now)`: nếu `placement.usedUntil !== undefined` trả `placement.usedUntil`; nếu `!placement.coordinates` trả `undefined`; ngược lại tính `from = Math.max(placement.placedAt ?? 0, placement.weatherCheckedUntil ?? 0)`, tìm sự kiện đầu tiên trong `events` thỏa `ev.name === eventName && ev.startAt < now && from < ev.endAt && !weatherIsCoveredByGuardian(game, ev)` và trả `ev?.endAt`.
  - `weatherUnprotectedThreat(game, name, now)`: đọc `events = game.island?.type === "basic" ? [] : (game.weather?.forecast || [])`, tìm sự kiện `ev.name === name && ev.startAt <= now && now < ev.endAt`; trả `null` nếu được Guardian bảo vệ hoặc có bản sao vật phẩm chống thiên tai đặt trên đảo với `usedUntil === undefined || usedUntil === ev.endAt`; ngược lại trả `ev`.
  - Đồng thời nâng cấp `weatherFloodWindows(game)` tái sử dụng kiểm tra Guardian/Sandbag theo từng đợt `flood` (vẫn tương thích 100% với các ca test hiện có trong `tests/boost-windows.test.cjs`).
- **Rationale**:
  Khớp 1:1 với `weatherItemCover.ts` của game, xử lý chuẩn các đợt thiên tai kéo dài 2–3 ngày (`v3.1.13`), vật phẩm đã tiêu hao nhưng chưa làm mới (`usedUntil`), đặt vật phẩm giữa đợt thiên tai và Guardian đặt muộn sau `startAt`.
- **Alternatives Considered**:
  - Giữ mốc cứng `86400000` (24 giờ): bị loại vì ngày thứ 2–3 của Great Freeze và Tornado bot sẽ nghĩ đã hết hạn và gửi thao tác lỗi.
  - Chỉ kiểm tra sự tồn tại của `Thaw Stone`/`Balk` trên đảo: bị loại vì vật phẩm đã tiêu hao ở đợt trước (`usedUntil <= now`) không còn bảo vệ đợt mới.

## R2 — Great Freeze Plot Lock & Tornado Building Disable

- **Upstream Sources**:
  - `src/features/game/lib/weatherGreatFreeze.ts`
  - `src/features/game/lib/weatherTornado.ts`
  - `src/features/game/events/landExpansion/{harvest,plant,cook,processResource,startCrafting,startComposter,feedAnimal}.ts`
- **Decision**:
  - Cập nhật `phaserPlotWeatherLocked(id, plot, game, now)` trong `src/core/game-bridge.js`:
    1. Ưu tiên kiểm tra `weatherUnprotectedThreat(game, "greatFreeze", now)`: nếu đang chạy và `game.weather?.greatFreeze?.startAt === ev.startAt` và `Array.isArray(game.weather.greatFreeze.plotIds)`, trả `plotIds.includes(id) || plotIds.includes(String(id))`.
    2. Giữ nguyên fallback đọc `game.calendar` cũ khi không có đợt `forecast` mới.
  - Thêm `isBuildingTornadoDisabled(game, name, id = undefined, now = Date.now())` trong `src/core/game-bridge.js` (trước `function phaserPlotWeatherLocked(`):
    1. Kiểm tra `weatherUnprotectedThreat(game, "tornado", now)` và khớp `game.weather?.tornado?.startAt === ev.startAt`.
    2. Lọc `game.buildings?.[name]` theo `id` (nếu có); khi `id === undefined`, nếu có ít nhất 1 bản sao đang đặt (`coordinates !== undefined`) thì chỉ xét các bản sao đang đặt, ngược lại xét toàn bộ bản sao. Trả `checked.length > 0 && checked.every(b => pick.buildings.some(p => p.name === name && p.id === b.id))`.
    3. Nếu `game.weather?.forecast` không tồn tại, giữ fallback `game.calendar?.tornado` (kiểm tra `!calTornado.protected` và `startedAt > now - 86400000`) + `pick.startAt > now - 86400000`.
  - Gắn `isBuildingTornadoDisabled` (bọc điều kiện `typeof isBuildingTornadoDisabled === "function"` ở các module bị test slice độc lập) vào toàn bộ 4 module quản lý 12 công trình sản xuất:
    1. `src/modules/crafting-box.js`: `isCraftingBoxDisabled` ủy quyền trực tiếp cho `isBuildingTornadoDisabled(game, "Crafting Box", undefined, now)` (giữ fallback nội bộ nếu test không nạp helper).
    2. `src/modules/cooking.js`: trong `tickCooking`, bỏ qua bản sao đang bị Tornado khóa khi chọn `building`; nếu mọi bản sao đều bị khóa, cập nhật `#${kind}-status` thành `${COOKING_BUILDINGS[kind]} đang bị khóa bởi bão Tornado.`, đặt `cookingNextCheck.set(kind, now + 15000)` và trả `false`.
    3. `src/modules/salt-and-compost.js`:
       - `tickComposter`: kiểm tra `isBuildingTornadoDisabled(game, name, building.id, now)` cho `Compost Bin`, `Turbo Composter`, `Premium Composter`; nếu bị khóa thì `compostRetry.set(name, now + 15000)` và `continue`.
       - `tickSalt`: kiểm tra `isBuildingTornadoDisabled(startGame, "Aging Shed", undefined, now)` trước khi chạy fermentation hoặc mở Aging Shed; nếu bị khóa thì cập nhật `#ferm-status` (nếu có) thành `Aging Shed đang bị khóa bởi bão Tornado.`, đặt `nextSaltCheck = now + 15000`, trả `false`.
    4. `src/modules/hen-house.js`:
       - `henSchedule`: nếu `isBuildingTornadoDisabled(game, "Hen House", undefined, now)` thì trả `{ ready: false, next: Infinity, nextKind: "" }`.
       - `tickHen`: khi `!henTask`, nếu `isBuildingTornadoDisabled(startGame, "Hen House", undefined, now)` thì cập nhật `#hen-timing-status` thành `Hen House đang bị khóa bởi bão Tornado.`, đặt `nextHenCheck = now + 15000`, trả `false`.
- **Rationale**: Bao phủ đầy đủ cả 12 công trình sản xuất trong phạm vi bot khớp danh sách `TORNADO_BUILDINGS` của game.
- **Alternatives Considered**: Chỉ cập nhật `Crafting Box` — bị loại vì 11 công trình còn lại vẫn ném lỗi `<Name> is disabled by the Tornado`.

## R3 — Pet Food Rebalance (`v3.1.2`)

- **Upstream Source**: `src/features/game/types/pets.ts` (`PET_REQUEST_FOOD_XP`, `PET_REQUESTS`)
- **Decision**:
  - Định nghĩa `PET_REQUEST_FOOD_XP` trong `src/data/game-data.js` (nằm giữa `const COOKING_BUILDINGS =` và `const FLOWER_COMMON_SEEDS =` để `tests/pet-house.test.cjs` tự động slice vào) với đủ 67 món ăn (14 Easy, 26 Medium, 27 Hard — bổ sung `"Ember-Roasted Truffle Potatoes": 160`, `"Truffle Cake": 515`, `"Creamy Truffle Risotto": 515`).
  - Suy ra `PET_REQUESTS` từ `Object.keys(...)` của `PET_REQUEST_FOOD_XP` và tạo bảng tra phẳng `PET_FOOD_XP`.
  - Xác nhận `cookingIcon(food)` đã có sẵn cả 3 món Truffle trong `COOKING_FOODS` và `FOOD_WEBP`, nên icon và UI panel tự động đồng bộ không cần chỉnh thêm markup.
  - Cập nhật `petSortFoods(foods, order)` trong `src/modules/pets.js`: so sánh độ khó (`easy: 0`, `medium: 1`, `hard: 2`) trước, sau đó tie-break theo `PET_FOOD_XP[a]` và `PET_FOOD_XP[b]` (tăng dần khi `order === "easy"`, giảm dần khi `order === "hard"`).
- **Rationale**: Đồng bộ 100% với bản cân bằng `v3.1.2-pet-food-rebalance` và giữ giao diện gọn không thêm checkbox/nhãn thừa.
- **Alternatives Considered**: Chỉ thêm tên 3 món vào mảng `PET_REQUESTS.hard` mà không lưu XP — bị loại vì không phân biệt được món 150 XP và 515 XP cùng nhóm Hard khi sắp xếp.

## R4 — Cooking Queue Boost Windows & Golden Shrine trên Phaser

- **Upstream Sources**:
  - `src/features/game/lib/cookingReadiness.ts` (`COOKING_OIL_RATE`, `COOKING_OIL_CLOCK_RATE`, `resolveCookingQueueTimings`, `getCookingQueueReadyAts`)
  - `src/features/game/lib/boostWindows.ts` (`COOKING_BOOST_SPEED`, `getCookingBoostWindows`)
  - `src/features/game/events/landExpansion/processResource.ts` (`Fish Market` không dùng `cookingBoostWindows`)
- **Decision**:
  - Thêm `COOKING_OIL_RATE`, `COOKING_OIL_CLOCK_RATE` và `cookingQueueReadyAts(building, game, buildingName = null)` trong `src/modules/cooking.js` ngay sau `buildingJobs(building)` và **trước** `function cookingHasReady(` (giữ nguyên vẹn hoàn toàn ranh giới `function cookingCapacity(` .. `function cookingQueueFull(` mà `tests/crafting-box.test.cjs` đang cắt).
  - Với `Fish Market` (hoặc `building?.processing`), trả nguyên mảng `jobs.map(j => Number(j.readyAt))`.
  - Với 5 nhà bếp (`Fire Pit`, `Kitchen`, `Bakery`, `Deli`, `Smoothie Shack`), khi `game` được truyền vào và `collectBoostWindows`/`computeReadyAt`/`workAccruedAt` tồn tại:
    - Lấy `windows = collectBoostWindows(game, { "Super Totem": 2, "Time Warp Totem": 2, "Gourmet Hourglass": 2, "Legendary Shrine": 2, "Boar Shrine": 1.25 })` (tự động bao gồm `Golden Shrine` nhờ `GOLDEN_SHRINE_BUFFS` mà không chồng đôi `Boar Shrine`, và gộp hai Totem không chồng đôi).
    - Nối chuỗi `startedAt = recipe.startedAt ?? previousReadyAt`; nếu thiếu `baseDurationMs` hoặc `startedAt`, giữ `recipe.readyAt`.
    - Nếu `building.oilSettledAt !== undefined` và `recipe.oilBoost !== undefined` và bình dầu `tank > 0`: áp đúng công thức upstream `resolveCookingQueueTimings` (hỗ trợ cả chế độ đốt theo work `recipe.oilRate` lẫn chế độ đốt theo đồng hồ cũ `recipe.oilRate === undefined`).
  - Cập nhật chữ ký mở rộng tương thích ngược:
    - `cookingHasReady(building, nodes, now = Date.now(), game = null, kind = null)`
    - `cookingWaitingUntil(building, nodes, now = Date.now(), game = null, kind = null)`
    - `cookingQueueFull(game, building, nodes, now = Date.now(), kind = null)`
    và truyền `game, kind` từ `tickCooking`.
- **Rationale**: Giải quyết triệt để việc nhận món chín sớm khi đặt `Golden Shrine` / `Boar Shrine` / `Gourmet Hourglass` / `Legendary Shrine` / `Totem` giữa chừng trên Phaser mà không cần mở modal bếp.
- **Alternatives Considered**: Định kỳ mở modal bếp để đọc live React props — bị loại vì gây nhấp nháy UI, tốn thời gian và dễ xung đột task khác.

## R5 — Tương thích XState v5 & Bỏ React Farm Cũ (`v3.1.0`)

- **Decision**: Giữ nguyên các fallback vô hại (`service?.getSnapshot?.() ?? service?.state`, `#genesisBlock`, `#game-board`) để bảo toàn 100% khả năng tương thích ngược với toàn bộ 277 unit test hiện có; chỉ bổ sung tính toán trực tiếp từ snapshot cho Cooking để không còn lệ thuộc modal DOM mount trên Phaser.
- **Rationale**: Rà soát toàn bộ `src/` xác nhận không còn lệnh XState v4 đã bị gỡ (`.nextEvents`, `.changed`, truy cập `.state` không có `getSnapshot`).
- **Alternatives Considered**: Xóa hàng loạt nhánh DOM fallback — bị loại vì rủi ro cao làm gãy test cũ mà không mang lại lợi ích thực tế.
