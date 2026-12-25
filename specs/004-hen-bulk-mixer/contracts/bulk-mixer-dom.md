# Contract: Feeder Machine Bulk Mixer DOM Interaction

**Feature**: `004-hen-bulk-mixer`
**Source Verified**: `sunflower-land/sunflower-land` (`main` — `FeederMachineModal.tsx`, `Checkbox.tsx`, `Tab.tsx`, `en.json`)

## 1. Tab Selectors & Detection

| Element | Detection Strategy | Notes |
| --- | --- | --- |
| Tab `Bulk Mixer` | `powerButton(dialog, "Bulk Mixer")` | Khớp `<Tab>` (clickable `<div>` chứa text `"Bulk Mixer"`). |
| Tab `Food` | `powerButton(dialog, "Food")` | Dùng khi fallback từ `Bulk Mixer` về trộn lẻ (`Mix 1`/`Mix 10`). |
| Bulk Mixer Active | Có ít nhất 1 `[role="checkbox"][aria-label]` trong `dialog`, HOẶC có nút/text `"Bulk Mix"`, HOẶC text chứa `"Select foods to mix"` / `"All requests covered"` / `"Free feeding active"` / `"No requests right now"`. | Phân biệt chắc chắn modal đã render xong nội dung tab `Bulk Mixer`. |

## 2. Bulk Mixer Rows & Checkboxes

- **Selector**: `dialog.querySelectorAll('[role="checkbox"][aria-label]')`
- **Attributes verified from `Checkbox.tsx`**:
  - `aria-label`: Tên món chính xác theo game (`"Kernel Blend"`, `"Hay"`, `"NutriBarley"`, `"Mixed Grain"`, `"Barn Delight"`).
  - `aria-checked`: `"true"` hoặc `"false"`.
  - `aria-disabled`: `"true"` khi thiếu nguyên liệu cho trọn dòng đó (absent khi khả dụng).
- **Toggle action**: Gọi `compostClick(row.el)` (giữ nguyên kiểm tra hiển thị và mô phỏng click chuẩn của bot).

## 3. Bulk Mix Action Button

| State | Detection Strategy |
| --- | --- |
| Enabled (clickable) | `powerButton(dialog, "Bulk Mix")` trả về phần tử khác `null`. |
| Disabled (blocked) | `powerButton(dialog, "Bulk Mix")` trả về `null`, nhưng tìm thấy `<button>` trong `dialog` có text chuẩn hóa là `"bulkmix"` với `disabled === true` hoặc `aria-disabled === "true"`. |

## 4. Terminal No-Mix States (Close Immediately)

Khi đang ở thẻ `Bulk Mixer` và nội dung text của `dialog` khớp regex:
- `/all\s+requests\s+covered/i` (`feeder.allRequestsCoveredLabel`)
- `/free\s+feeding\s+active/i` (`feeder.freeFeedingActive`)
- `/no\s+requests\s+right\s+now/i` (`feeder.noRequestsForBuilding`)

→ Chuyển ngay sang `mix.stage = "close"` để đóng modal, không chờ timeout 20 giây.

## 5. Inventory Verification Contract

- Trước khi click nút `Bulk Mix`:
  ```js
  bulkBefore = Object.fromEntries(
    selectedRows.map(r => [r.item, Number(game.inventory?.[r.item] || 0)])
  );
  ```
- Điều kiện xác nhận thành công ở `bulk-verify`:
  - Ít nhất 1 cặp `[item, before]` thỏa `Number(game.inventory?.[item] || 0) > before` (so sánh `> before` thay vì `>= before + N` vì trường hợp vượt trần `MAX_BULK_MIX_AMOUNT` hoặc số lượng làm tròn của game có thể khác tổng hiển thị).
  - Ghi log tiếng Việt liệt kê các món tăng thực tế: vd `Hen House (Bulk Mixer): đã trộn Kernel Blend +4, Hay +2.`.

## 6. UI / Settings Compatibility Contract

- **Không thêm** bất kỳ phần tử input/checkbox nào vào `src/ui/panel-markup.js` hoặc `src/ui/panel-controls.js`.
- **Không thay đổi** khóa lưu trữ `localStorage` hay cấu trúc JSON của `parseSettingsBackup`.
- **Tái sử dụng** hoàn toàn các checkbox sẵn có: `#auto-hen`, `#hen-feed`, `#hen-food-kernel`, `#hen-food-hay`, `#hen-food-barley`, `#hen-food-mixed`, `#hen-cure`, `#auto-recover`.
