# Quickstart & Verification: 016-social-visit-error-recovery

## Build & Kiểm thử tự động
```powershell
node scripts/build.js --version 1.5.64 --verify
```

## Kiểm chứng thực tế trên game
1. Bật Help Farm / Cheers với danh sách nhiều Farm ID (kể cả farm có thể lỗi 500 hoặc không tồn tại).
2. Khi gặp farm trả `500` / `landToVisitNotFound`, xác nhận bot ghi log cảnh báo, tự quay về farm nhà và đi tiếp sang farm kế tiếp mà không tắt tool.
