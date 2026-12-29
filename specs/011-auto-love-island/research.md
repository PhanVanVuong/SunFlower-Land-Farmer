# Research: Tự Động Chơi Love Island & Mở Hộp Thưởng Ngay Khi Gặp (`011-auto-love-island`)

**Date**: 2026-12-30  
**Sources verified**:
- Upstream `sunflower-land/sunflower-land` (`main`): `src/features/game/types/floatingIsland.ts`, `src/features/game/events/landExpansion/claimFloatingIslandPrize.ts`, `src/features/world/lib/loveIsland.ts`, `src/features/world/lib/loveIslandFixtures.ts`, `src/features/world/lib/loveKraken.ts`, `src/features/world/scenes/LoveIslandScene.ts`, `src/features/world/scenes/BaseScene.ts`, `src/features/world/mmoMachine.ts`, `src/features/world/lib/availableRooms.ts`, `src/features/world/World.tsx`, `src/features/world/Phaser.tsx`, `src/features/world/ui/PickServer.tsx`, `src/features/world/ui/loveRewardShop/LoveIslandNoticeboard.tsx`, `src/features/rewardBoxes/RewardBox.tsx`, `src/features/game/events/landExpansion/openRewardBox.ts`, `src/features/game/events/landExpansion/acknowledgeRewardBox.ts`, `src/Navigation.tsx`, `src/features/farmEngine/bridge/GameBridge.ts`.
- Codebase cục bộ `e:\sunflower-land-famer`: `scripts/build.js`, `src/core/runtime.js`, `src/core/loop.js`, `src/core/dialogs.js`, `src/core/game-bridge.js`, `src/ui/panel-markup.js`, `src/ui/panel-controls.js`, `src/modules/reward-box.js`, `tests/*.test.cjs`.

---

## R1 — Lịch mở đảo & Xoay vòng trò chơi ngày UTC

- **Decision**:
  - Kiểm tra đảo mở bằng `getActiveLoveIslandSchedule(game, now)` duyệt `game?.floatingIsland?.schedule` tìm cửa sổ `now >= startAt && now <= endAt`.
  - Lọc lịch sử nhận thưởng ngày UTC qua `game?.floatingIsland?.prizeClaims` với khóa ngày `new Date(ts).toISOString().slice(0, 10)`.
  - Xác định 2 trò chơi hoạt động hôm nay (UTC) theo đúng bảng upstream trong `loveIsland.ts`:
    - **Crowd game ngày** (`loveIslandDailyCrowdGame(now)` theo `new Date(now).getUTCDay()`): `{ 0: "love_kraken", 1: "love_boulder", 2: "love_kraken", 3: "love_boulder", 4: "love_boulder", 5: "love_kraken", 6: "love_boulder" }`.
    - **Centre puzzle** (`loveIslandDailyCentrePuzzle(now)` theo `Math.floor(now / 86400000) % 2`): `["love_push", "love_buttons"]`.
  - Thứ tự ưu tiên trong lượt (`loveIslandPendingGames(game, now)`): Crowd game trước (`love_boulder` / `love_kraken`), Centre puzzle sau (`love_push` / `love_buttons`); chỉ trả về các trò chưa có trong `prizeClaims` của ngày UTC hiện tại.
- **Rationale**: Khớp 100% logic `getActiveFloatingIsland`, `getFloatingIslandClaimsToday`, `getLoveIslandDailyGame`, `getLoveIslandCentrePuzzle` của upstream; tự động chuyển ngày mới qua mốc 00:00 UTC mà không cần lưu lịch cục bộ.
- **Alternatives considered**:
  - Tự lưu cờ "đã xong hôm nay" trong `localStorage`: bị loại vì lệch đồng bộ khi người chơi tự chơi tay hoặc dùng nhiều trình duyệt; đọc thẳng `game.floatingIsland.prizeClaims` là nguồn chân lý duy nhất.

---

## R2 — Điều hướng sang `/world/love_island` và quay về `/` (HashRouter)

