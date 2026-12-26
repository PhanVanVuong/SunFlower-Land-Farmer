# Research: Tính Chuẩn Tổng Thức Ăn Cả Lượt Cho Gà Ăn & Phục Hồi An Toàn

**Feature**: `008-fix-hen-batch-feed` | **Date**: 2026-12-26

## 1. Tính phần XP còn thiếu đến mốc thu sản phẩm kế tiếp (`henXpUntilReady`)

- **Decision**: Khớp tuyệt đối `getXpUntilReady("Chicken", xp)` trong `sunflower-land/sunflower-land` (`main`: `src/features/game/lib/animals.ts:285`):
  - Bảng 16 mốc cấp độ gà: `[0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720]`.
  - Nếu `xp < 2720`: tìm cấp hiện tại `lvl` (`0..14`) và trả `levels[lvl + 1] - xp`.
  - Nếu `xp >= 2720`: `cycleXP = 2720 - 2400 = 320`, trả `320 - ((xp - 2720) % 320)` (khi `xp` chia hết cho `320` như `2720` hoặc `3040` thì kết quả là trọn `320`, không bao giờ là `0`).
  - Dùng fallback mảng nội tuyến khi `CHICKEN_LEVEL_XP` không có trong slice (`tests/hen-feed-mix.test.cjs` slice từ `henFeedShortfall`).
- **Rationale**: Bảo đảm chính xác ở mọi cấp 0–15 và tương thích 100% với slice `henFeedShortfall .. tickHen`.

## 2. Tính số phần ăn và tổng chi phí 1 cú bấm (`henFeedBatchSize`, `henFeedBatchCost`)

- **Decision**: Khớp `handleFoodXP` + `getFeedBatchSize` + `feedAnimal` trong `src/features/game/events/landExpansion/feedAnimal.ts:156-231, 401-425`:
  - XP cơ bản món yêu thích của gà (`ANIMAL_FOOD_EXPERIENCE.Chicken`): cấp 0–9 = `60 XP`, cấp 10–15 (`Mixed Grain`) = `80 XP`.
  - Nhân hệ số XP theo đúng thứ tự của game:
    1. `Chonky Feed` (cấp 1–3): `× [2, 2.5, 3]` (`bumpkinSkills.ts`).
    2. `Pig Onesie` (đang mặc trên Bumpkin hoặc Farm Hand): `× 1.05`.
    3. `Mud` (`Number(animal?.mud?.harvestsRemaining || 0) > 0`): `× 1.25`.
  - `batchSize = Math.max(1, Math.ceil((xpUntilReady - 1e-9) / foodXp))` (trừ `1e-9` chống sai số dấu phẩy động làm nhảy thừa +1 khi chia hết).
  - `batchCost = henFeedUnitCost(game, animal, now) * henFeedBatchSize(game, animal)`.
- **Rationale**: Giải thích khớp từng chữ số ảnh chụp của người dùng: gà Lv5 cần `120 XP` (`feeds = 2`), `unitCost = 0.7125` (`0.95 × 0.75`) → `batchCost = 1.425` (game hiện `Hay x1.42`); khi kho có `0.93 Hay`, `0.93 < 1.425` sẽ mở máy trộn thay vì gửi `animal.fed`.
- **Alternatives considered**: Chỉ kiểm tra `unitCost` cho 1 phần ăn — đây chính là nguyên nhân gây lỗi `Player does not have enough Hay` trên `v1.5.50–v1.5.52`.

## 3. Lớp phục hồi `try/catch` quanh `bridge.dispatch({ type: "animal.fed", ... })`

- **Decision**:
  - Đặt `bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: fav })` bên trong `try/catch` **trước** khi gán `task.pending`.
  - Trong `catch (err)`: đặt `task.pending = null`. Nếu `/not enough/i.test(msg)`:
    - Xóa `fav` khỏi `task.bulkCovered`.
    - Khởi tạo lười `if (!task.mixFallbackIds) task.mixFallbackIds = new Set();`.
    - Nếu `!task.mixFallbackIds.has(id)`: thêm `id` vào `task.mixFallbackIds`, mở `task.mix = { id, item: fav, needed: Math.max(1, Math.ceil(batchCost)), stage: "open", at: Date.now() }`, ghi log cảnh báo tiếng Việt và trả `true`.
    - Ngược lại (đã thử trộn dự phòng rồi mà vẫn thiếu) hoặc lỗi khác: thêm `id` vào `task.skipped`, ghi log cảnh báo tiếng Việt và trả `true`.
- **Rationale**: Triệt tiêu hoàn toàn nguy cơ crash `tick()` (`Tự phục hồi sau lỗi (1/4)`) và treo chờ xác nhận 20 giây nếu game có sai lệch làm tròn biên hoặc thay đổi công thức buff mới, đồng thời chặn lặp vô hạn bằng `mixFallbackIds`.

## 4. Cập nhật mock `005-US1` và bảo toàn ranh giới slice test

- **Decision**:
  - Đặt `henXpUntilReady`, `henFeedBatchSize`, `henFeedBatchCost` ngay sau `henFeedUnitCost` trong slice `henFeedShortfall .. tickHen` của `src/modules/hen-house.js`.
  - Cập nhật mock trong `tests/hen-feed-mix.test.cjs` test `005-US1 & US2` từ `experience: 1500` (thực tế cần 180 XP = 3 phần = `2.025 Mixed Grain`) sang `experience: 1620` (còn 60 XP lên Lv11 `1680` → 1 phần = `0.675 Mixed Grain`, xác nhận ở `1680`) để giữ đúng bản chất kịch bản 1 phần `0.68 >= 0.675`.
- **Rationale**: Không phá bất kỳ ranh giới `source.indexOf(...)` nào và giữ tính chính xác tuyệt đối cho cả test cũ lẫn test mới.
