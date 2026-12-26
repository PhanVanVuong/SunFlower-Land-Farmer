# Research: Sửa Lỗi Lặp Mở Bulk Mixer Do Tính Sai Khẩu Phần & Sức Chứa Gà

**Feature**: `005-fix-hen-bulk-loop`
**Date**: 2026-12-26

## 1. Công thức chuẩn `getBoostedFoodQuantity` cho Gà trong Sunflower Land

- **Decision**: Cài đặt hàm thuần `henFeedUnitCost(game, animal, now)` trong `src/modules/hen-house.js` nhân dồn chính xác toàn bộ hệ số từ NFT, Shrine tạm thời còn hạn, Feed Buff và 6 Bumpkin Skills (hỗ trợ cả dạng cờ boolean/1 cũ và cấp bậc 1–3 mới) khớp 100% với `getBoostedFoodQuantity` trong `sunflower-land/sunflower-land` (`src/features/game/lib/animals.ts` & `src/features/game/types/bumpkinSkills.ts`).
- **Rationale**:
  - Mã nguồn thực tế của game áp dụng lần lượt cho `Chicken` (bắt đầu từ `1`):
    1. `Fat Chicken` đặt trên bất kỳ bề mặt nào (`collectibles`, `home.collectibles`, `interior.ground.collectibles`, `interior.level_one.collectibles`): `×0.9`.
    2. `Cluckulator` đặt trên bất kỳ bề mặt nào: `×0.75`.
    3. `Efficient Feeding` (rank 1/2/3): `×0.95 / ×0.94 / ×0.925`.
    4. `Clucky Grazing` (buff cho gà, rank 1/2/3): `×0.75 / ×0.65 / ×0.5`.
    5. `Sheepwise Diet`, `Cow-Smart Nutrition`, `Swill Savvy` (debuff cho gà, rank 1/2/3): `×1.5 / ×1.55 / ×1.65`.
    6. `Chonky Feed` (tăng khẩu phần đổi XP, rank 1/2/3): `×1.5 / ×1.75 / ×2`.
    7. `Bantam Shrine` còn hạn (`createdAt + 7 ngày + (extendedMs || 0) > now` và chưa bị `removedAt`): `×0.95`.
    8. `animal?.feedBuff?.name === "Honey Treat"`: `×0.75`.
  - Khi so sánh với `game.inventory[fav]`, dùng dung sai nhỏ `1e-9` (`owned + 1e-9 >= unitCost`) để tránh lỗi dấu phẩy động (vd `0.675` vs `0.6750000000000001`).
  - Trong nhánh Phaser, `bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: fav })` cho ăn **1 lượt bấm mỗi tick**, nên chỉ cần kiểm tra `owned + 1e-9 >= unitCost` thay vì bắt cứng `owned >= batch` (`4` chưa giảm). Khi thực sự thiếu cho 1 lượt ăn, vẫn mở `Bulk Mixer` để trộn trọn phần thiếu của cả chuồng một lần!
- **Alternatives considered**:
  - *Chỉ trừ riêng NFT (`Fat Chicken` / `Cluckulator`) mà bỏ qua Skills*: Sai lệch ngay khi người chơi có `Efficient Feeding`, `Clucky Grazing` hoặc `Chonky Feed`.

## 2. Chống lặp vô hạn khi Bulk Mixer báo `All requests covered` / `Free feeding active`

- **Decision**: Thêm trường `bulkCovered: new Set()` trong `henTask` (hoặc khởi tạo lười `task.bulkCovered ||= new Set()`). Khi `tickHenMix` ở stage `"bulk-prepare"` gặp `henIsBulkMixerDone(dialog)` với nội dung khớp `/all\s+requests\s+covered|free\s+feeding\s+active/i`, ghi `task.bulkCovered.add(mix.item)` trước khi chuyển `mix.stage = "close"`. Trong `tickHen` (nhánh Phaser), nếu `task.bulkCovered?.has(fav)` là `true` thì bỏ qua kiểm tra `owned + 1e-9 < unitCost` và gửi thẳng `animal.fed`. Ngay khi `task.pending` xác nhận thao tác thành công (gà đổi fingerprint), xóa `task.bulkCovered?.clear()` để các con gà kế tiếp luôn kiểm tra lại sạch sẽ.
- **Rationale**:
  - Đảm bảo kể cả khi game thêm buff giảm khẩu phần mới trong tương lai chưa có trong `henFeedUnitCost`, bot chỉ mở `Bulk Mixer` tối đa 1 lần rồi tin nguồn chuẩn của game để cho ăn thẳng thay vì lặp mở/đóng máy vô hạn.
- **Alternatives considered**:
  - *Chỉ dựa vào `henFeedUnitCost` không cần cờ `bulkCovered`*: Mong manh nếu game ra NFT/skill giảm thức ăn mới.

## 3. Đồng bộ `henFeedableIds(game)` với `getOverCapacityAnimalIds` của game

- **Decision**: Thêm hàm thuần `henFeedableIds(game)` dùng `henCapacity(game)` (đã tính đủ `Chicken Coop` × `level` trên cả 4 bề mặt) và khóa những con gà **cũ nhất** theo `createdAt` tăng dần (tie-break theo thứ tự chèn mảng `Object.entries`), giữ lại đúng `capacity` con mới nhất giống `buyAnimal.ts`.
- **Rationale**:
  - Nhánh Phaser hiện tại trong `src/modules/hen-house.js` đang tính `capacity` thiếu `× level` cho `Chicken Coop` và sort theo `experience` tăng dần (sai ngược khi chuồng quá tải), dễ khiến bot cố trộn thức ăn cho con gà bị khóa trong khi `Bulk Mixer` báo `No requests right now.`.
- **Alternatives considered**:
  - *Giữ nguyên cách tính `feedableIds` cũ*: Gây bug ẩn ở chuồng cấp 2+ có `Chicken Coop` hoặc khi tháo `Chicken Coop` gây quá sức chứa.
