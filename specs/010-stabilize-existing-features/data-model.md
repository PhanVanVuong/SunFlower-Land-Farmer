# Data Model: Sửa lỗi & Ổn định chức năng hiện có (`010-stabilize-existing-features`)

**Created**: 2026-12-27 | **Spec**: [spec.md](spec.md)

---

## 1. RunState (`RUN_STATE_KEY`)

- **Storage**: `localStorage["sfl-auto-farmer-running"]` (key cố định, không đổi).
- **Values**: `"1"` (đang chạy / cần tự khôi phục), `"0"` (người dùng đã chủ động tắt), `null` (chưa từng lưu — lần chạy đầu).
- **State Transitions**:
  - `page load` + `"0"` → giữ trạng thái tắt (`running = false`, `autoStartPending = false`, `log("Đang tắt.")`).
  - `page load` + `"1"` hoặc `null` → `autoStartPending = true` → chờ game sẵn sàng rồi bấm `#start`.
  - `#start` click thành công → `rememberRunning(true)` (`"1"`).
  - `stop(reason, false)` (nút Tắt, `Esc`, lỗi dừng an toàn, mất mạng, Reset cấu hình) → `rememberRunning(false)` (`"0"`).
  - `stop(reason, true)` (`checkAutoReload` lúc 07:00, `stopForUnload`) hoặc Watchdog 24/7 → giữ `"1"` (`preserveResume = true`).

---

## 2. UserSettings & GiftTargetFarm (`savedSettings`)

- **Storage**: `localStorage["sfl-auto-farmer-settings-v1"]` — giữ nguyên 100% cấu trúc `SETTINGS_BACKUP_KEYS` và tương thích `parseSettingsBackup`.
- **Field**: `savedSettings.controls["gift-target-farm"]` (`string`)
  - **Validation Rules**:
    - `raw === ""` → hợp lệ, lưu `""`.
    - `/^\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw))` → hợp lệ, lưu `raw` (đã trim).
    - Mọi chuỗi khác (`"abc"`, `"0"`, `"-5"`, `"12.3"`, tràn `MAX_SAFE_INTEGER`) → không hợp lệ, giữ nguyên giá trị hợp lệ trước đó (`savedSettings.controls?.["gift-target-farm"] ?? ""`).
- **Panel Activation Predicates**:
  - `#start` bổ sung kiểm tra: `auto-buy-axe`, `auto-buy-pickaxe`, `auto-daily-shipment`, `auto-axe-restock`, `auto-daily-reward`, `auto-reward-box`, `auto-gift-claim`, `auto-gift-send`, `auto-giant-fruit`.
  - `syncPanelTabDots()`:
    - `social`: `social-help || social-cheer || auto-gift-claim || auto-gift-send`.
    - `settings`: `power || auto-daily-reward || auto-reward-box || auto-giant-fruit`.

---

## 3. PlacedCollectible (`hasBuiltCollectible`)

- **Surfaces**: `collectibleSurfaces(game)` = `[game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean)`.
- **Item Fields**:
  - `coordinates`: `{ x: number, y: number }` (bắt buộc tồn tại và khác `null`/`undefined`).
  - `readyAt?`: `number` (epoch ms; mặc định `0` nếu không có).
  - `used?`: `boolean` (nếu `true` thì đã tiêu hao, không còn hiệu lực).
- **Validity Predicate**:
  ```js
  Boolean(item && item.coordinates !== undefined && item.coordinates !== null && Number(item.readyAt ?? 0) <= now && !item.used)
  ```

---

## 4. AgingShedDirectJob (`saltTask` & `AGING_FISH_BASE_XP`)

- **Task Object (`saltTask`, `stage: "direct"`)**:
  - `action`: `"Collect" | "Start"`
  - `rack`: `"aging" | "spice"`
  - `recipe?`: `string` (tên loài cá hoặc `"Refined Salt"` / công thức đơn giao hàng)
  - `id?`: `string` (ID job sẵn sàng khi `action === "Collect"`)
  - `jobId?`: `string` (8 ký tự sinh phía client dùng cho `slotId` của `agingRack.started` hoặc `jobId` của `spiceRack.started`)
  - `rank?`: `number | null` (`1..4` cho `salt-fish-amount-${rank}`)
  - `deliveryItem?`: `string` (nếu do `deliverySaltRequest` khởi tạo — không trừ quota người dùng)
  - `before`: `string[]` (danh sách ID job trước khi gửi lệnh)
  - `at`: `number` (timestamp bắt đầu bước hiện tại)
