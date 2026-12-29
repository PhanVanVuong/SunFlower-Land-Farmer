# Quickstart & Validation Guide: Tự Động Chơi Love Island (`011-auto-love-island`)

**Date**: 2026-12-30  
**Contracts**: [love-island.md](file:///e:/sunflower-land-famer/specs/011-auto-love-island/contracts/love-island.md)  
**Data Model**: [data-model.md](file:///e:/sunflower-land-famer/specs/011-auto-love-island/data-model.md)

---

## 1. Prerequisites
- Node.js ≥ 18 (để chạy `node --test` và `node --check`).
- Thư mục làm việc: `e:\sunflower-land-famer`.

---

## 2. Build & Automated Verification Commands

Đóng gói userscript từ `src/` và chạy toàn bộ bộ unit test (bao gồm cả `tests/love-island.test.cjs` và `tests/ui-settings.test.cjs`):

```powershell
node scripts/build.js --verify
```

Chạy nhanh riêng nhóm test liên quan đến Love Island, hộp thưởng, UI & các ranh giới slice liền kề:

```powershell
node --test tests/love-island.test.cjs tests/ui-settings.test.cjs tests/reward-box.test.cjs tests/crafting-box.test.cjs tests/daily-reward.test.cjs tests/player-gifts.test.cjs
```

**Expected outcome**:
- `node --check sunflower_land_auto_farmer.js` → exit code `0`.
- Toàn bộ unit test PASS 100% (`0` fail), không phá vỡ bất kỳ ranh giới slice nào trong `tests/*.test.cjs`.

---

## 3. End-to-End Validation Scenarios

| # | Kịch bản | Đầu vào / Thao tác | Kết quả kỳ vọng |
|---|---|---|---|
| **V1** | Lịch mở đảo & Thứ tự ưu tiên UTC | Cửa sổ `floatingIsland.schedule` đang active, chưa claim ngày UTC | Bot chờ farm rảnh → chuyển sang `#/world/love_island` → đóng `petal_clue` → ưu tiên `love_boulder` / `love_kraken` trước, rồi `love_push` / `love_buttons`. |
| **V2** | Nhịp đập `Love Boulder` 1 hit / 300 ms | Ngày T2/T4/T5/T7 UTC, nhân vật vào tầm `BOULDER_REACH` | Đập liên tục đúng nhịp ≥ 300 ms/hit cho tới khi `round.broken` → bấm claim ngay trong cửa sổ 5 giây. |
| **V3** | Đổi máy chủ MMO khi phòng vắng | Phòng hiện tại `< 5` người (`love_push`) hoặc `< 15` (`love_buttons`), máy chủ #1 đầy (`125`) hoặc đã thử | Bot tự chọn máy chủ đông thứ hai chưa đầy (`< 125`), lưu `mmo_server`, gửi `CHANGE_SERVER` và không nhảy lặp vòng giữa các máy chủ đã thử. |
| **V4** | Mở hộp thưởng ngay tại Love Island | `Bronze Love Box` hoặc `Bronze Food Box` xuất hiện trong `inventory` hoặc `rewardBoxes` ngay khi đang ở đảo | Gửi `rewardBox.opened` + `SAVE` → chờ `reward` → gửi `rewardBox.acknowledged` + `SAVE` ngay tại chỗ mà không chờ về farm. |
| **V5** | Giới hạn 5 phút, thoát sớm & Cooldown 5 phút | (a) Xong cả 2 trò trước 5 phút; (b) Hết 5 phút vẫn còn 1 trò chưa xong | (a) Quay về `#/` ngay và không vào lại trong ngày UTC đó; (b) Quay về `#/` cày farm tiếp và đặt cooldown 5 phút trước khi thử lại nếu đảo còn mở. |
| **V6** | CAPTCHA Freeze, Auto-Reload Guard & Backup cũ | CAPTCHA bật giữa lượt; đến giờ `checkAutoReload()`; nhập JSON backup phiên bản cũ | CAPTCHA đóng băng quỹ 5 phút và nhả toàn bộ phím; `checkAutoReload()` hoãn tải lại khi `loveIslandTask` đang chạy; backup cũ nạp sạch với `#auto-love-island = false`; bấm Tắt dọn sạch state & phím. |

---

## 4. In-Game Verification Gate
- Khi chạy thử trên `https://sunflower-land.com/` trong khung giờ mở Love Island, chạy console snippet kiểm chứng ở [contracts/love-island.md](file:///e:/sunflower-land-famer/specs/011-auto-love-island/contracts/love-island.md#32-khối-unverified-cần-xác-minh-trên-bản-live-production-build) để xác nhận các trường `UNVERIFIED` trong `resolveLoveIslandSceneApi(scene)`.
- **Trạng thái hiện tại**: `Not verified in-game` (cho tới khi người dùng xác nhận trực tiếp trên Tampermonkey).