- **Decision**:
  - Ứng dụng dùng `HashRouter` (`src/Navigation.tsx`): nông trại nằm ở `#/`, Love Island ở `#/world/love_island`.
  - Khi rời nông trại: ưu tiên gọi `gameBridge(nodes)?.navigateTo?.("/world/love_island")`, fallback đặt `location.hash = "#/world/love_island"`.
  - Khi quay về nông trại từ `/world/love_island`: đặt `location.hash = "#/"` (vì trên `/world/love_island`, `farmEngine` đã giải phóng qua `releaseFarmEngineNow()` nên `gameBridge` không còn mount; `HashRouter` bắt sự kiện `hashchange` và mount lại `LandExpansion` không reload trang).
  - Trong `src/core/loop.js`: gọi `if (loveIslandTask && tickLoveIsland(null, getTickNodes()))` **TRƯỚC** `waitForDialog()` / `danger()` để kiểm tra `location.href !== initialURL` trong `danger()` không dừng bot khi đang ở `/world/love_island`.
- **Rationale**: Tái sử dụng đúng mẫu `henTask` / `socialTask` hiện có trong `loop.js`; giữ nguyên phiên XState mà không phải tải lại toàn trang.
- **Alternatives considered**:
  - Bấm DOM nút `HotAirBalloon` / `FloatingIslandCountdown` trên HUD: dễ gãy khi người dùng đã ẩn countdown (`hide = true`) hoặc khi đang ở chế độ panel che HUD; `navigateTo` + `HashRouter` ổn định hơn và có thể dùng nút HUD làm fallback tùy chọn nếu cần.

---

## R3 — Truy cập `mmoService` & `LoveIslandScene` qua React Fiber (Resolver tập trung + `UNVERIFIED`)

- **Decision**:
  - Trên `/world/love_island`, `World.tsx` render `<PhaserComponent mmoService={mmoService} route="love_island" />`, và `Phaser.tsx` giữ thực thể Phaser `Game` trong `const game = useRef<Game>(undefined)`.
  - Viết 2 helper quét React Fiber tái sử dụng `getTickNodes()`:
    - `findWorldMmoService(nodes)`: tìm fiber có `f?.memoizedProps?.mmoService?.getSnapshot`.
    - `findLoveIslandScene(nodes)`: duyệt chuỗi hook `memoizedState` của fiber `PhaserComponent` tìm ref `{ current }` có `current?.scene?.getScene?.("love_island")` (kiểm tra `scene.sys?.isActive?.()`).
  - Gom toàn bộ truy cập thuộc tính nội bộ trên `LoveIslandScene` vào **1 bộ resolver tập trung** `resolveLoveIslandSceneApi(scene)` và đánh dấu rõ ràng `UNVERIFIED` cho tới khi xác minh trên bản production live (`currentPlayer`, `cursorKeys`, `mmoServer`, `boulder`, `hitBoulder`, `claimBoulderReward`, `castOrReelKraken`, `getKrakenRing`, `boulderHits`, `krakenCasting`, `krakenWalk`, `playerEntities`).
  - Luôn cung cấp nhánh fallback đọc thẳng `mmoServer?.state` (`loveBoulder`, `loveKraken`, `lovePush`, `loveButtons`, `players`) và gửi `mmoServer?.send(...)` khi method nội bộ không tồn tại.
- **Rationale**: TypeScript `private` trong `LoveIslandScene.ts` biên dịch thành thuộc tính JS thông thường (không dùng `#private`), nhưng tên/cấu trúc có thể thay đổi giữa các bản build; gom vào 1 resolver duy nhất đáp ứng Nguyên tắc VI (Hiến pháp) & Ground Truth.
- **Alternatives considered**:
  - Gửi thẳng `floatingIslandPrize.claimed` từ farm mà không vào đảo: bị loại vì người dùng yêu cầu **chơi thật trên `LoveIslandScene`** để hợp lệ với máy chủ và trải nghiệm thực tế.

---

## R4 — Điều khiển di chuyển & Tương tác thật cho 4 trò chơi

