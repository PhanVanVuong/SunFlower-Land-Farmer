# Quickstart & Validation Guide (`010-stabilize-existing-features`)

**Created**: 2026-12-27 | **Plan**: [plan.md](plan.md) | **Contracts**: [stabilize-existing-features.md](contracts/stabilize-existing-features.md)

---

## 1. Prerequisites

- Node.js (v18+ hỗ trợ `node:test` và `node:assert/strict`)
- Thư mục làm việc: `e:\sunflower-land-famer` (Windows PowerShell 5.1)

---

## 2. Full Build & Automated Test Verification

Chạy build bản phát hành tiêu chuẩn + kiểm tra cú pháp + toàn bộ bộ unit test:

```powershell
node scripts/build.js --verify
```

**Expected**:
- Exit code `0`
- `[build] Thành công: 27 mô-đun -> sunflower_land_auto_farmer.js (...) · node --check PASS`
- Toàn bộ unit test (`tests/*.test.cjs`, gồm 284 test hiện có + toàn bộ test hồi quy mới cho `010-stabilize-existing-features`) đạt **100% PASS, 0 FAIL**.

---

## 3. Targeted Test Suites by User Story

Chạy riêng từng bộ test liên quan trong quá trình kiểm chứng:

```powershell
node --test tests/power-skills.test.cjs tests/boost-windows.test.cjs tests/tool-buy.test.cjs tests/seed-buy-queue.test.cjs tests/salt-work.test.cjs tests/salt-aging.test.cjs tests/ui-settings.test.cjs tests/pet-house.test.cjs tests/social.test.cjs tests/delivery.test.cjs
```

Các kịch bản chính phải đạt PASS:
- **US1**: `RUN_STATE_KEY === "0"` ngăn auto-start; `saveSettings` xóa trắng `gift-target-farm`; `#start` chấp nhận 9 tùy chọn mới & `syncPanelTabDots` bật đúng chấm tab `social`/`settings`; `hasActiveBlockingTask()` chặn `checkAutoReload()`; `tickPetWake` tắt khi `enabled.pet`/`pet-wake` tắt; `stop()` reset `tick._errCount` & `giftClaimFailCount`; `rewardBoxSkippedIds` có trong `pruneExpiredMaps`.
- **US2**: `tickPower` chờ đúng cho `Salt Surge`, `Barnyard Rouse` (không kẹt vì `Barn`), `Petal Blessed`; `hasBuiltCollectible` phát hiện item trong nhà/nội thất và loại bỏ item `readyAt > now` hoặc `used: true`.
- **US3**: `tickSalt` dispatch trực tiếp `agingRack.started`, `agingRack.collected`, `spiceRack.started`, `spiceRack.collected`, tính đúng `agingSaltCost` (kể cả `Ager` và `Surfer Hair`), tạm hoãn ngay khi dispatch lỗi, trừ đúng quota và giữ DOM fallback.
- **US4**: `phaserCropReady` không báo chín `Saltwort` (12h) và `Crystal Leaf` (24h) sau 60s; `DELIVERY_BETTY_SELL_PRICES["Crystal Leaf"] === 50`; `SEED_BUY_RULES` + `seasonalCropSeeds` hiển thị hạt có trong kho và không auto-buy hạt retired.

---

## 4. Local Dev Build Flag Validation (US5)

Kiểm tra cờ `--dev` và khôi phục bản phát hành sạch:

```powershell
node scripts/build.js --dev; Select-String -Path sunflower_land_auto_farmer.js -Pattern '@match'; node scripts/build.js --verify; Select-String -Path sunflower_land_auto_farmer.js -Pattern '@match'
```

**Expected**:
- Sau `--dev`: file xuất có cả `https://sunflower-land.com/*` và `http://localhost:3000/*`.
- Sau `--verify` (mặc định): file xuất chỉ còn `https://sunflower-land.com/*`.

---

## 5. In-Game Smoke Checklist (Tampermonkey)

1. Bấm `Tắt` (hoặc `Esc`) rồi F5 → bot giữ trạng thái `Đang tắt.`, không tự chạy.
2. Xóa trắng `Farm ID nhận quà` rồi F5 → ô vẫn trống, không hồi lại ID cũ.
3. Tắt hết nhóm chính, chỉ bật `Auto Daily Reward` hoặc `Tự nhận quà chờ` → chấm tab sáng, bấm `Bật` chạy bình thường.
4. Bật `Aging Shed` với `Aging Rack` / `Spice Rack` → thu và bắt đầu mẻ mới trực tiếp không mở hộp thoại, số lượt giảm đúng `1` mỗi mẻ.
5. Kiểm tra cấu hình cũ `v1.5.54` và Import/Export JSON → không mất thiết lập, CAPTCHA không bị ảnh hưởng.
