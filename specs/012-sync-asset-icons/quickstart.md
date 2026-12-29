# Quickstart & Validation Guide: Chuẩn Hóa Biểu Tượng Vật Phẩm (`012-sync-asset-icons`)

**Date**: 2026-12-30  
**Contracts**: [asset-icons.md](file:///e:/sunflower-land-famer/specs/012-sync-asset-icons/contracts/asset-icons.md)  
**Data Model**: [data-model.md](file:///e:/sunflower-land-famer/specs/012-sync-asset-icons/data-model.md)

---

## 1. Prerequisites
- Node.js ≥ 18.
- Thư mục đối chiếu cục bộ `e:\sunflower-land-famer\assets\` (tùy chọn — nếu vắng, `tests/assets-verify.test.cjs` sẽ tự `skip` sạch sẽ).

---

## 2. Build & Automated Verification Commands

Đóng gói userscript và chạy toàn bộ bộ unit test (bao gồm `tests/assets-verify.test.cjs`):

```powershell
node scripts/build.js --verify
```

Chạy nhanh riêng nhóm test kiểm chứng biểu tượng & các mô-đun liên quan:

```powershell
node --test tests/assets-verify.test.cjs tests/delivery.test.cjs tests/crafting-box.test.cjs tests/ui-settings.test.cjs
```

Kiểm tra `.gitignore` đã loại trừ `assets/` khỏi Git:

```powershell
git status -s -- assets
```

**Expected outcome**:
- `node --check sunflower_land_auto_farmer.js` → exit code `0`.
- 100% unit tests PASS (`0` fail).
- `git status -s -- assets` trả về rỗng.

---

## 3. Validation Scenarios

| # | Kịch bản | Kết quả kỳ vọng |
|---|---|---|
| **V1** | Kiểm chứng 100% đường dẫn ảnh đã sửa (`Seaweed`, `Celestine`, `Lunara`, `Duskberry`, `Crab`, `Old Bottle`, `Camel Bone`, `Pearl`, `Pipi`, tài nguyên & kho báu) | URL đầu tiên khớp chính xác `assets/` hoặc `assets/sunnyside.ts`, không còn 404. |
| **V2** | Kiểm chứng 76 cá ủ (`38 Aged` + `38 Prime Aged`) | URL đầu tiên trỏ đúng `fish/aged/generated/{aged|prime-aged}-{kebab}.webp`, URL dự phòng trỏ đúng ảnh cá tươi. |
| **V3** | Chống 404 crafting cho vật phẩm không thuộc nhóm chế tạo | `craftingIcon("Sunflower", true)` trả `[]`; `deliveryItemIcons("Sunflower")[0]` trỏ thẳng `game-assets/crops/sunflower/crop.png`. |
| **V4** | Ưu tiên `game-assets` cho vật phẩm có trong `assets/sunnyside.ts` | `coins`, `Fish Oil`, `Giant Isopod`, `Crab`, `Acorn`, `Ruffroot`, `Moonfur`, vật liệu crafting đều ưu tiên `https://sunflower-land.com/game-assets/...`. |
| **V5** | Hạt giống có khoảng trắng & quản lý Git | `Crystal Leaf Seed` sinh `crops/crystal_leaf/seed.png` (không có khoảng trắng); `assets/` bị bỏ qua hoàn toàn bởi `.gitignore`. |

---

## 4. In-Game Verification Gate
- **Trạng thái hiện tại**: `Not verified in-game` (cho tới khi người dùng kiểm tra hiển thị trực tiếp trên Tampermonkey tại `https://sunflower-land.com/`).
