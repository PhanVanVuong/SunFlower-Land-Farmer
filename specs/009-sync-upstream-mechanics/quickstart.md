# Quickstart & Validation Guide: 009-sync-upstream-mechanics

## 1. Prerequisites
- Node.js đã cài đặt trong môi trường workspace `e:\sunflower-land-famer`.
- Tham chiếu chi tiết hợp đồng hàm tại [contracts/sync-upstream-mechanics.md](contracts/sync-upstream-mechanics.md) và cấu trúc dữ liệu tại [data-model.md](data-model.md).

## 2. Build & Full Automated Verification

Chạy lệnh đóng gói userscript và chạy toàn bộ bộ kiểm thử tự động:

```powershell
node scripts/build.js --verify
```

**Expected outcome**:
- Exit code `0`.
- `sunflower_land_auto_farmer.js` qua `node --check` không có lỗi cú pháp.
- 100% unit test trong `tests/*.test.cjs` đạt PASS (gồm toàn bộ 277 test hiện có + các ca test hồi quy mới cho `009`).

## 3. Targeted Test Suites (theo từng nhóm yêu cầu)

```powershell
node --test tests/boost-windows.test.cjs tests/crafting-box.test.cjs tests/cooking.test.cjs tests/pet-house.test.cjs tests/hen-cure.test.cjs tests/salt-work.test.cjs
```

## 4. End-to-End Validation Scenarios

| Scenario | Maps to | What to Verify |
|---|---|---|
| **V1 — Great Freeze 2–3 ngày** | `SC-001` | Ô đất trong `greatFreeze.plotIds` bị khóa ở giờ thứ 36 (> 24h) khi không có bảo vệ; mở khóa khi có `Winter Guardian` đặt trước `startAt` hoặc `Thaw Stone` chưa dùng; vẫn khóa nếu `Thaw Stone` đã có `usedUntil` của đợt cũ hoặc `Winter Guardian` đặt sau `startAt`. |
| **V2 — Tornado khóa 12 công trình** | `SC-002` | Ở ngày thứ 2–3 của Tornado không được bảo vệ, `Crafting Box`, 6 nhà Cooking, 3 Composter, `Aging Shed` và `Hen House` đều bỏ qua thao tác khi bị chọn, hiển thị thông báo tiếng Việt đúng chuẩn và mở lại khi có `Autumn Guardian` / `Balk` hoặc khi Tornado kết thúc. |
| **V3 — Pet Food Rebalance (3 món Hard + XP tie-break)** | `SC-003` | `Ember-Roasted Truffle Potatoes`, `Truffle Cake`, `Creamy Truffle Risotto` có mặt trong `PET_REQUESTS.hard` & `PET_ALL_FOODS`; `petSortFoods` sắp xếp XP tăng dần ở chế độ `easy` và giảm dần ở chế độ `hard` trong cùng nhóm độ khó. |
| **V4 — Cooking Queue Boost Windows & Golden Shrine** | `SC-004` | Hàng đợi 1–4 món trên 5 nhà bếp tính đúng mốc chín nối tiếp khi đặt `Golden Shrine`, `Boar Shrine`, `Gourmet Hourglass`, `Legendary Shrine`, `Totem` giữa chừng (không chồng đôi Totem, không chồng đôi Boar + Golden Shrine, hỗ trợ bình dầu `oilSettledAt`) dù modal bếp chưa mở; `Fish Market` giữ nguyên `job.readyAt`. |
| **V5 — Tương thích ngược & Backup** | `SC-005`, `SC-006` | `tests/ui-settings.test.cjs` và toàn bộ 33 file test vượt qua 100%, không đổi key `localStorage`/`sessionStorage`, không phá cấu hình sao lưu cũ. |

## 5. Manual In-Game Verification (Tampermonkey)
1. Cài bản `sunflower_land_auto_farmer.js` mới lên Tampermonkey.
2. Kiểm tra panel Pet hiển thị đủ 3 món Truffle ở nhóm Hard mà không thêm checkbox thừa.
3. Khi có `Golden Shrine` / `Boar Shrine` / `Gourmet Hourglass` / `Totem` và bếp đang nấu trong khi modal bếp đóng, xác nhận bot vào thu món đúng giờ đã rút ngắn.
4. Khi có đợt `Great Freeze` hoặc `Tornado` kéo dài nhiều ngày không có bảo vệ, xác nhận bot bỏ qua ô đóng băng / công trình bị khóa mà không ném lỗi lặp lại.
