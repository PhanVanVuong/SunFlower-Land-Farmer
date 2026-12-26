# Research: Tính Toán Lại Thời Gian Chăm Gà & Đồng Bộ Lịch Vào Hen House

**Feature**: `007-fix-hen-care-schedule` | **Date**: 2026-12-26

## 1. Fallback `henAwakeAt` cho bản ghi thú cũ chưa có `baseDurationMs`

- **Decision**: Đồng bộ `henAwakeAt(animal, game)` với `getAnimalReadyAt` (`sunflower-land/sunflower-land` `main`: `src/features/game/lib/animals.ts:1123`). Khi `animal.baseDurationMs === undefined`:
  - Nếu `Number.isFinite(asleepAt) && asleepAt > 0 && Number.isFinite(awakeAt) && awakeAt > asleepAt`: dùng `remaining = awakeAt - asleepAt` và chạy qua đúng cửa sổ Shrine theo loài (`Chicken → Bantam Shrine`, `Cow/Sheep → Collie Shrine`, `Pig → null`) + `Golden Shrine`.
  - Ngược lại (gà mới mua chưa ngủ `awakeAt === 0` hoặc thiếu `asleepAt`): trả về `Number(animal.awakeAt || 0)`.
- **Rationale**: Trong `animals.ts:1128`, game tính `baseDurationMs ?? Math.max(awakeAt - asleepAt, 0)` rồi đưa qua `computeReadyAt(..., getAnimalBoostWindows(game, animal.type))`. Cách này vừa khớp 100% game khi đặt `Bantam Shrine` / `Golden Shrine` lên gà cũ, vừa giữ nguyên kết quả `91000` cho test mock không có Shrine (`tests/wait-timers.test.cjs`).
- **Alternatives considered**: Giữ `if (animal.baseDurationMs === undefined) return Number(animal.awakeAt || 0)` — bị loại vì gà cũ không nhận hiệu lực Shrine, làm lệch cả mốc thức lẫn mốc chăm `1/3`.

## 2. Sửa `henCareAt` khi gà đang ngủ mang trạng thái `state === "ready"`

- **Decision**: Bỏ điều kiện chặn `|| animal.state === "ready"` khỏi `henCareAt(animal, awakeAt)` để khớp 100% `getNextLoveAvailableAt` (`loveAnimal.ts:44`) và `claimProduce.ts:154`.
  - Công thức: `third = (awakeAt - asleepAt) / 3`, `count = lovedAt <= asleepAt ? 0 : Number(animal.lovesThisSleep ?? 1)`. Nếu `count >= 2` trả `Infinity`; ngược lại `at = Math.max(asleepAt + third, lovedAt + third)`, trả `at < awakeAt ? at : Infinity`.
- **Rationale**: Trong Sunflower Land v3+ (banked claims), gà đang ngủ sau lần vuốt 1 vừa vượt cấp hoặc có lượt claim dồn từ trước sẽ có `animal.state === "ready"` **ngay trong lúc `now < awakeAt`**, và `loveAnimal.ts` vẫn cho vuốt tiếp đến đủ `MAX_LOVES_PER_SLEEP = 2`.
- **Alternatives considered**: Chỉ cho phép `ready` khi có `claimedExperience` — bị loại vì `loveAnimal.ts` không hề kiểm tra `animal.state === "ready"` trong bất kỳ gate nào.

## 3. Thống nhất hành vi `Gold Egg` giữa `henSchedule` và `tickHen`

- **Decision**: Thêm helper `henHasGoldEgg(game)` nằm trong slice `henAwakeAt .. henFeedShortfall`. Khi `henHasGoldEgg(game)` là `true`:
  - Bỏ qua chăm/vuốt (`hen-care`) đồng bộ ở cả `henSchedule`, nhánh DOM của `tickHen`, và nhánh Phaser của `tickHen`.
  - Ở bước kiểm tra cho ăn trong `henSchedule`, không phụ thuộc vào checkbox loại thức ăn (`hen-food-*`) vì `Gold Egg` cho ăn miễn phí 1 bấm.
- **Rationale**: Khớp 100% với `SleepingAnimalModal.tsx:160,285` (`!isCoveredByGoldenAsset`) và `feedAllAnimals.ts:31`, đồng thời chấm dứt hoàn toàn vòng lặp `henSchedule` báo cần chăm → vào chuồng → `tickHen` chặn bởi `!hasGoldEgg` → thoát ra mỗi 60s.
- **Alternatives considered**: Gỡ `!hasGoldEgg` ở `tickHen` để vẫn vuốt gà — bị loại theo lựa chọn của người dùng vì `Gold Egg` đã free-feed đầy cấp trong 1 lần bấm và UI game ẩn mục vuốt.

## 4. Đồng bộ đầy đủ điều kiện `henSchedule` ↔ `tickHen` và bảo toàn slice test

