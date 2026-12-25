# Quickstart Validation Guide: Hen House Bulk Mixer

**Feature**: `004-hen-bulk-mixer`

## 1. Build & Automated Verification (Local)

Chạy lệnh build và kiểm thử toàn bộ userscript từ thư mục gốc `e:\sunflower-land-famer`:

```powershell
node scripts/build.js --verify
```

**Expected outcome**:
- Exit code `0`.
- `node --check sunflower_land_auto_farmer.js` PASS.
- Toàn bộ unit test trong `tests/*.test.cjs` PASS 100%, bao gồm các kịch bản mới trong `tests/hen-feed-mix.test.cjs`:
  1. Luồng chuẩn Bulk Mixer: `open -> bulk-tab -> bulk-prepare -> bulk-verify -> close` trộn 1 lần nhiều món.
  2. Lọc món: tự bỏ tick món bị tắt trên panel (`#hen-food-*` / `#hen-cure`) trước khi bấm `Bulk Mix`.
  3. Xung đột nguyên liệu dùng chung: nút `Bulk Mix` bị `disabled` khi chọn 2 món → bỏ bớt món phụ, giữ `mix.item`, bấm `Bulk Mix` thành công.
  4. Thiếu nguyên liệu một phần (món chính bị `aria-disabled="true"` trong Bulk Mixer) → tự chuyển về thẻ `Food` (`food-tab -> select -> mix -> verify -> close`).
  5. Chia đợt vượt trần (`capped`): bấm `Bulk Mix` đợt 1 xác nhận kho tăng → tiếp tục bấm đợt 2 ngay trong modal → nhận trạng thái `All requests covered` rồi đóng modal.
  6. Fallback khi không tìm thấy thẻ `Bulk Mixer` → tự chuyển thẳng về `select` / `Mix 1`.
  7. CAPTCHA xen ngang và timeout 20s tự đóng modal sạch.

## 2. In-Game Smoke Verification (Tampermonkey)

1. Cài/cập nhật `sunflower_land_auto_farmer.js` lên Tampermonkey.
2. Vào `https://sunflower-land.com`, để tối thiểu 2–4 con gà đang đói với lượng thức ăn thiếu trong kho (nhưng kho đủ nông sản).
3. Bật **Auto Hen House** + **Cho ăn** và các loại thức ăn tương ứng.
4. Quan sát:
   - Bot vào Hen House, mở Feeder Machine **1 lần duy nhất**, tự chuyển sang tab **Bulk Mixer**, bấm **Bulk Mix**, log hiển thị `Hen House (Bulk Mixer): đã trộn ...`, sau đó đóng máy và cho toàn bộ đàn gà ăn liên tiếp.
   - Thử tắt 1 loại thức ăn trên panel: xác nhận bot tự bỏ tick loại đó trong tab **Bulk Mixer** trước khi bấm **Bulk Mix**.
   - Thử giảm nông sản xuống mức chỉ đủ cho 1–2 con (nhỏ hơn tổng cả chuồng): xác nhận bot tự chuyển sang tab **Food** trộn lẻ thay vì kẹt.
