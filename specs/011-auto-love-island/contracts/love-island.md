# Contracts: Tự Động Chơi Love Island & Mở Hộp Thưởng Ngay Khi Gặp (`011-auto-love-island`)

**Date**: 2026-12-30  
**Module**: `src/modules/love-island.js`  
**Integrations**: `scripts/build.js`, `src/core/runtime.js`, `src/core/loop.js`, `src/ui/panel-markup.js`, `src/ui/panel-controls.js`

---

## 1. Hợp đồng Hàm thuần (Pure Logic Contract — kiểm thử trực tiếp trong `tests/love-island.test.cjs`)

Mọi hàm dưới đây PHẢI thuần (không phụ thuộc DOM/window, nhận `now` tường minh) và đặt trong `src/modules/love-island.js` giữa `const LOVE_ISLAND_VISIT_LIMIT_MS =` và cuối file (trước `const DAILY_REWARD_LEVEL_3_XP =` của `src/modules/daily-reward.js`):

| Hàm | Chữ ký | Hợp đồng hành vi |
|---|---|---|
| `getActiveLoveIslandSchedule` | `(game, now = Date.now()) => { startAt, endAt } \| null` | Trả về cửa sổ lịch đầu tiên trong `game?.floatingIsland?.schedule` thỏa `Number.isFinite(startAt) && Number.isFinite(endAt) && now >= startAt && now <= endAt`; trả về `null` nếu đóng hoặc thiếu lịch. |
| `loveIslandDailyCrowdGame` | `(now = Date.now()) => "love_boulder" \| "love_kraken"` | Theo `new Date(now).getUTCDay()`: `0, 2, 5` → `"love_kraken"`; `1, 3, 4, 6` → `"love_boulder"`. |
| `loveIslandDailyCentrePuzzle` | `(now = Date.now()) => "love_push" \| "love_buttons"` | `Math.floor(now / 86400000) % 2 === 0 ? "love_push" : "love_buttons"`. |
| `getLoveIslandClaimsToday` | `(game, now = Date.now()) => FloatingIslandPrizeClaim[]` | Lọc `game?.floatingIsland?.prizeClaims` có `toUtcDayKey(claim.claimedAt) === toUtcDayKey(now)`. |
| `loveIslandPendingGames` | `(game, now = Date.now()) => LoveIslandGameId[]` | Trả về danh sách các trò hôm nay (UTC) chưa có trong `getLoveIslandClaimsToday`, luôn theo thứ tự ưu tiên `[crowdGame, centrePuzzle]`. |
| `shouldSwitchLoveIslandServer` | `(gameName, playerCount, stalledMs = 0) => boolean` | Trả về `true` khi: `love_push` & `playerCount < 5`; `love_buttons` & `playerCount < 15`; `love_boulder` hoặc `love_kraken` & (`playerCount < 2` hoặc (`playerCount < 3 && stalledMs >= 15000`)). |
| `pickBestLoveIslandServer` | `(servers, currentServerId, currentPopulation, triedServers = null, maxPlayers = 125) => Server \| null` | Lọc `s && s.id && s.id !== currentServerId && Number(s.population) < maxPlayers && Number(s.population) > currentPopulation && !(triedServers instanceof Set && triedServers.has(s.id))`. Sắp xếp giảm dần theo `population` (ổn định theo thứ tự gốc) và trả về phần tử đầu tiên (đông nhất chưa đầy, hoặc đông thứ hai khi đông nhất đầy/trùng/đã thử). Trả về `null` nếu không có ứng viên tốt hơn. |
| `computeLoveIslandWalkKeys` | `(fromPos, targetPos, arrivalPx = 8) => { left, right, up, down, arrived }` | Tính trạng thái 4 phím hướng dựa trên chênh lệch `(dx, dy)` giữa `fromPos` và `targetPos`; nếu `Math.hypot(dx, dy) <= arrivalPx` trả về `{ left: false, right: false, up: false, down: false, arrived: true }`. |
| `pickLovePushTarget` | `(round, playerPos) => { boulder, direction, approachPos, pushKeys } \| null` | Chọn tảng đá chưa vào đích (`!round.sunk[i]`) ưu tiên hướng có `pushes[i][dir] > 0` lớn nhất; nếu chưa có ai đẩy, chọn tảng gần `playerPos` nhất và hướng về ô đích trống gần nhất trong `LOVE_PUSH_TARGETS`. Trả về tọa độ áp sát phía đối diện (`boulderCentre - delta * 16`) và phím giữ hướng đẩy `delta`. |
| `pickLoveButtonTarget` | `(round, playerPos, myFarmId) => { index, targetPos } \| null` | Chọn nút chưa có người khác đứng (`!Object.entries(round.standing || {}).some(([id, b]) => String(id) !== String(myFarmId) && b === idx)`) gần `playerPos` nhất; fallback nút gần nhất nếu mọi nút đã có người. `targetPos = { x: tile.x * 16 + 8, y: tile.y * 16 + 8 }`. |
| `isLoveKrakenRingOnTarget` | `(ring, toleranceDeg = 18) => boolean` | Tính `gap = Math.abs(ring.angle - ring.zoneAngle) % 360`; trả về `Math.min(gap, 360 - gap) <= toleranceDeg`. |
| `nextLoveIslandBoxAction` | `(game, now = Date.now(), lastActionAt = 0) => { type: "open" \| "acknowledge" \| "wait_save", name } \| null` | Duyệt `["Bronze Love Box", "Bronze Food Box"]`: ưu tiên `reward` → `"acknowledge"`; kế đến `spunAt` → `"wait_save"`; kế đến `Number(inventory[name] ?? 0) >= 1` → `"open"`. Trả về `null` nếu chưa hết throttle `2000 ms` (trừ `"wait_save"`). |

