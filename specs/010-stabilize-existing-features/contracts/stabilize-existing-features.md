# Interface Contracts & Test Slice Boundaries (`010-stabilize-existing-features`)

**Created**: 2026-12-27 | **Plan**: [plan.md](../plan.md)

---

## 1. Function & Helper Contracts

### `src/core/game-bridge.js`
- `function hasBuiltCollectible(game, name, now = Date.now()): boolean`
  - **Placement**: Ngay sau `collectibleSurfaces(game)`, **trước** `function phaserPlotWeatherLocked(`.
  - **Semantics**: Trả về `true` khi và chỉ khi tồn tại phần tử `item` trong bất kỳ surface nào của `collectibleSurfaces(game)` có `item[name]` thỏa `item.coordinates !== undefined && item.coordinates !== null && Number(item.readyAt ?? 0) <= now && !item.used`.

### `src/core/state.js`
- `function seasonalCropSeeds(season, game = null): string[]`
  - Trả về `(CROP_SEASONS[season] || []).map(name => \`${name} Seed\`)` nối thêm các hạt trong `["Saltwort Seed", "Crystal Leaf Seed"]` mà `Number(game?.inventory?.[seed] ?? 0) >= 1` (khi `CROP_SEASONS[season]` tồn tại).

### `src/core/runtime.js`
- `function hasActiveBlockingTask(): boolean`
  - **Placement**: Ngay trên `function checkAutoReload()`, **trước** `function stop(reason,`.
  - **Semantics**: Kiểm tra 23 biến task/trạng thái với `typeof ... !== "undefined"` guard (`socialTask`, `flowerPlantTask`, `cookingTask`, `henTask`, `petTask`, `saltTask`, `saltNodeTask`, `craftingTask`, `deliveryTask`, `axeRestockTask`, `seedBuyTask`, `giantFruitTask`, `dailyRewardTask`, `giftTask`, `rewardBoxTask`, `compostTask`, `honeyTask`, `power`, `saving`, `pending`, `woodRow`, `preparedTarget`, `itemSelection`).
- `function stop(reason, preserveResume = false)`
  - Bổ sung đặt lại: `if (typeof tick === "function") tick._errCount = 0;` và `if (typeof giftClaimFailCount !== "undefined") giftClaimFailCount = 0;`.

### `src/modules/power-skills.js`
- `tickPower(game, candidates, recoveringTrees, sharedNodes = null)`:
  - `Salt Surge`: `autoRake = Boolean(((typeof enabled !== "undefined" && enabled.saltNode) || uiEl("auto-salt-node")?.checked) && (hasIdol || Number(game.inventory?.["Salt Rake"] || 0) >= 1))`
  - `Barnyard Rouse`: `autoHen = Boolean((typeof enabled !== "undefined" && enabled.hen) || uiEl("auto-hen")?.checked)`; chỉ chặn chờ theo `Object.values(game.henHouse?.animals || {})` có `awakeOf(a) < now && a.state !== "sick"`.
  - `Petal Blessed`: `autoFlower = Boolean(((typeof enabled !== "undefined" && enabled.flower) || uiEl("auto-flower")?.checked) && (uiEl("auto-plant-flower")?.checked || uiEl("auto-harvest-flower")?.checked))`.

### `src/modules/salt-and-compost.js`
- `const AGING_FISH_BASE_XP = { ... }` (38 loài cá) + `function agingSaltCost(fish, game): number`
  - **Placement**: Giữa `function saltWork(` và `function tickSalt(` (ngay trước `function saltCanStartJob(`).
- **Direct Dispatch XState Event Payloads** (đã xác minh từ `sunflower-land/sunflower-land` `main`):
  - Aging Rack Start: `{ type: "agingRack.started", fish: work.recipe, slotId: jobId }`
  - Aging Rack Collect: `{ type: "agingRack.collected" }`
  - Spice Rack Start: `{ type: "spiceRack.started", recipe: work.recipe || "Refined Salt", jobId }`
  - Spice Rack Collect: `{ type: "spiceRack.collected" }`

### `src/modules/pets.js`
- `function tickPetWake(game, nodes, saveState): boolean`
  - Guard đầu hàm: nếu `(typeof enabled !== "undefined" && !enabled.pet) || !uiEl("pet-wake")?.checked` → `petWakePending = null; return false;`.

