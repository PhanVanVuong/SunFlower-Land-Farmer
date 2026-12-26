# Implementation Plan: Sửa Lỗi Lặp Mở Bulk Mixer Do Tính Sai Khẩu Phần & Sức Chứa Gà

**Branch**: `005-fix-hen-bulk-loop` | **Date**: 2026-12-26 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/005-fix-hen-bulk-loop/spec.md)
**Input**: Feature specification from `specs/005-fix-hen-bulk-loop/spec.md`

## Summary

Sửa triệt để lỗi bot lặp mở/đóng tab **Bulk Mixer** khi game báo `"All requests covered"` bằng 3 cập nhật tập trung trong `src/modules/hen-house.js`:
1. Thêm `henSkillLevel`, `henFeedUnitCost(game, animal, now)` tính đủ toàn bộ NFT, Shrine tạm thời còn hạn, Feed Buff và 6 Bumpkin Skills rank 1–3; đổi kiểm tra kho ở nhánh Phaser sang so sánh theo khẩu phần thực tế của 1 lượt ăn (`owned + 1e-9 >= unitCost`).
2. Thêm cờ `task.bulkCovered` trong `henTask`: khi `Bulk Mixer` báo `"All requests covered"` hoặc `"Free feeding active"`, đánh dấu món đó đã đủ để sau khi đóng modal bot cho gà ăn thẳng luôn và reset cờ sau khi xác nhận ăn xong.
3. Thêm `henFeedableIds(game)` dùng `henCapacity(game)` và khóa gà cũ nhất theo `createdAt` khớp hoàn toàn `getOverCapacityAnimalIds` của game.

## Technical Context

**Language/Version**: JavaScript (ES2020+, Browser Userscript + Node.js `node:test`)
**Primary Dependencies**: Không thêm thư viện ngoài; chỉ sửa `src/modules/hen-house.js` và mở rộng `tests/hen-feed-mix.test.cjs`
**Storage**: Không thay đổi (`localStorage` / `sessionStorage` giữ nguyên 100%)
**Testing**: `node scripts/build.js --version 1.5.50 --verify`
**Target Platform**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`
**Project Type**: Single-file Tampermonkey Userscript build từ `src/` qua `scripts/build.js`
**Performance Goals**: Loại bỏ 100% các lần mở/đóng máy trộn thừa khi kho đã đủ khẩu phần sau buff/skill; các hàm tính toán thuần O(1)/O(N) không quét thêm DOM/Fiber.
**Constraints**: Giữ nguyên ranh giới slice test của `tests/hen-feed-mix.test.cjs` (`function henFeedShortfall(` -> `function tickHen(startGame`), giữ nguyên giao diện bảng điều khiển.
**Scale/Scope**: 1 file nguồn (`src/modules/hen-house.js`) + 1 file test (`tests/hen-feed-mix.test.cjs`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Mục tiêu & Kiến trúc phát hành**: PASS — Sửa trực tiếp `src/modules/hen-house.js`, giữ nguyên `MANIFEST`, build & kiểm thử qua `node scripts/build.js --version 1.5.50 --verify`, log tiếng Việt có dấu.
- **II. Giao diện Shadow DOM & Preset nhanh**: PASS — Không thay đổi UI/Shadow DOM/preset.
- **III. Tương tác Game (XState / Phaser / DOM) & Chuẩn hóa Task**: PASS — Đọc trực tiếp `game.collectibles`, `game.bumpkin.skills`, `animal.feedBuff`, `game.inventory` từ XState snapshot; tin nguồn chuẩn của game khi `Bulk Mixer` báo `"All requests covered"`.
- **IV. Chống Phát Hiện Hành Vi & Bảo Vệ Phiên**: PASS — Loại bỏ hành vi mở/đóng máy trộn lặp bất thường.
- **V. Quản lý State, Lưu trữ & Hiệu năng**: PASS — `task.bulkCovered` sống trong `henTask` và được dọn sạch cùng `henTask = null` trong `stop()`.
- **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code từ AI**: PASS — Mọi hằng số hệ số đã đối chiếu trực tiếp từ mã nguồn game nhánh `main` (không có mục `UNVERIFIED`), kèm unit test đầy đủ trong `tests/hen-feed-mix.test.cjs`.

*Post-Design Re-check*: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/005-fix-hen-bulk-loop/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/
│   └── requirements.md
└── contracts/
    └── hen-feed-cost.md
```

### Source Code (repository root)

```text
src/
└── modules/
    └── hen-house.js          # Thêm henSkillLevel, henFeedUnitCost, henFeedableIds; cập nhật tickHenMix & tickHen

tests/
└── hen-feed-mix.test.cjs     # Bổ sung unit test cho buff/skill, thoát vòng lặp All requests covered và sức chứa

sunflower_land_auto_farmer.js # File phát hành build bởi `node scripts/build.js --version 1.5.50 --verify`
```

**Structure Decision**: Đặt `henSkillLevel`, `henFeedUnitCost` và `henFeedableIds` ngay sau `henFeedShortfall` trong `src/modules/hen-house.js` để nằm trọn trong vùng slice của `tests/hen-feed-mix.test.cjs` và tái sử dụng được ở cả `tickHen` lẫn unit test.

## Complexity Tracking

Không có vi phạm Hiến pháp; không cần giải trình ngoại lệ.