---

## 2. Hợp đồng Vòng đời Runtime

### `tickLoveIsland(startGame = null, sharedNodes = null) => boolean`
- **Khi `!loveIslandTask` (trên nông trại)**:
  1. Kiểm tra `Boolean(uiEl("auto-love-island")?.checked)` (nếu tắt → nếu `auto-reward-box` hoặc `auto-love-island` bật vẫn có thể kiểm tra mở box `Bronze Love Box` / `Bronze Food Box` ở chế độ nhẹ nếu cần, còn không vào đảo).
  2. Kiểm tra `now >= loveIslandNextCheck`, `startGame`, không ở trạng thái `visiting`, `state.matches("playing")`, không có task/dialog/CAPTCHA/saving/pending nào khác đang chạy.
  3. Kiểm tra `getActiveLoveIslandSchedule(startGame, now)` đang mở và `loveIslandPendingGames(startGame, now).length > 0`.
  4. Khởi tạo `loveIslandTask` ở `stage: "navigate"`, `visitStartedAt: now`, `pendingDelayMs: 500`, `triedServers: new Set()`, gọi `bridge.navigateTo("/world/love_island")` (fallback `location.hash = "#/world/love_island"`), ghi log tiếng Việt, trả về `true`.
- **Khi `loveIslandTask` đang chạy**:
  1. Nếu người dùng tắt `#auto-love-island` giữa chừng → nhả phím, chuyển `stage = "return_farm"`, `returnReason = "disabled"`.
  2. Nếu `errorDialogSnapshot().blocked` (CAPTCHA) → nhả phím, đặt `task.captchaPausedAt ??= now`, đánh dấu `task.captchaInterrupted = true`, trả về `true` (đóng băng bộ đếm 5 phút).
  3. Khi hết CAPTCHA (`task.captchaPausedAt !== null`) → cộng bù `task.visitStartedAt += (now - task.captchaPausedAt)`, đặt `task.captchaPausedAt = null`.
  4. Kiểm tra mở hộp ngay (`Bronze Love Box` / `Bronze Food Box`) qua `nextLoveIslandBoxAction(game, now, loveIslandBoxActionAt)` — gửi `rewardBox.opened` / `rewardBox.acknowledged` + `SAVE` ngay tại chỗ không đợi về farm.
  5. Kiểm tra điều kiện rời đảo:
     - `loveIslandPendingGames(game, now).length === 0` → `returnReason = "done"`, chuyển `return_farm` ngay.
     - `!getActiveLoveIslandSchedule(game, now)` → `returnReason = "closed"`, chuyển `return_farm` ngay.
     - `now - task.visitStartedAt >= LOVE_ISLAND_VISIT_LIMIT_MS` (300000 ms) → `returnReason = "timeout"`, đặt `loveIslandNextCheck = now + LOVE_ISLAND_RETRY_COOLDOWN_MS`, chuyển `return_farm`.
  6. Trong `stage === "play"`:
     - Đóng popup `petal_clue` (`LoveIslandNoticeboard`) nếu đang mở (bấm nút `Ok` / `Close` qua `simClick`).
     - Chọn `activeGame = pending[0]` (ưu tiên Crowd game trước, Centre puzzle sau).
     - Kiểm tra phòng vắng định kỳ (mỗi ≥ 5000 ms) → nếu cần và `pickBestLoveIslandServer(...)` trả về máy chủ tốt hơn → chuyển `stage = "switch_server"`.
     - Thực thi chiến lược tương ứng (`love_boulder` 1 hit/300 ms, `love_kraken` 100 ms ring timing, `love_push`, `love_buttons`).
  7. Trong `stage === "return_farm"`:
     - Nhả toàn bộ phím, chuyển `location.hash = "#/"`, chờ `!/\/world\/love_island/.test(location.hash)` và `gameBridge(nodes)` hoặc farm state sẵn sàng (timeout 15s), sau đó xóa `loveIslandTask = null` và trả về `false`.
