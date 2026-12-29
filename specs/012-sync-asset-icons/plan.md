# Implementation Plan: Chuẩn Hóa & Đồng Bộ Biểu Tượng Vật Phẩm Theo Kho Tài Nguyên Game

**Branch**: `012-sync-asset-icons` | **Date**: 2026-12-30 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/012-sync-asset-icons/spec.md)  
**Input**: Feature specification from `/specs/012-sync-asset-icons/spec.md`

---

## Summary

Rà soát và chỉnh sửa toàn bộ đường dẫn biểu tượng vật phẩm trong `src/modules/delivery.js`, `src/modules/crafting-box.js`, `src/data/game-data.js` và `src/ui/panel-controls.js` dựa trên kho tài nguyên tham chiếu cục bộ `assets/` (`3,201` tệp) và `assets/sunnyside.ts` (`2,477` đường dẫn `game-assets`): sửa dứt điểm các đường dẫn bị 404 (`Seaweed`, `Celestine`, `Lunara`, `Duskberry`, `Crystal Leaf Seed`, kho báu & tài nguyên), triệt tiêu request 404 crafting thừa trên vật phẩm đơn hàng bằng `craftingIcon(name, strict = false)`, ưu tiên `https://sunflower-land.com/game-assets/...` cho mọi mục có trong `sunnyside.ts` kèm fallback `raw`, bổ sung đầy đủ **76** biểu tượng cá ủ `fish/aged/generated/{aged|prime-aged}-{kebab}.webp`, loại trừ `assets/` trong `.gitignore`, và thêm bộ kiểm thử đối chiếu tự động `tests/assets-verify.test.cjs` (tự `skip` sạch sẽ khi máy không có folder `assets/`).

---

## Technical Context

**Language/Version**: JavaScript (ES2022+, Userscript IIFE đóng gói từ `src/`), Node.js ≥ 18 cho build & unit tests (`*.test.cjs`).  
**Primary Dependencies**: Không thêm thư viện ngoài; sử dụng `node:fs`, `node:path`, `node:test`, `node:assert/strict` cho kiểm thử đối chiếu `assets/`.  
**Storage**: Không thay đổi khóa `localStorage` / `sessionStorage` hay định dạng `parseSettingsBackup`.  
**Testing**: `node scripts/build.js --verify` (`node --check sunflower_land_auto_farmer.js` + toàn bộ `tests/*.test.cjs`, bao gồm `tests/assets-verify.test.cjs`).  
**Target Platform**: Trình duyệt máy tính chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`.  
**Project Type**: Single-file Tampermonkey userscript phát triển theo kiến trúc mô-đun (`src/` → `scripts/build.js` → `sunflower_land_auto_farmer.js`).  
**Performance Goals**: Giảm request 404 thừa trên thẻ đơn hàng về 0; ưu tiên tải ảnh cùng domain `sunflower-land.com/game-assets` khi khả dụng.  
**Constraints**: Bảo toàn 100% ranh giới slice test hiện có (đặc biệt `craftingIcon` tự chứa giữa `function craftingIcon(` và `function formatCraftDuration(`); không chạm mã CAPTCHA solver hay emoji trang trí của panel; giữ `assets/` ở `.gitignore`.  
**Scale/Scope**: Chỉnh sửa mục tiêu tại 4 file `src/` (`game-data.js`, `crafting-box.js`, `delivery.js`, `panel-controls.js`), cập nhật `.gitignore`, tạo mới 1 file test `tests/assets-verify.test.cjs` và đóng gói `v1.5.57`.

---

## Constitution Check

*GATE: Evaluated both Pre-Design (before Phase 0) and Post-Design (after Phase 1).*

| Nguyên tắc | Pre-Design | Post-Design | Đối chiếu & Biện pháp tuân thủ |
|---|---|---|---|
| **I. Mục tiêu & Kiến trúc phát hành** | PASS | PASS | Sửa trực tiếp trên các mô-đun trong `src/`, không thêm file mới vào `MANIFEST`, build & kiểm chứng bằng `node scripts/build.js --verify`; giữ nguyên tiếng Việt có dấu cho UI/log và tiếng Anh gốc cho tên vật phẩm. |
| **II. Giao diện Shadow DOM & Preset nhanh** | PASS | PASS | Không thay đổi cấu trúc Shadow DOM, bảng màu, Event Isolation hay danh sách control cấu hình; không thay đổi emoji trang trí ngoài phạm vi biểu tượng vật phẩm. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | PASS | Không thay đổi hành vi tương tác DOM/Phaser/XState hay vòng đời task công trình. |
| **IV. Chống Phát Hiện & Bảo Vệ Phiên** | PASS | PASS | Không ảnh hưởng jitter, Session Guard hay CAPTCHA solver. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | PASS | PASS | Giữ nguyên toàn bộ storage keys & `parseSettingsBackup`; giảm request ảnh 404 thừa và ưu tiên CDN cùng domain `game-assets` giúp tối ưu hiệu năng hiển thị. |
| **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code** | PASS | PASS | Toàn bộ URL biểu tượng được đối chiếu 100% bằng `tests/assets-verify.test.cjs` đối chiếu `assets/` + `assets/sunnyside.ts` (tự `skip` an toàn nếu không có folder `assets/`), bảo toàn 100% 300 unit test hiện có. |

**Gate Result**: **6/6 PASS** (Pre-Design & Post-Design) — không có vi phạm Hiến pháp.

---

## Project Structure

### Documentation (this feature)

```text
specs/012-sync-asset-icons/
├── spec.md                    # Đặc tả tính năng (/speckit-specify)
├── checklists/
│   └── requirements.md        # Checklist chất lượng spec (16/16 PASS)
├── plan.md                    # Kế hoạch triển khai (/speckit-plan)
├── research.md                # Nghiên cứu đối chiếu assets/ & sunnyside.ts (R1–R6)
├── data-model.md              # Thực thể ánh xạ nguồn URL, cá ủ, slug hạt giống & policy
├── contracts/
│   └── asset-icons.md         # Hợp đồng chi tiết cho 4 hàm icon, test & slice matrix
├── quickstart.md              # Hướng dẫn build, chạy test & xác minh end-to-end
└── tasks.md                   # Danh sách tác vụ (/speckit-tasks — chưa tạo ở bước này)
```

### Source Code (repository root)

```text
.gitignore                         # [EDIT] Thêm assets/ để loại trừ 3,201 ảnh tham chiếu khỏi Git

src/
├── data/
│   └── game-data.js               # [EDIT] Nâng cấp cookingIcon("Fish Oil") ưu tiên game-assets
├── modules/
│   ├── crafting-box.js            # [EDIT] Thêm tham số strict = false cho craftingIcon & map 5 giường sfts/
│   └── delivery.js                # [EDIT] Sửa URL sai, ưu tiên game-assets, 76 cá ủ, craftingIcon(name, true)
└── ui/
    └── panel-controls.js          # [EDIT] Chuẩn hóa khoảng trắng thành _ cho slug hạt giống cây trồng

tests/
└── assets-verify.test.cjs         # [NEW] Kiểm chứng tự động 100% URL ảnh đối chiếu assets/ & sunnyside.ts (auto-skip khi thiếu assets/)
```

**Structure Decision**: Chỉnh sửa trực tiếp, gọn nhẹ trên 4 mô-đun sẵn có (không đổi `MANIFEST`), thêm 1 tệp kiểm thử độc lập `tests/assets-verify.test.cjs` và cập nhật `.gitignore`.

---

## Complexity Tracking

Không có vi phạm Constitution Check nào cần giải trình.
