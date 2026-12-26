# Contract: Hen House Care, Schedule & Cooldown Helpers

**Feature**: `007-fix-hen-care-schedule` | **Date**: 2026-12-26

## 1. `src/modules/hen-house.js` — Slice `henAwakeAt .. henFeedShortfall`

> Bảo toàn ranh giới slice `source.indexOf("  function henAwakeAt(")` → `source.indexOf("  function henFeedShortfall(")` cho `tests/wait-timers.test.cjs` và `tests/hen-cure.test.cjs`. Không di chuyển `henFeedableIds` ra khỏi slice `henFeedShortfall .. tickHen` (để bảo toàn `tests/hen-feed-mix.test.cjs`).

- **`henAwakeAt(animal, game)`**:
  - Input: `animal` (`AnimalSleepCycle`), `game` (GameState).
  - Output: Unix ms thức dậy (`number`), hoặc `0` nếu chưa ngủ / không có mốc ngủ.
  - Rule: Khi `animal.baseDurationMs === undefined`: nếu `Number.isFinite(asleepAt) && asleepAt > 0 && Number.isFinite(awakeAt) && awakeAt > asleepAt` thì dùng `remaining = awakeAt - asleepAt` đi qua cửa sổ Shrine theo loài + `Golden Shrine`; ngược lại trả `Number(animal.awakeAt || 0)`.
- **`henCareAt(animal, awakeAt)`**:
  - Input: `animal`, `awakeAt` (kết quả của `henAwakeAt`).
  - Output: Unix ms mốc chăm tiếp theo (`number`) hoặc `Infinity`.
  - Rule: Bỏ điều kiện chặn `animal.state === "ready"`. Chỉ trả `Infinity` khi `asleepAt`/`awakeAt` không hợp lệ, `awakeAt <= asleepAt`, `count >= 2`, hoặc `at >= awakeAt`.
- **`henHasGoldEgg(game)`**:
  - Output: `boolean` — `true` nếu `"Gold Egg"` có `coordinates !== undefined` trên 1 trong 4 bề mặt collectibles.
- **`henCureCost(game)`**:
  - Output: `0` (có `"Oracle Syringe"` đang mặc), `0.5` (có `"Medic Apron"` đang mặc), hoặc `1`. Kiểm tra cả `game.bumpkin?.equipped` và `game.farmHands?.bumpkins`.
- **`henFavFood(xp)`**:
  - Output: `"Kernel Blend" | "Hay" | "NutriBarley" | "Mixed Grain"` dựa theo `henLevelFromXp(xp)` (`<3`, `<6`, `<10`, `>=10`).
- **`henFormatCountdown(ms)`**:
  - Input: `ms` (khoảng thời gian còn lại tính bằng ms).
  - Output: Chuỗi tiếng Việt gọn (`"1p"`, `"12p"`, `"2g"`, `"1g 37p"`), luôn `>= 1p`.
- **`henSchedule(game, now = Date.now())`**:
  - Output: `{ ready: boolean, next: number, nextKind: "Chăm" | "Thức" | "" }`.
  - Cập nhật `#hen-timing-status`:
    - `ready === true` → `"Đã đến mốc chăm/cho ăn/thu sản phẩm; chờ tới lượt Hen House."`
    - `Number.isFinite(next)` → ``Mốc tiếp theo: ${nextKind} lúc ${new Date(next).toLocaleTimeString("vi-VN")} (còn ${henFormatCountdown(next - now)}).``
    - Ngược lại → `"Chưa có việc phù hợp; kiểm tra tùy chọn và Animal Tools trong kho."`
  - Tương thích ngược mock tối giản: nếu `uiEl(foodCtrlId)` trả `undefined`/`null`, coi checkbox thức ăn đó đang bật (`true`); chỉ chặn khi tồn tại và `checked === false`.

## 2. `src/modules/hen-house.js` — `tickHen(startGame, sharedNodes)`

- **Cổng vào (`!henTask`)**:
  - Kiểm tra `if (now < (tickHen._cooldownUntil || 0)) return false;`.
  - Gọi `henSchedule(startGame, now)`: nếu `!schedule.ready` thì `nextHenCheck = schedule.next; return false;`.
  - Bỏ điều kiện cũ `if (now < nextHenCheck && nextHenCheck - now <= 60000) return false;` để không trễ khi có biến động sớm.
- **Nhánh DOM & Phaser bên trong `tickHen`**:
  - Dùng chung `henHasGoldEgg(game)`, `henCureCost(game)`, `henFavFood(xp)`.
  - Nhánh DOM: `const directCare = mode === "needslove" && uiEl("hen-care").checked && !hasGoldEgg;`.
  - Nhánh Phaser: giữ `!hasGoldEgg` cho `hen-care`, bỏ qua kiểm tra `hen-food-*` khi `hasGoldEgg`.
- **Thoát chuồng (`task.stage === "exit"`, `!inside`)**:
  - `tickHen._cooldownUntil = task.skipped?.size > 0 ? Date.now() + 60000 : 0;`
  - `nextHenCheck = 0;`
- **Auto-recover timeout nhánh `bounty`**:
  - `tickHen._cooldownUntil = Date.now() + 60000;`

## 3. `src/core/runtime.js` — `stop()`

- Reset sạch trạng thái lịch & cooldown khi dừng bot:
  - `if (typeof tickHen === "function") tickHen._cooldownUntil = 0;`
  - `if (typeof nextHenCheck !== "undefined") nextHenCheck = 0;`
