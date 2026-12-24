# Quickstart & Validation Guide: Tự Động Nhận Hộp Quà & Airdrop

## 1. Điều kiện tiên quyết

- Node.js cài sẵn trong môi trường workspace (`e:\sunflower-land-famer`).
- Đã hoàn tất triển khai các file trong `src/` và đăng ký `src/modules/reward-box.js` vào `scripts/build.js`.

## 2. Lệnh build & kiểm thử tự động

Chạy lệnh tiêu chuẩn từ thư mục gốc repository:

```powershell
node scripts/build.js --verify
```

**Kết quả mong đợi**:
- Build thành công `sunflower_land_auto_farmer.js` (27 mô-đun) với `node --check PASS`.
- Toàn bộ bộ test `tests/*.test.cjs` đạt 100% PASS, bao gồm:
  - `tests/reward-box.test.cjs`: Lọc Airdrop âm, mở Airdrop Phaser/DOM, nhận nhiều hộp liên tiếp với jitter, timeout đóng modal sạch, backoff 5 phút sau 3 lỗi, tạm dừng khi CAPTCHA, không chạy khi tắt `#auto-reward-box` hoặc đang `/visit/`.
  - `tests/dialog-close.test.cjs`: Giữ chờ animation `BoxOpening` (`InventoryBox` có `<canvas>`), bấm `ClaimReward` với tiêu đề tùy chỉnh, xử lý popup chồng lớp, và tắt `#auto-reward-box` không tự bấm hộp thưởng chung nhưng vẫn chạy `Daily Reward` / `Gift`.
  - `tests/player-gifts.test.cjs`: Slice biên dịch vẫn nguyên vẹn và 100% PASS.
  - `tests/ui-settings.test.cjs`: `#auto-reward-box` mặc định `checked`, lưu/khôi phục đúng và tương thích ngược backup JSON cũ.

## 3. Kiểm chứng thủ công trong game (Tampermonkey)

1. Nạp bản `sunflower_land_auto_farmer.js` vừa build vào Tampermonkey và tải lại `https://sunflower-land.com/`.
2. Mở panel **Auto Farm** -> kiểm tra mục **Tự nhận hộp quà / Airdrop (trên đảo & popup)** đang bật mặc định; thử bỏ chọn, tải lại trang và xác nhận trạng thái tắt được giữ nguyên, sau đó bật lại.
3. Khi có rương Airdrop rơi trên đảo và bot đang chạy rảnh: quan sát bot tự mở modal Airdrop -> bấm `Claim` -> đóng modal -> nhận tiếp hộp kế tiếp (nếu có) -> tiếp tục farm.
4. Khi thu hoạch/sự kiện bật lên rương thưởng (`Tap to open` -> hiệu ứng `<canvas>` -> `Tap to collect`): quan sát bot bấm mở, chờ hiệu ứng xong mà không đóng nhầm, rồi bấm `Tap to collect` và tiếp tục farm.

Tham chiếu chi tiết hợp đồng DOM tại [reward-box-dom.md](file:///e:/sunflower-land-famer/specs/003-auto-claim-reward-box/contracts/reward-box-dom.md) và mô hình trạng thái tại [data-model.md](file:///e:/sunflower-land-famer/specs/003-auto-claim-reward-box/data-model.md).
