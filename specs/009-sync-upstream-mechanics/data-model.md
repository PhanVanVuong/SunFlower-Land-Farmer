# Data Model: 009-sync-upstream-mechanics

## 1. WeatherForecastEvent & WeatherProtectionState

Đọc từ `game.weather`, `collectibleSurfaces(game)` và `game.boostHistory`:

| Field | Type | Source | Validation / Rule |
|---|---|---|---|
| `forecast[]` | `Array<{ name: string, startAt: number, endAt: number }>` | `game.weather.forecast` | Bỏ qua hoàn toàn nếu `game.island?.type === "basic"`. Sự kiện đang hiệu lực khi `Number.isFinite(startAt) && Number.isFinite(endAt) && startAt <= now && now < endAt` (hỗ trợ cả đợt 1 ngày lẫn 2–3 ngày). |
| `greatFreeze` | `{ startAt: number, plotIds: string[] }` | `game.weather.greatFreeze` | Chỉ áp dụng khi `greatFreeze.startAt === activeEvent.startAt` của đợt `greatFreeze` không được bảo vệ. |
| `tornado` | `{ startAt: number, buildings: Array<{ name: string, id: string }> }` | `game.weather.tornado` | Chỉ áp dụng khi `tornado.startAt === activeEvent.startAt` của đợt `tornado` không được bảo vệ. |
| `guardian` | `Spring \| Summer \| Autumn \| Winter Guardian` | `collectibleSurfaces(game)` + `game.boostHistory[guardian]` | Mùa tính theo `weatherSeasonAt(event.startAt)` (chu kỳ 7 ngày từ `Date.UTC(2024, 11, 16)`). Bảo vệ có hiệu lực khi có bản sao đang đặt với `(placedAt ?? 0) <= event.startAt` hoặc cửa sổ `boostHistory` thỏa `from <= event.startAt && event.startAt < to`. Không áp dụng chặn threat cho `heavyRains`. |
| `weatherItem` | `Sandbag \| Balk \| Pest Smoker \| Thaw Stone \| Merino Wool Insulation` | `collectibleSurfaces(game)` | Bản sao phải có `coordinates !== undefined`. Tính `usedUntil` (ưu tiên `placement.usedUntil`, nếu chưa có thì tìm sự kiện đầu tiên giao với `[max(placedAt ?? 0, weatherCheckedUntil ?? 0), now)` chưa được Guardian bảo vệ). Bảo vệ đợt hiện tại khi `usedUntil === undefined || usedUntil === event.endAt`. |

### State Transitions (Threat Protection)
- `Unprotected` → `Protected` (giữa đợt): người chơi đặt `Thaw Stone` / `Balk` mới chưa dùng → `usedUntil === event.endAt` → mở khóa ngay lập tức.
- `Protected (used)` → `Unprotected` (đợt sau): vật phẩm đã có `usedUntil === prevEvent.endAt < currentEvent.endAt` và chưa được làm mới → không bảo vệ đợt mới.
- `Active` → `Inactive`: khi `now >= event.endAt` → không còn trong khoảng `[startAt, endAt)` → mở khóa tự động.

## 2. TornadoBuildingDisablePick

| Field | Type | Rule |
|---|---|---|
| `name` | `string` | 1 trong 12 công trình sản xuất bot quản lý: `Crafting Box`, `Fire Pit`, `Kitchen`, `Bakery`, `Deli`, `Smoothie Shack`, `Fish Market`, `Compost Bin`, `Turbo Composter`, `Premium Composter`, `Aging Shed`, `Hen House`. |
| `id` | `string \| undefined` | Nếu truyền `id`, chỉ kiểm tra đúng bản sao có `b.id === id`. Nếu không truyền `id`, lấy các bản sao có `coordinates !== undefined` (nếu có ít nhất 1 bản đang đặt), ngược lại lấy tất cả bản sao. |
| `disabled` | `boolean` | `checked.length > 0 && checked.every(b => pick.buildings.some(p => p.name === name && p.id === b.id))`. |

## 3. PetRequestFoodXP & PetFoodDifficulty

Khai báo trong `src/data/game-data.js` (giữa `COOKING_BUILDINGS` và `FLOWER_COMMON_SEEDS`):

- **`PET_REQUEST_FOOD_XP.easy`** (14 món):
  - `Mashed Potato: 10`, `Rhubarb Tart: 10`, `Pumpkin Soup: 10`, `Cheese: 10`
  - `Reindeer Carrot: 15`, `Sunflower Crunch: 15`
  - `Bumpkin Broth: 20`, `Quick Juice: 20`
  - `Roast Veggies: 25`, `Club Sandwich: 25`
  - `Popcorn: 30`, `Fruit Salad: 30`, `Carrot Juice: 30`, `Purple Smoothie: 30`