### `src/ui/panel-controls.js`
- `saveSettings()`: nhánh riêng cho `input.id === "gift-target-farm"` trước fallback số chung.
- `syncPanelTabDots()`:
  - `social`: bổ sung `uiEl("auto-gift-claim")?.checked`.
  - `settings`: bổ sung `uiEl("auto-daily-reward")?.checked || uiEl("auto-reward-box")?.checked || uiEl("auto-giant-fruit")?.checked`.

### `src/core/loop.js`
- `tick()`: thêm `typeof rewardBoxSkippedIds !== "undefined" ? rewardBoxSkippedIds : null` vào `maps` của `pruneExpiredMaps`.
- `#start` handler: bổ sung 9 checkbox mới (`auto-buy-axe`, `auto-buy-pickaxe`, `auto-daily-shipment`, `auto-axe-restock`, `auto-daily-reward`, `auto-reward-box`, `auto-gift-claim`, `auto-gift-send`, `auto-giant-fruit`).
- Auto-start cuối file: kiểm tra `localStorage.getItem(RUN_STATE_KEY) === "0"` → gọi `log("Đang tắt.");` và không gọi `startWhenReady()`.

---

## 2. Build CLI Contract (`scripts/build.js`)

| Lệnh | Hành vi | `@match` trong `sunflower_land_auto_farmer.js` |
|---|---|---|
| `node scripts/build.js` | Build bản phát hành chuẩn + `node --check` | Chỉ `https://sunflower-land.com/*` |
| `node scripts/build.js --verify` | Build chuẩn + `node --check` + chạy toàn bộ `tests/*.test.cjs` | Chỉ `https://sunflower-land.com/*` |
| `node scripts/build.js --dev` | Build bản kiểm thử cục bộ + `node --check` | `https://sunflower-land.com/*` + `http://localhost:3000/*` |
| `node scripts/build.js --version X.Y.Z --verify` | Cập nhật `@version`, build chuẩn + kiểm thử | Chỉ `https://sunflower-land.com/*` |

---

## 3. Load-Bearing Test Slice Boundary Matrix (KHÔNG ĐƯỢC PHÁ VỠ)

| File Test | Anchor đầu .. Anchor cuối | Ràng buộc bắt buộc |
|---|---|---|
| `tests/boost-windows.test.cjs`, `tests/crafting-box.test.cjs`, `tests/cooking.test.cjs` | `  function randomCropId(` .. `  function phaserPlotWeatherLocked(` | `hasBuiltCollectible` PHẢI nằm trước `  function phaserPlotWeatherLocked(`. |
| `tests/power-skills.test.cjs` | `  function allTreesChopped(` .. `  function hitPoint(` | Guard `typeof hasBuiltCollectible === "function"` và `typeof enabled !== "undefined"`. |
| `tests/tool-buy.test.cjs` | `  let axeRestockTask =` .. `  // stock, coin price` | Guard `typeof hasBuiltCollectible === "function"` trong `minToolRequired`. |
| `tests/seed-buy-queue.test.cjs` | `  const SEED_BUY_RULES =` .. `  let henTask = null,` và `  const CROP_SEASONS =` .. `  const _uiCache =` | Guard `typeof hasBuiltCollectible === "function"` trong `seedBuyPrice`; giữ `seasonalCropSeeds` trước `  const _uiCache =`. |
| `tests/salt-work.test.cjs`, `tests/salt-aging.test.cjs` | `  function saltWork(` .. `  function tickSalt(` và `  function tickSalt(` .. `  let honeyTask =` | Đặt `AGING_FISH_BASE_XP` và `agingSaltCost` giữa `  function saltWork(` và `  function tickSalt(`. |
| `tests/ui-settings.test.cjs`, `tests/anti-ban-guard.test.cjs` | `  function stop(reason,` .. `  function danger(` và `  function syncPanelTabDots()` .. `  showPanelTab(` | Đặt `hasActiveBlockingTask()` trước `  function checkAutoReload()`; giữ mọi reset của `stop()` nằm trong thân `stop()`. |
| `tests/crafting-box.test.cjs` | `  function cookingCapacity(` .. `  function cookingQueueFull(` | Không chỉnh sửa khu vực này. |
