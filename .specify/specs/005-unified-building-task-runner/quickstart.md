# Quickstart Validation Guide: Spec 005 (`v1.5.43`)

**Feature**: `005-unified-building-task-runner` | **Spec**: [spec.md](./spec.md)

## 1. Prerequisites

- Node.js `v20+` (hiện tại `v24.20.0`).
- Thư mục gốc dự án: `e:\sunflower-land-famer`.

## 2. Build & Automated Verification

Chạy lệnh đóng gói phiên bản `1.5.43`, kiểm tra cú pháp và toàn bộ bộ test tự động:

```powershell
node scripts/build.js --version 1.5.43 --verify
```

**Expected outcomes**:
- `[build] Thành công: 24 mô-đun -> sunflower_land_auto_farmer.js (v1.5.43, ...) · node --check PASS`
- Toàn bộ bộ test trong `tests/*.test.cjs` đạt **100% PASS** (exit code `0`), bao gồm:
  - `tests/building-task-runner.test.cjs`: kiểm chứng `taskAdvance`, `taskGuardCaptcha`, `taskShouldRetryPostCaptcha` (`allowRetry` true vs false), `taskEvaluateTimeout` (`none` / `recover` / `recover-keep-pending` / `stop`), và `taskSnapshotBefore` / `taskHasChanged`.
  - `tests/cooking.test.cjs`, `tests/salt-aging.test.cjs`, `tests/salt-work.test.cjs`, `tests/seed-buy-queue.test.cjs`: toàn bộ test cũ + kịch bản bảo vệ chống gửi lặp & defer 30s đều PASS.

## 3. Manual Smoke Check on Tampermonkey (`sunflower-land.com`)

1. Cài bản `sunflower_land_auto_farmer.js` (`v1.5.43`) vào Tampermonkey và tải lại game.
2. Bật `Composter`, `Aging Shed`, `Cooking` và `Auto Buy Seed` kèm bật `Tự phục hồi`.
3. Khi CAPTCHA xuất hiện giữa lúc đang mở 1 trong 4 công trình: bộ đếm không quá hạn sớm; sau khi giải xong, công trình tiếp tục hoặc tự đóng + tạm hoãn 30s mà không mua trùng/nấu trùng.
