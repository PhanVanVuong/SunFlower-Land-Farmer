# Quickstart & Verification: 014-delivery-game-ui

## Build & Automated Tests
```powershell
node scripts/build.js --version 1.5.60 --verify
```

## Manual In-Game Verification Checklist
1. Cài bản `v1.5.60` trên Tampermonkey và mở tab **Đơn** (`Delivery`).
2. Kiểm tra lưới hiển thị 3 cột ở panel thường và 4 cột khi bấm nút mở rộng `→|`.
3. Kiểm tra avatar động của các NPC, tim đỏ ở góc trên phải với đơn đủ kho, dấu tích xanh cho đơn đã giao, số thưởng + icon ở thanh đáy, và tiêu đề nhóm vé `Duende Cap` kèm huy chương đỏ.
4. Bấm vào 1 thẻ đơn để kiểm tra khung chọn 4 góc và khung chi tiết cố định phía trên lưới (nút `×`, chi tiết `có/cần`, P2P, và 3 nút `Giao ngay` / `Skip` / `Tắt-Bật NPC`).
