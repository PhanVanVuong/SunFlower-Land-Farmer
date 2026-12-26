# Implementation Plan: Tính Chuẩn Tổng Thức Ăn Cả Lượt Cho Gà Ăn & Phục Hồi An Toàn Khi Thiếu Thức Ăn

**Branch**: `008-fix-hen-batch-feed` | **Date**: 2026-12-26 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/008-fix-hen-batch-feed/spec.md)

**Input**: Feature specification from `/specs/008-fix-hen-batch-feed/spec.md`

## Summary

Khắc phục triệt để lỗi `Player does not have enough Hay` (và mọi loại thức ăn gà khác) khi cho gà ăn trên Phaser bằng 2 lớp bảo vệ trong `src/modules/hen-house.js`: (1) tính chính xác tổng chi phí cả batch cho 1 cú bấm (`henFeedBatchCost = henFeedUnitCost × henFeedBatchSize`) khớp `getFeedBatchSize` / `handleFoodXP` / `getXpUntilReady` trong `feedAnimal.ts` & `animals.ts` (đủ `60/80 XP`, `Chonky Feed` XP, `Pig Onesie`, `Mud`, chu kỳ Lv15 `320 XP`), và (2) bọc `try/catch` an toàn quanh `bridge.dispatch({ type: "animal.fed", ... })` để hủy `task.pending` ngay, không crash `tick()`, tự fallback mở máy trộn 1 lần rồi bỏ qua sạch nếu vẫn thiếu.

## Technical Context

**Language/Version**: JavaScript (ES2022, Tampermonkey Userscript) + Node.js (`node:test`, `node:assert/strict`)
**Primary Dependencies**: Không dùng thư viện ngoài; build ghép nối thuần Node.js qua `scripts/build.js` theo thứ tự cố định `MANIFEST`.
**Storage**: Không thay đổi `localStorage` / `sessionStorage` keys hay định dạng backup settings.
**Testing**: `node scripts/build.js --verify` (`node --check sunflower_land_auto_farmer.js` + toàn bộ `tests/*.test.cjs`).
**Target Platform**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`.
**Project Type**: Single-file userscript build từ thư mục mô-đun `src/`.
**Performance Goals**: Phép tính số học thuần trên snapshot, không quét lại DOM/Fiber.
**Constraints**: Đặt `henXpUntilReady`, `henFeedBatchSize`, `henFeedBatchCost` ngay sau `henFeedUnitCost` trong slice `henFeedShortfall .. tickHen` để bảo toàn ranh giới `tests/hen-feed-mix.test.cjs` và không phụ thuộc `CHICKEN_LEVEL_XP` ngoài slice. Không thêm UI checkbox mới.
**Scale/Scope**: 1 file nguồn (`src/modules/hen-house.js`) và 1 file test (`tests/hen-feed-mix.test.cjs`).

## Constitution Check

*GATE: Checked pre-research and re-checked post-design.*

- **I. Mục tiêu & Kiến trúc phát hành**: PASS — Chỉ chỉnh sửa trong `src/modules/hen-house.js`, không thay đổi `MANIFEST`, log lỗi/fallback bằng tiếng Việt có dấu, build & verify qua `node scripts/build.js --verify`.
- **II. Giao diện Shadow DOM & Preset nhanh**: PASS — Không thêm control UI mới, không đổi CSS/Shadow DOM hay backup JSON.
- **III. Tương tác Game (XState / Phaser / DOM) & Chuẩn hóa Task**: PASS — Khớp 100% công thức `feedAnimal.ts` của game và bảo toàn vòng đời task sạch (không để `task.pending` treo khi dispatch từ chối).
- **IV. Chống Phát Hiện Hành Vi & Bảo Vệ Phiên**: PASS — Ngăn crash `tick()` lặp lại và ngăn gửi `animal.fed` thất bại liên tiếp.
- **V. Quản lý State, Lưu trữ & Hiệu năng**: PASS — `task.mixFallbackIds` nằm trong `henTask`, tự dọn sạch khi `henTask = null` trong `stop()`.
- **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code từ AI**: PASS — Công thức đối chiếu trực tiếp `feedAnimal.ts` & `animals.ts` trên `main`, không có giá trị `UNVERIFIED`, bổ sung đầy đủ unit test hồi quy.

## Project Structure

### Documentation (this feature)

```text
specs/008-fix-hen-batch-feed/
├── plan.md                        # Kế hoạch triển khai này
├── research.md                    # 4 quyết định đối chiếu feedAnimal.ts & animals.ts
├── data-model.md                  # Thực thể ChickenFeedBatch & FeedMixFallbackState
├── quickstart.md                  # Lệnh test & verify v1.5.53
├── contracts/
│   └── hen-batch-feed.md          # Hợp đồng hàm & nhánh try/catch fallback
└── tasks.md                       # Sinh bởi /speckit-tasks
```

### Source Code (repository root)

```text
src/
└── modules/
    └── hen-house.js               # henXpUntilReady, henFeedBatchSize, henFeedBatchCost, tickHen Phaser batch check & try/catch fallback

tests/
└── hen-feed-mix.test.cjs          # Cập nhật mock 005-US1 (experience: 1620) + thêm test 008-US1 & 008-US2
```

**Structure Decision**: Giữ nguyên cấu trúc mô-đun hiện có, không tạo file mới trong `src/`.

## Complexity Tracking

Không có vi phạm Hiến pháp nào cần giải trình.
