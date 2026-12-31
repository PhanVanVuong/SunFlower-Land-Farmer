# Quickstart & Verification: 015-love-island-combo-buttons

## Build & Kiểm thử tự động
```powershell
node scripts/build.js --version 1.5.63 --verify
```

## Kiểm chứng thực tế trên game
1. Vào Love Island vào ngày có **Love Buttons** cùng **Love Boulder** hoặc **Love Kraken**.
2. Kiểm tra bot tự ưu tiên phòng đông (`>= 15` người) ngay từ đầu.
3. Khi chơi Love Boulder có nút nằm gần đá, quan sát nhân vật tự đứng vào nút trống trong tầm đập và vẫn đập đá đều `1 hit / 300ms`.
4. Khi không có nút gần đá (hoặc đang câu Love Kraken) mà tiến độ nút lên `>= 20/25`, quan sát bot chạy sang đứng nút trống hốt thưởng Love Buttons rồi quay lại làm tiếp Crowd game.
