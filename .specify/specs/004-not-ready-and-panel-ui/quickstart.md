# Quickstart Validation Guide: Spec 004 (`v1.5.42`)

**Feature**: `004-not-ready-and-panel-ui` | **Spec**: [spec.md](./spec.md)

## 1. Prerequisites

- Node.js `v20+` (hiện tại `v24.20.0`).
- Thư mục gốc dự án: `e:\sunflower-land-famer`.

## 2. Build & Automated Verification

Chạy lệnh đóng gói đồng bộ phiên bản `1.5.42`, kiểm tra cú pháp và chạy toàn bộ unit test:

```powershell
node scripts/build.js --version 1.5.42 --verify
```

**Expected outcomes**:
- `[build] Thành công: 24 mô-đun -> sunflower_land_auto_farmer.js (v1.5.42, ...) · node --check PASS`
- Toàn bộ bộ test trong `tests/*.test.cjs` đạt **100% PASS** (exit code `0`), bao gồm:
  - Test `mergeBoostWindows` (gộp chồng lấn, chạm biên, lồng nhau).
  - Test `collectBoostWindows` (`Super Totem` + `Time Warp Totem` = `2×`, bỏ qua boost thiếu `coordinates`, tính `flood` `0.5×` khi thiếu Guardian/Sandbag và bỏ qua khi có bảo vệ).
  - Test cooldown 30s trong `tick()` khi `click(target)` ném `Not ready`, đảm bảo không khóa các ô/nhóm ưu tiên sau.
  - Test hồi quy cấu trúc UI mới (bỏ `SUNFLOWER LAND`, đủ 8 tab có icon, `#mini-toggle-btn`, Mini-Bar `250px`, không phá vỡ `syncPanelTabDots` và TDZ).

## 3. Manual Smoke Check on Tampermonkey (`sunflower-land.com`)

1. Cập nhật `sunflower_land_auto_farmer.js` (`v1.5.42`) vào Tampermonkey và tải lại game.
2. **Kiểm tra bố cục mở rộng (`320px` và `400px`)**:
   - Header 1 tầng gọn: logo `28×28px`, `Auto Farmer`, `v1.5.42`, trạng thái chạy, không có dòng `SUNFLOWER LAND`.
   - Thanh tab 4×2 hiển thị đủ 8 icon + nhãn ngắn, chuyển tab mượt, chấm xanh `.has-active` khớp nhóm đang bật.
3. **Kiểm tra Mini-Bar thu gọn (`250px`)**:
   - Bấm `−`: bảng thu về `250px`, nút `↔` ẩn, hiện nút `▶`/`■` cạnh `+`, và 1 dòng trạng thái rút gọn bên dưới header.
   - Khi đang chạy, bấm `■` lần 1 -> hiện cảnh báo xác nhận 2 chạm; bấm lần 2 trong 2 giây -> bot dừng an toàn.
4. **Kiểm tra thực chiến `Not ready` & Cào muối**:
   - Bật Hoa màu + Cào muối; nếu có ô báo `Not ready` hoặc thời tiết `flood` / nhiều Totem, console không còn lặp `(1/4)` liên tục và bot chuyển sang Cào muối bình thường.