- **Decision**:
  - **Di chuyển**: Điều khiển qua `scene.cursorKeys.{left,right,up,down}.isDown` theo hướng từ `currentPlayer.body.center` tới điểm đích (`computeLoveIslandWalkKeys(fromPos, targetPos, arrivalPx)`). `BaseScene.updatePlayer()` tự tính `movementAngle`, đặt vận tốc, cập nhật hoạt ảnh, gọi `sendPositionToServer()`, và kích hoạt tự nhiên cả `walkIntoBoulder()` lẫn `standOnButtons()`.
  - **Nhả phím bắt buộc**: `releaseLoveIslandKeys(scene)` đặt toàn bộ `left/right/up/down.isDown = false` mỗi khi tới đích, trước `krakenWalk`, khi gặp CAPTCHA, khi đổi server, khi thoát đảo và trong `stop()`.
  - **Đóng hộp thoại mở đầu (`petal_clue` — `LoveIslandNoticeboard`)**: Khi vừa vào đảo và thấy hộp thoại hướng dẫn có nút `Ok` (hoặc `Close`), bấm bằng `simClick` trước khi bắt đầu chơi.
  - **`love_boulder`**: Đi tới điểm đứng `{ x: 620, y: 392 }` (cách `LOVE_BOULDER_SPOT = { x: 620, y: 362 }` đúng 30 px < `BOULDER_REACH = 50` px và ngoài collider buffer 20.5 px); khi đã trong tầm và `!round.broken`, đập liên tục ở nhịp **1 hit / 300 ms** (`LOVE_BOULDER_HIT_INTERVAL_MS = 300` > `LOVE_BOULDER_HIT_COOLDOWN_MS = 200`); khi `round.broken` và còn trong cửa sổ 5 giây (`now < round.respawnAt`), gọi `claimBoulderReward()` ngay.
  - **`love_kraken`**: Nhả toàn bộ phím, gọi `castOrReelKraken()` để kích hoạt `walkToKrakenSpot()` (BFS có sẵn của game đưa nhân vật ra cầu tàu); giữ nhả phím suốt lúc `krakenWalk` đang chạy (vì `if (this.krakenWalk && this.movementAngle !== undefined) this.stopKrakenWalk()`); khi `krakenCasting && currentPlayer.isFishing`, kiểm tra góc vòng quay qua `getKrakenRing` + `isLoveKrakenRingOnTarget` (độ lệch ≤ `18°`) để gọi `castOrReelKraken()` đúng nhịp (tần suất tick 100 ms); sau khi ghi nhận ≥ 1 lượt trúng, tiếp tục hỗ trợ hoặc chờ `round.caught` (game tự auto-claim sau `2000 ms`).
  - **`love_push`**: Hàm thuần `pickLovePushTarget(round, playerPos)` chọn tảng đá chưa vào đích (`!sunk[i]`) có số người đẩy 1 hướng lớn nhất (`pushes[i][dir] > 0`); nếu chưa có ai đẩy thì chọn tảng gần nhất và chọn hướng về ô đích trống gần nhất trong `LOVE_PUSH_TARGETS` (`(37,34),(38,34),(37,35),(38,35)`). Nhân vật di chuyển tới tâm ô đối diện hướng đẩy (`boulderCentre - delta * 16`), sau đó giữ phím đúng hướng `delta` áp sát tảng đá để `walkIntoBoulder()` kích hoạt tự nhiên.
  - **`love_buttons`**: Hàm thuần `pickLoveButtonTarget(round, playerPos, myFarmId)` chọn nút gần nhất trong 25 nút không có người chơi khác đứng trong `round.standing` (fallback nút gần nhất). Di chuyển tới tâm ô `(x * 16 + 8, y * 16 + 8)` (ngưỡng ≤ 8 px), nhả phím đứng yên để `standOnButtons()` gửi `loveButtons.stand` tới khi `round.solved`.
- **Rationale**: Tương tác 100% đúng quy tắc vật lý và đồng bộ MMO của game; nhịp đập 300 ms cho `love_boulder` đúng yêu cầu người dùng và an toàn trên ngưỡng 200 ms.
- **Alternatives considered**:
  - Dịch chuyển thẳng `currentPlayer.setPosition(x, y)`: có thể bị phòng MMO xem là nhảy vị trí bất thường và không tạo `movementAngle` cho `walkIntoBoulder()`; dùng `cursorKeys` cho chuyển động mượt tự nhiên và tương thích hoàn toàn `BaseScene`.