- **Đề xuất `nextDelay` trong `src/core/loop.js`**:
  - Khi `loveIslandTask` đang chạy: `nextDelay = loveIslandTask.pendingDelayMs || 500` (`300` ms khi đang đập Boulder, `100` ms khi đang canh Kraken hoặc đang di chuyển, `500` ms khi chờ/điều hướng).

### `releaseLoveIslandKeys(scene)` & `stop()` Cleanup
- `releaseLoveIslandKeys(scene)` đặt `cursorKeys.{left,right,up,down}.isDown = false` (bọc `try/catch` an toàn).
- `hasActiveBlockingTask()` trong `src/core/runtime.js` PHẢI kiểm tra thêm `(typeof loveIslandTask !== "undefined" && loveIslandTask)`.
- `stop()` trong `src/core/runtime.js` PHẢI gọi `if (typeof releaseLoveIslandKeys === "function") releaseLoveIslandKeys()`, đặt `loveIslandTask = null`, `loveIslandNextCheck = 0`, `loveIslandBoxActionAt = 0`.

---

## 3. Hợp đồng Giao tiếp Game & Khối `UNVERIFIED`

### 3.1 Các sự kiện & tuyến đã xác minh từ upstream (`sunflower-land/sunflower-land` `main`)
| Kênh | Sự kiện / Tuyến | Nguồn xác minh |
|---|---|---|
| HashRouter | `#/world/love_island`, `#/` | `src/Navigation.tsx`, `src/features/farmEngine/bridge/GameBridge.ts` |
| XState (`gameService`) | `{ type: "rewardBox.opened", name }`, `{ type: "rewardBox.acknowledged", name }`, `{ type: "SAVE" }` | `src/features/rewardBoxes/RewardBox.tsx`, `openRewardBox.ts`, `acknowledgeRewardBox.ts` |
| XState (`gameService`) | `{ type: "floatingIslandPrize.claimed", amount: 0, game, roundId }` | `src/features/game/events/landExpansion/claimFloatingIslandPrize.ts` |
| XState (`mmoService`) | `{ type: "CHANGE_SERVER", serverId }`, `{ type: "PICK_SERVER", serverId }` + `localStorage.setItem("mmo_server", serverId)` | `src/features/world/mmoMachine.ts`, `src/features/world/ui/PickServer.tsx` |
| Colyseus (`mmoServer`) | `"loveBoulder.hit"`, `"loveKraken.reel"`, `"lovePush.push"`, `"loveButtons.stand"` | `src/features/world/scenes/LoveIslandScene.ts` |

