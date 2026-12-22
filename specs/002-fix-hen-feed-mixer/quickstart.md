# Quickstart Validation Guide: Sửa Lỗi Kẹt Trộn Thức Ăn Trong Hen House

**Feature**: `002-fix-hen-feed-mixer`  
**References**: [spec.md](file:///e:/sunflower-land-famer/specs/002-fix-hen-feed-mixer/spec.md), [data-model.md](file:///e:/sunflower-land-famer/specs/002-fix-hen-feed-mixer/data-model.md)

## 1. Build & Automated Verification

Chạy từ thư mục gốc repository (`e:\sunflower-land-famer`):

```powershell
node scripts/build.js --verify
```

**Kết quả kỳ vọng**:
- Build thành công `sunflower_land_auto_farmer.js`, `node --check` PASS.
- Toàn bộ unit test trong `tests/*.test.cjs` (bao gồm `tests/hen-feed-mix.test.cjs`) đạt **100% PASS**.

## 2. Unit Test Scenarios cần xác nhận (`tests/hen-feed-mix.test.cjs`)

1. **Portal dialog fiber lookup**: Khi `nodes` truyền từ `#root` rỗng nhưng `dialog` chứa `__reactFiber$` (mô phỏng HeadlessUI Portal trên `document.body`), `tickHenMix` vẫn tìm được `box` (bước `select`) và `recipe` (bước `mix`), trộn đủ phần thiếu và chuyển sang `close`.
2. **Pre-selected item DOM fallback**: Khi `dialog` đã hiển thị sẵn đúng `mix.item` (`Kernel Blend`) cùng nút `Mix 1`, `tickHenMix` chuyển từ `select` sang `mix` mà không bị kẹt.
3. **Timeout recovery clean close**: Khi `tickHenMix` quá 20s với `auto-recover` bật, nó đóng modal qua `workbenchCloseButton` / `powerCloseButton` + `animalHouseModal.set(null)`, thêm `mix.id` vào `task.skipped`, KHÔNG ghi số thô vào `henBlockedMeals`, và chỉ xóa `task.mix` khi modal đóng xong (hoặc hết thời gian đóng dự phòng).
4. **Deadlock guard trong `tickHen`**: Khi có hộp thoại tồn đọng không phải CAPTCHA với `!task.mix` quá 10s khi `auto-recover` bật, `tickHen` tự đóng hộp thoại an toàn thay vì kẹt vô hạn.

## 3. Manual In-Game Smoke Test

1. Nạp bản build mới vào Tampermonkey và để gà trong Hen House thiếu một loại thức ăn (ví dụ `Kernel Blend` < 1, kho còn Corn).
2. Bật bot và quan sát:
   - Bot vào Hen House → mở Food Mixer → trộn đúng số lượng thiếu → đóng Food Mixer → cho gà ăn bình thường.
   - Không xuất hiện cảnh báo `quá thời gian làm Kernel Blend` hay kẹt ở `Hen House: đang chờ hộp thoại đóng`.