- **`PET_REQUEST_FOOD_XP.medium`** (26 món):
  - `Boiled Eggs: 50`, `Cabbers n Mash: 65`, `Cauliflower Burger: 65`, `Fermented Carrots: 65`, `Bumpkin Salad: 70`, `Orange Juice: 80`, `Fried Tofu: 85`, `Kale Stew: 85`, `Goblin's Treat: 95`, `Sunflower Cake: 95`, `Blueberry Jam: 95`, `Sauerkraut: 95`, `Apple Juice: 95`, `Cornbread: 105`, `Pumpkin Cake: 105`, `Potato Cake: 105`, `Apple Pie: 110`, `Orange Cake: 115`, `Carrot Cake: 115`, `Power Smoothie: 115`, `Tofu Scramble: 130`, `Fancy Fries: 130`, `Bumpkin Detox: 130`, `Sour Shake: 130`, `Pancakes: 135`, `Bumpkin ganoush: 135`
- **`PET_REQUEST_FOOD_XP.hard`** (27 món, gồm 3 món Truffle mới):
  - `Cabbage Cake: 150`, **`Ember-Roasted Truffle Potatoes: 160`**, `Wheat Cake: 165`, `Cauliflower Cake: 170`, `Kale Omelette: 175`, `Radish Cake: 175`, `Beetroot Cake: 175`, `Banana Blast: 175`, `Parsnip Cake: 180`, `Eggplant Cake: 185`, `The Lot: 195`, `Bumpkin Roast: 250`, `Goblin Brunch: 250`, `Rice Bun: 255`, `Antipasto: 275`, `Steamed Red Rice: 275`, `Grape Juice: 285`, `Honey Cake: 315`, `Caprese Salad: 385`, `Blue Cheese: 385`, `Slow Juice: 430`, `Pizza Margherita: 515`, `Spaghetti al Limone: 515`, `Lemon Cheesecake: 515`, `Honey Cheddar: 515`, **`Truffle Cake: 515`**, **`Creamy Truffle Risotto: 515`**
- **`PET_REQUESTS`**: suy trực tiếp từ `Object.keys(PET_REQUEST_FOOD_XP[tier])`.
- **`PET_FOOD_XP`**: bảng phẳng `{ ...easy, ...medium, ...hard }`.

## 4. CookingQueueJob & CookingOilLedger

| Field / Constant | Type / Value | Rule |
|---|---|---|
| `COOKING_BOOST_SPEED` | `{ "Super Totem": 2, "Time Warp Totem": 2, "Gourmet Hourglass": 2, "Legendary Shrine": 2, "Boar Shrine": 1.25 }` | Truyền vào `collectBoostWindows` — tự động gộp `Super Totem` & `Time Warp Totem` (không nhân đôi) và tự động gộp `Golden Shrine` với `Boar Shrine` (không nhân đôi). |
| `COOKING_OIL_RATE` | `{ "Fire Pit": 1, Kitchen: 5, "Smoothie Shack": 8, Bakery: 10, Deli: 12 }` | Mức dầu tiêu thụ mỗi ngày work (24h = `86400000` ms). |
| `COOKING_OIL_CLOCK_RATE` | `{ "Fire Pit": 1.25, Kitchen: 6.75, "Smoothie Shack": 11.5, Bakery: 15.5, Deli: 20 }` | Fallback cho món cũ trước khi có `recipe.oilRate`. |
| `job.startedAt` | `number \| undefined` | Mốc neo nếu có; nếu thiếu thì nối tiếp bằng `previousReadyAt`. |
| `job.baseDurationMs` | `number \| undefined` | Nếu thiếu (món legacy) hoặc thiếu cả `startedAt` lẫn `previousReadyAt`, giữ `Number(job.readyAt)`. |
| `job.oilBoost`, `job.oilRate` | `number \| undefined` | Nếu `building.oilSettledAt !== undefined && job.oilBoost !== undefined && tank > 0`, thêm cửa sổ tốc độ `speed = 1 / (1 - job.oilBoost)` từ `Math.max(startedAt, building.oilSettledAt)` tới khi cạn phần dầu phủ được của món. |
| `Fish Market` (`building.processing`) | `Array<{ readyAt: number }>` | Bỏ qua `COOKING_BOOST_SPEED` và dầu; trả thẳng `jobs.map(j => Number(j.readyAt))`. |

## 5. ModuleTornadoStatusDisplay

| Module | UI Element | Vietnamese Status Text | Defer (ms) |
|---|---|---|---|
| Crafting Box | `#crafting-status` | `Crafting Box đang bị khóa bởi bão Tornado.` | `15000` |
| Cooking (6 nhà) | `#${kind}-status` | `${COOKING_BUILDINGS[kind]} đang bị khóa bởi bão Tornado.` | `15000` |
| Aging Shed | `#ferm-status` | `Aging Shed đang bị khóa bởi bão Tornado.` | `15000` |
| Composters | (throttle retry) | Bỏ qua công trình bị khóa, log gọn nếu cần | `15000` |
| Hen House | `#hen-timing-status` | `Hen House đang bị khóa bởi bão Tornado.` | `15000` |