- **Complete 38-Fish Base XP Table (`AGING_FISH_BASE_XP`, xác minh từ `consumables.ts`)**:
  | Cá | Base XP | Base Salt (`round(maxXP/50)`) | Cá | Base XP | Base Salt (`round(maxXP/50)`) |
  |---|---:|---:|---|---:|---:|
  | Anchovy | 80 | 5 | Parrotfish | 440 | 44 |
  | Red Snapper | 100 | 6 | Porgy | 250 | 20 |
  | Butterflyfish | 110 | 7 | Ray | 430 | 43 |
  | Sea Bass | 140 | 8 | Rock Blackfish | 320 | 26 |
  | Blowfish | 170 | 10 | Saw Shark | 1920 | 192 |
  | Napoleanfish | 180 | 11 | Sea Horse | 240 | 19 |
  | Olive Flounder | 180 | 11 | Squid | 250 | 20 |
  | Tilapia | 190 | 11 | Sunfish | 200 | 12 |
  | Blue Marlin | 200 | 12 | Surgeonfish | 210 | 17 |
  | Football fish | 200 | 12 | Trout | 330 | 26 |
  | Mahi Mahi | 200 | 12 | Tuna | 200 | 12 |
  | Walleye | 210 | 17 | Weakfish | 210 | 17 |
  | Clownfish | 210 | 17 | Whale Shark | 1370 | 137 |
  | Halibut | 220 | 18 | White Shark | 2000 | 200 |
  | Moray Eel | 220 | 18 | Zebra Turkeyfish | 220 | 18 |
  | Oarfish | 220 | 18 | Angelfish | 250 | 20 |
  | Horse Mackerel | 250 | 20 | Barred Knifejaw | 580 | 58 |
  | Muskellunge | 250 | 20 | Cobia | 310 | 25 |
  | Coelacanth | 410 | 41 | Hammerhead shark | 750 | 75 |
- **Salt Cost Formula (`agingSaltCost(fish, game)`)**:
  - `maxXP = baseXP <= 200 ? baseXP * 3 : baseXP <= 330 ? baseXP * 4 : baseXP * 5`
  - `baseCost = baseXP ? Math.round(maxXP / 50) : 1`
  - `ager = Math.max(0, Math.min(3, Math.floor(Number(game?.bumpkin?.skills?.Ager || 0))))`
  - `mult = ager ? ager + 1 : 1`
  - `surferHair`: `true` nếu `"Surfer Hair"` nằm trong `Object.values(game?.bumpkin?.equipped || {})` hoặc `Object.values(game?.farmHands?.bumpkins || {}).some(h => Object.values(h?.equipped || {}).includes("Surfer Hair"))`
  - `cost = baseCost * mult * (surferHair ? 0.5 : 1)`
- **State Transitions (`stage: "direct"`)**:
  - `idle` → có `dispatch` + `work` → gửi event trong `try/catch`:
    - Throw error → ghi `saltDeferUntil` (+ `deliveryCookBlocked` nếu `deliveryItem`, + `agingRackCap` nếu lỗi slot), `saltTask = null`, trả `false`.
    - Dispatch OK → `stage = "direct"`.
  - `direct` → timeout `15000ms` qua `taskEvaluateTimeout` → recover (`nextSaltCheck = now + deferMs`, `saltTask = null`) hoặc `stop(...)`.
  - `direct` → state xác nhận thay đổi → trừ hạn mức (`salt-fish-amount-${rank}` hoặc `refined-salt-amount` khi `!deliveryItem`), gọi `saveSettings()`, nếu còn `saltWork(game)` kế tiếp thì dispatch nối tiếp ngay; nếu hết thì kích `saving` (nếu có `actions`), xóa `deliverySaltRequest`, `saltTask = null`.

---

## 5. EventCrop & Seed (`Saltwort`, `Crystal Leaf`)

- `CROP_GROW_SECONDS` (`src/core/game-bridge.js`):
  - `Saltwort: 43200` (12h)
  - `"Crystal Leaf": 86400` (24h)
- `DELIVERY_BETTY_SELL_PRICES` (`src/modules/delivery.js`):
  - `Saltwort: 50` (đã có)
  - `"Crystal Leaf": 50` (thêm mới)
- `SEED_BUY_RULES` (`src/modules/tools-and-seeds.js`, tuple `[baseStock, price, requiredXP, plantingSpot, multiplier]`):
  - `"Saltwort Seed": [0, 10.0, 0, "Crop Plot", 2.5]`
  - `"Crystal Leaf Seed": [0, 10.0, 0, "Crop Plot", 2.5]`
- `seasonalCropSeeds(season, game)` (`src/core/state.js`):
  - Trả về danh sách hạt mùa `CROP_SEASONS[season]` cộng thêm `["Saltwort Seed", "Crystal Leaf Seed"].filter(seed => Number(game?.inventory?.[seed] ?? 0) >= 1)`.