### 3.2 Khối `UNVERIFIED` (cần xác minh trên bản live production build)
Toàn bộ truy cập vào instance `LoveIslandScene` ở runtime được tập trung trong `resolveLoveIslandSceneApi(scene)` và đánh dấu `UNVERIFIED` cho tới khi kiểm thử trong game thật:
- Vị trí ref Phaser `Game` trong chuỗi `memoizedState` của `PhaserComponent` trên bản production minified.
- Tên thuộc tính TS `private` sau minify/bundle trên `LoveIslandScene`: `hitBoulder`, `claimBoulderReward`, `castOrReelKraken`, `getKrakenRing`, `boulderHits`, `krakenCasting`, `krakenWalk`, `boulder`, `currentPlayer`, `cursorKeys`, `mmoServer`, `playerEntities`.
- **Fallback an toàn**: Nếu method nội bộ không tồn tại trên `scene`, resolver tự chuyển sang đọc `mmoServer.state.{loveBoulder, loveKraken, lovePush, loveButtons, players}` và gọi trực tiếp `mmoServer.send(...)` (chỉ khi nhân vật đã di chuyển vào đúng tầm `BOULDER_REACH` / vị trí hợp lệ).
- **Console snippet kiểm chứng nhanh (khi đang đứng trên `#/world/love_island`)**:
  ```js
  // Chạy trong DevTools Console khi đang ở #/world/love_island để kiểm tra scene API:
  (() => {
    const r = document.querySelector("#root");
    const k = Object.keys(r || {}).find(x => x.startsWith("__reactContainer$") || x.startsWith("__reactFiber$"));
    const stack = [r?.[k]]; const seen = new Set(); let mmo, scene;
    while (stack.length) {
      const f = stack.pop(); if (!f || seen.has(f)) continue; seen.add(f);
      if (f.memoizedProps?.mmoService?.getSnapshot) mmo = f.memoizedProps.mmoService;
      for (let h = f.memoizedState; h && typeof h === "object"; h = h.next) {
        const g = h.memoizedState?.current;
        if (g?.scene?.getScene) scene = g.scene.getScene("love_island") || scene;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return {
      hasMmo: !!mmo, serverId: mmo?.getSnapshot?.()?.context?.serverId,
      servers: mmo?.getSnapshot?.()?.context?.availableServers?.length,
      hasScene: !!scene, hasPlayer: !!scene?.currentPlayer, hasKeys: !!scene?.cursorKeys,
      methods: ["hitBoulder","claimBoulderReward","castOrReelKraken","getKrakenRing"].filter(m => typeof scene?.[m] === "function"),
    };
  })();
  ```

---

## 4. Hợp đồng UI & Ma trận Ranh giới Slice Test

### 4.1 UI (`src/ui/panel-markup.js`, `src/ui/panel-controls.js`, `src/core/loop.js`)
- Markup trong tab **Cài đặt** ngay sau `auto-reward-box`:
  `<label><input id="auto-love-island" type="checkbox"> Tự động Love Island (Boulder/Kraken + Push/Buttons &amp; mở box)</label>` (mặc định **không** có `checked`).
- Mô tả toggle trong `src/ui/panel-controls.js`:
  `"auto-love-island": ["🏝️", "Tự động Love Island", "Tự canh lịch mở đảo, chơi Boulder/Kraken + Push/Buttons, đổi server đông & mở box ngay"]`.
- `syncPanelTabDots()`: bổ sung `uiEl("auto-love-island")?.checked` vào tab `settings`.
- Guard nút `#start` (`src/core/loop.js`): bổ sung `!uiEl("auto-love-island")?.checked`.

### 4.2 Ma trận Ranh giới Slice Test (Load-Bearing)
| File test | Anchor đầu | Anchor cuối | Tác động bởi `src/modules/love-island.js` (đặt giữa `crafting-box.js` và `daily-reward.js`) |
|---|---|---|---|
| `tests/delivery.test.cjs` | `  let deliveryTask = null,` | `  let craftingTask = null,` | **Không ảnh hưởng** |
| `tests/crafting-box.test.cjs` | `  let craftingTask =` | `  function tick()` | **An toàn** (không side-effect top-level, không trùng tên biến) |
| `tests/love-island.test.cjs` *(mới)* | `  const LOVE_ISLAND_VISIT_LIMIT_MS =` | `  const DAILY_REWARD_LEVEL_3_XP =` | **Đọc sạch mô-đun `love-island.js`** |
| `tests/daily-reward.test.cjs` | `  const DAILY_REWARD_LEVEL_3_XP =` | `  const GIFT_ROLLOVER_MIN_MS =` | **Không ảnh hưởng** |
| `tests/player-gifts.test.cjs` | `  const GIFT_ROLLOVER_MIN_MS =` | `  const AIRDROP_TIMEOUT_MS =` | **Không ảnh hưởng** |
| `tests/reward-box.test.cjs` | `  const AIRDROP_TIMEOUT_MS =` | `  function tick() {` | **Không ảnh hưởng** |
| `tests/ui-settings.test.cjs` | `  function syncPanelTabDots()`, `#start`, `hasActiveBlockingTask`, `stop(` | Tương ứng | **Bổ sung test cho `#auto-love-island`, `loveIslandTask`, backup cũ** |