---

## R5 — Tự động đổi máy chủ MMO đông nhất hoặc đông thứ hai

- **Decision**:
  - Đọc `servers = mmoService.getSnapshot().context.availableServers` (`MAX_PLAYERS = 125`) và đếm người thực tế trong phòng (`playerCount`).
  - Điều kiện phòng vắng (`shouldSwitchLoveIslandServer(gameName, playerCount, stalledMs)`):
    - `love_push`: `playerCount < 5` (`LOVE_PUSH_PUSHERS_NEEDED`)
    - `love_buttons`: `playerCount < 15`
    - `love_boulder` / `love_kraken`: `playerCount < 2`, hoặc `playerCount < 3 && stalledMs >= 15000`
  - Thuật toán chọn (`pickBestLoveIslandServer(servers, currentServerId, currentPop, triedServers, maxPlayers = 125)`):
    - Lọc `s.population < maxPlayers && s.id !== currentServerId && !triedServers.has(s.id) && s.population > currentPop`.
    - Sắp xếp giảm dần theo `population` (giữ nguyên thứ tự gốc khi bằng nhau) và chọn phần tử đầu tiên. Nếu máy chủ đông nhất toàn cục bị đầy (`>= 125`), trùng máy chủ hiện tại hoặc đã thử, kết quả tự động là máy chủ đông thứ hai chưa đầy.
  - Thao tác đổi: lưu `localStorage.setItem("mmo_server", target.id)`, gửi `mmoService.send({ type: snap.matches("connected") ? "PICK_SERVER" : "CHANGE_SERVER", serverId: target.id })`, đưa cả `currentServerId` và `target.id` vào `triedServers` để chống lặp vòng, chờ `joined` tối đa 15 giây.
- **Rationale**: Khớp 100% `mmoMachine.ts` (khi `CHANGE_SERVER` quay về trạng thái `connecting`, `pickServer()` đọc `getDefaultServer()` từ `localStorage["mmo_server"]`, nên ghi `mmo_server` trước khi gửi `CHANGE_SERVER` bảo đảm kết nối đúng máy chủ đã chọn).
- **Alternatives considered**:
  - Mở UI `PickServer` rồi click DOM từng dòng: phức tạp và dễ hỏng layout; gửi thẳng sự kiện `CHANGE_SERVER` / `PICK_SERVER` tới `mmoService` sạch và tức thì hơn.

---

## R6 — Mở ngay `Bronze Love Box` / `Bronze Food Box` không cần đợi về farm

- **Decision**:
  - Hàm thuần `nextLoveIslandBoxAction(game, now, lastActionAt)` kiểm tra `LOVE_ISLAND_BOX_NAMES = ["Bronze Love Box", "Bronze Food Box"]` với throttle 2000 ms:
    1. Nếu `game.rewardBoxes?.[name]?.reward` có dữ liệu → trả về `{ type: "acknowledge", name }` → gửi `rewardBox.acknowledged` + `SAVE`.
    2. Nếu `game.rewardBoxes?.[name]?.spunAt` tồn tại (đang chờ server trả thưởng) → trả về `{ type: "wait_save", name }` (nếu chờ > 8000 ms và `state.matches("playing")` thì gửi lại `SAVE`).
    3. Nếu `Number(game.inventory?.[name] ?? 0) >= 1` → trả về `{ type: "open", name }` → gửi `rewardBox.opened` + `SAVE`.
  - Chạy luồng này ngay trong `tickLoveIsland` (khi đang ở `/world/love_island`) VÀ khi đang rảnh trên farm nếu `auto-love-island` hoặc `auto-reward-box` đang bật.
  - Giữ nguyên `tryOpenRewardBox` / `tryCloseDialog` trong `src/core/dialogs.js` để nếu popup `<RewardBox>` bật trên màn hình vẫn tự bấm `Tap to open` → `Tap to collect` không xung đột.