- **Decision**:
  - Giữ nguyên vị trí `henFeedableIds` trong slice `henFeedShortfall .. tickHen` để không phá `tests/hen-feed-mix.test.cjs`. Trong `henSchedule`, tính tập gà được phép ăn qua `typeof henFeedableIds === "function" ? henFeedableIds(game) : ...` (fallback 5 dòng dùng `henCapacity(game)` đã có sẵn trong slice `henAwakeAt .. henFeedShortfall`).
  - Thêm các helper gọn ngay trong slice `henAwakeAt .. henFeedShortfall`: `henHasGoldEgg(game)`, `henCureCost(game)` (`Oracle Syringe` → `0`, `Medic Apron` → `0.5`, mặc định `1`), `henFavFood(xp)`, `henFormatCountdown(ms)` để cả `henSchedule` và `tickHen` dùng chung một nguồn sự thật duy nhất.
  - Khi `henSchedule` kiểm tra checkbox thức ăn (`hen-food-kernel`, `hen-food-hay`, `hen-food-barley`, `hen-food-mixed`), nếu phần tử không tồn tại trong mock test tối giản (`el == null`) thì mặc định coi là bật (`el ? Boolean(el.checked) : true`), chỉ chặn khi phần tử tồn tại và `checked === false`.
  - Bỏ qua gà `state === "ready"` có `animal.reward?.items?.length` trong `henSchedule` giống `tickHen`.
  - Đưa mốc `awakeAt + 1000` của gà ốm đang ngủ khớp kèo Bounty đang bật (`level >= d.level && level - d.level <= maxDiff`) vào `next` (`nextKind = "Thức"`).
- **Rationale**: Loại bỏ toàn bộ 5 điểm lệch điều kiện giữa `henSchedule` và `tickHen`, đồng thời bảo toàn 100% các ranh giới `source.indexOf(...)` trong `tests/wait-timers.test.cjs`, `tests/hen-cure.test.cjs`, `tests/hen-feed-mix.test.cjs`.
- **Alternatives considered**: Di chuyển `henFeedableIds` lên trên `henFeedShortfall` — bị loại vì `tests/hen-feed-mix.test.cjs` slice từ `henFeedShortfall` để lấy `henFeedableIds`.

## 5. Tách cooldown thoát chuồng khỏi mốc lịch bằng `tickHen._cooldownUntil`

- **Decision**:
  - Lưu cooldown bảo vệ thoát chuồng trên thuộc tính hàm `tickHen._cooldownUntil` (giống mô hình `tickSave._cooldownUntil` trong `src/core/actions.js`), không thêm biến global mới để tránh `ReferenceError` trong `tests/hen-cure.test.cjs` (vốn chỉ khai báo `let henTask, nextHenCheck, initialURL, lastMapBoard`).
  - Trong `tickHen` khi chưa có `henTask`: kiểm tra `if (now < (tickHen._cooldownUntil || 0)) return false;` rồi gọi `henSchedule(startGame, now)` (gỡ bỏ dòng `if (now < nextHenCheck && nextHenCheck - now <= 60000) return false;` từng gộp nhầm lịch hẹn và cooldown).
  - Khi thoát chuồng (`task.stage === "exit"` và `!inside`): nếu `task.skipped?.size > 0` thì đặt `tickHen._cooldownUntil = Date.now() + 60000`; nếu hoàn tất sạch (`task.skipped.size === 0`) thì đặt `tickHen._cooldownUntil = 0` và `nextHenCheck = 0`.
  - Khi auto-recover timeout ở nhánh `bounty`: đặt `tickHen._cooldownUntil = Date.now() + 60000`.
  - Trong `stop()` (`src/core/runtime.js`): reset `if (typeof tickHen === "function") tickHen._cooldownUntil = 0; nextHenCheck = 0;` (Hiến pháp mục V).
- **Rationale**: Loại bỏ độ trễ 60s vô ích sau mỗi lượt hoàn tất sạch và khi có biến động sớm (Barnyard Rouse / đặt Shrine), nhưng vẫn bảo vệ chống lặp 60s khi còn mục bị bỏ qua hoặc lỗi.
- **Alternatives considered**: Thêm biến `let henCooldownUntil = 0;` ở đầu `hen-house.js` — bị loại vì `tests/hen-cure.test.cjs` slice riêng `tickHen` sẽ báo lỗi chưa khai báo biến.

## 6. Định dạng hiển thị `#hen-timing-status`

- **Decision**:
  - `henSchedule` trả về `{ ready, next, nextKind }` (tương thích ngược hoàn toàn với mọi nơi đọc `.ready` và `.next`), trong đó `nextKind` là `"Chăm"` hoặc `"Thức"` (hoặc `""` khi `next === Infinity`).
  - `henFormatCountdown(ms)` quy đổi `mins = Math.max(1, Math.ceil(Math.max(0, ms) / 60000))` thành `Xp`, `Yg`, hoặc `Yg Xp`.
  - Chuỗi hiển thị khi `!ready && Number.isFinite(next)`:
    `Mốc tiếp theo: ${nextKind} lúc ${new Date(next).toLocaleTimeString("vi-VN")} (còn ${henFormatCountdown(next - now)}).`
- **Rationale**: Giúp người dùng đối chiếu trực tiếp với đồng hồ đếm ngược trong `SleepingAnimalModal` của game mà không thêm bất kỳ control UI nào.
