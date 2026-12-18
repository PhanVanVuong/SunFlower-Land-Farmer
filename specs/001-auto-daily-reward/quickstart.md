# Quickstart Validation Guide: Tự Động Nhận Daily Reward & Hộp Thưởng v3.1.6

**Feature**: `001-auto-daily-reward`  
**References**: [spec.md](file:///e:/sunflower-land-famer/specs/001-auto-daily-reward/spec.md), [data-model.md](file:///e:/sunflower-land-famer/specs/001-auto-daily-reward/data-model.md), [daily-reward-dom.md](file:///e:/sunflower-land-famer/specs/001-auto-daily-reward/contracts/daily-reward-dom.md)

## 1. Build & Automated Verification (Local)

Chạy từ thư mục gốc repository (`e:\sunflower-land-famer`):

```powershell
node scripts/build.js --verify
```

**Kết quả kỳ vọng**:
- Đóng gói thành công tất cả mô-đun trong `MANIFEST` (bao gồm `src/modules/daily-reward.js`) ra `sunflower_land_auto_farmer.js`.
- `node --check sunflower_land_auto_farmer.js` đạt exit code `0`.
- Toàn bộ unit test trong `tests/*.test.cjs` (bao gồm `tests/daily-reward.test.cjs`, `tests/dialog-close.test.cjs`, `tests/ui-settings.test.cjs`) đạt **100% PASS**.

## 2. Unit Test Scenarios cần xác nhận

1. **Điều kiện sẵn sàng (`isDailyRewardReady`)**:
   - Bumpkin XP < 22 và `ascensionLevel === 0` → `false`.
   - Bumpkin XP ≥ 22 hoặc `ascensionLevel >= 1`, chưa có `dailyRewards` hoặc `collectedAt` thuộc ngày UTC trước → `true`.
   - `collectedAt` thuộc đúng ngày UTC hiện tại → `false`.
2. **Jitter qua mốc 00:00 UTC**:
   - Khi chuyển từ ngày UTC cũ sang ngày UTC mới trong phiên chạy liên tục → sinh độ trễ trong `[15000, 60000]` ms.
   - Khi khởi động phiên mới sau mốc 00:01 UTC → không trì hoãn thêm (chạy ngay khi rảnh).
3. **Popup v3.1.6 (`tests/dialog-close.test.cjs`)**:
   - `DailyRewardBox` đang chạy hoạt ảnh (`Daily Reward` + `<canvas>`, chưa có `Tap to collect`) → trả về `true` (giữ modal chờ), 0 sự kiện click đóng.
   - `DailyRewardClaim` đã nhận rồi trong ngày (`Daily Reward` + `Come back tomorrow` / `Return tomorrow`, không có `Claim`, không có `<canvas>`) → tự đóng modal an toàn.
   - `InventoryBox` có `Tap to open` nhưng không có `<img>` rương (chỉ có `<canvas>` và container `cursor-pointer`) → bấm mở được bình thường.
   - `BoxOpening` hiện `Tap to collect` → bấm thu thưởng, cooldown 5s, tối đa 3 lần.
4. **Cài đặt UI & Backup (`tests/ui-settings.test.cjs`)**:
   - `#auto-daily-reward` mặc định `checked` và lưu/khôi phục đúng trong JSON backup cũ và mới.

## 3. Manual In-Game Smoke Test

1. Nạp file `sunflower_land_auto_farmer.js` vào Tampermonkey và mở Sunflower Land.
2. Mở panel `#sfl-auto-farmer` → tab **Cài đặt** → mục **⚙️ Tự động hóa & hướng dẫn** → xác nhận có checkbox **Tự nhận Daily Reward mỗi ngày** đang bật sẵn.
3. Khi tài khoản đủ điều kiện nhận Daily Reward: bật bot và quan sát log tiếng Việt:
   - Mở LetterBox → chuyển tab `Daily Gift` → bấm `Claim` → chờ hoạt ảnh `DailyRewardBox` → bấm `Tap to collect` → quay lại farm bình thường.
4. Thử mở thủ công Daily Reward sau khi đã nhận trong ngày: xác nhận bot tự đóng hộp thoại thay vì kẹt chờ nút `Claim`.
5. Tắt checkbox **Tự nhận Daily Reward mỗi ngày** và kiểm tra bot không tự mở LetterBox nữa.