- **Rationale**: Khớp chính xác `openBox()` / `collectBox()` trong `RewardBox.tsx`; hoạt động ngay trên `/world/love_island` nơi `<RewardBox />` không được mount trực tiếp.
- **Alternatives considered**:
  - Chờ quay về farm mới mở qua popup DOM: trái với yêu cầu người dùng ("Mở luôn khi gặp, không cần về farm mới mở").

---

## R7 — Vị trí mô-đun trong `MANIFEST` & Bảo toàn ranh giới slice test

- **Decision**:
  - Tạo file mới `src/modules/love-island.js` và đăng ký vào mảng `MANIFEST` trong `scripts/build.js` ngay **giữa `src/modules/crafting-box.js` và `src/modules/daily-reward.js`**.
  - Không đặt bất kỳ câu lệnh side-effect nào ở top-level của `src/modules/love-island.js` (chỉ khai báo `const` / `let` / `function` với tiền tố riêng `LOVE_ISLAND_*` / `loveIsland*`).
  - Tạo bộ test riêng `tests/love-island.test.cjs` cắt đúng đoạn `  const LOVE_ISLAND_VISIT_LIMIT_MS =` .. `  const DAILY_REWARD_LEVEL_3_XP =`.
- **Rationale**: Bảo toàn 100% ranh giới slice hiện có của `delivery.test.cjs`, `crafting-box.test.cjs`, `daily-reward.test.cjs`, `player-gifts.test.cjs`, `reward-box.test.cjs` mà không cần sửa bất kỳ file test cũ nào.
- **Alternatives considered**:
  - Đặt cuối `MANIFEST` sau `reward-box.js`: sẽ lọt vào slice `AIRDROP_TIMEOUT_MS`..`function tick()` của `tests/reward-box.test.cjs`. Đặt giữa `crafting-box.js` và `daily-reward.js` an toàn tuyệt đối.

---

## R8 — Giới hạn 5 phút/lượt, nghỉ 5 phút, CAPTCHA freeze, Auto-Reload guard & UI

- **Decision**:
  - `LOVE_ISLAND_VISIT_LIMIT_MS = 300000` (5 phút), `LOVE_ISLAND_RETRY_COOLDOWN_MS = 300000` (5 phút).
  - Đóng băng CAPTCHA: khi `errorDialogSnapshot().blocked` là `true`, nhả toàn bộ phím, ghi `captchaPausedAt ??= now`, khi hết block cộng `(now - captchaPausedAt)` vào `visitStartedAt` (và cập nhật `at = now`, `captchaInterrupted = true`) để không trừ oan quỹ 5 phút.
  - Cập nhật `src/core/runtime.js`: thêm `(typeof loveIslandTask !== "undefined" && loveIslandTask)` vào `hasActiveBlockingTask()`, và trong `stop()` gọi `releaseLoveIslandKeys()` + reset `loveIslandTask = null`, `loveIslandNextCheck = 0`, `loveIslandBoxActionAt = 0`.
  - Cập nhật `src/core/loop.js`: thêm `loveIslandTask` vào `pauseTaskTimers()`, `busyModal` (Session Guard), early-return trước `waitForDialog()` (với `nextDelay` linh hoạt: 300 ms lúc đập Boulder, 100 ms lúc canh Kraken/di chuyển, 500 ms lúc chờ), gọi `tickLoveIsland(game, tickNodes)` ở pha rảnh trên farm, và bổ sung `!uiEl("auto-love-island")?.checked` vào guard nút `#start`.
  - Cập nhật `src/ui/panel-markup.js` & `src/ui/panel-controls.js`: thêm `<input id="auto-love-island" type="checkbox">` (mặc định tắt) ngay sau `auto-reward-box`, thêm mô tả toggle và thêm `uiEl("auto-love-island")?.checked` vào `syncPanelTabDots()` (tab `settings`).
- **Rationale**: Đồng bộ hoàn toàn với kiến trúc của `daily-reward.js`, `reward-box.js`, `runtime.js`, `loop.js` và đáp ứng đầy đủ 6/6 nguyên tắc Hiến pháp.
- **Alternatives considered**:
  - Bật mặc định checkbox `auto-love-island`: không an toàn cho người dùng cũ vì bot sẽ tự rời khỏi farm khi đảo mở; đặt mặc định tắt theo spec.
