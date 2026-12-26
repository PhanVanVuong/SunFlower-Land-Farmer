# Implementation Plan: Tính Toán Lại Thời Gian Chăm Gà & Đồng Bộ Lịch Vào Hen House

**Branch**: `007-fix-hen-care-schedule` | **Date**: 2026-12-26 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/007-fix-hen-care-schedule/spec.md)

**Input**: Feature specification from `/specs/007-fix-hen-care-schedule/spec.md`

## Summary

Chuẩn hóa toàn bộ phép tính thời gian ngủ/chăm gà (`henAwakeAt`, `henCareAt`), đồng bộ 100% điều kiện lập lịch `henSchedule` với luồng thao tác `tickHen` (DOM & Phaser) theo mã nguồn `sunflower-land/sunflower-land` (`main`: `loveAnimal.ts`, `animals.ts`, `claimProduce.ts`, `feedAnimal.ts`, `feedAllAnimals.ts`, `SleepingAnimalModal.tsx`), tách riêng cooldown bảo vệ thoát chuồng (`tickHen._cooldownUntil`) khỏi lịch hẹn để hết trễ 60s sau lượt làm sạch, và nâng cấp chuỗi `#hen-timing-status` hiển thị rõ loại mốc ("Chăm"/"Thức") kèm thời gian đếm ngược.

## Technical Context

**Language/Version**: JavaScript (ES2022, Tampermonkey Userscript) + Node.js (`node:test`, `node:assert/strict`)
**Primary Dependencies**: Không dùng thư viện ngoài; build ghép nối thuần Node.js qua `scripts/build.js` theo thứ tự cố định `MANIFEST`.
**Storage**: Không thêm hoặc sửa `localStorage` / `sessionStorage` keys hay định dạng backup settings.
**Testing**: `node scripts/build.js --verify` (`node --check sunflower_land_auto_farmer.js` + toàn bộ `tests/*.test.cjs`).
**Target Platform**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`.
**Project Type**: Single-file userscript build từ thư mục mô-đun `src/`.
**Performance Goals**: Hàm thuần nhẹ trên snapshot mỗi tick, không tăng số lần quét DOM/Fiber.
**Constraints**: Bảo toàn tuyệt đối ranh giới slice trong `tests/wait-timers.test.cjs`, `tests/hen-cure.test.cjs`, `tests/hen-feed-mix.test.cjs` (không di chuyển `henFeedableIds` ra khỏi `henFeedShortfall .. tickHen`, không thêm biến global chưa khai báo trong `tickHen`, tương thích ngược với mock tối giản không chứa `hen-food-*`).
**Scale/Scope**: 2 file nguồn trong `src/` (`src/modules/hen-house.js`, `src/core/runtime.js`) và mở rộng 3 file test (`tests/wait-timers.test.cjs`, `tests/hen-cure.test.cjs`, `tests/hen-feed-mix.test.cjs`).

## Constitution Check

*GATE: Checked pre-research and re-checked post-design.*

- **I. Mục tiêu & Kiến trúc phát hành**: PASS — Chỉ chỉnh sửa trực tiếp trong `src/`, không thêm file mới vào `MANIFEST`, đóng gói & kiểm chứng bằng `node scripts/build.js --verify`. Toàn bộ thông báo `#hen-timing-status` dùng tiếng Việt có dấu.
- **II. Giao diện Shadow DOM & Preset nhanh**: PASS — Không thêm control mới, không đổi CSS/Shadow DOM hay định dạng JSON preset/backup.
- **III. Tương tác Game (XState / Phaser / DOM) & Chuẩn hóa Task**: PASS — Đọc trực tiếp từ state game và đồng bộ 100% điều kiện giữa `henSchedule`, nhánh DOM và nhánh Phaser của `tickHen`.
- **IV. Chống Phát Hiện Hành Vi & Bảo Vệ Phiên**: PASS — Triệt tiêu vòng lặp vào/ra Hen House vô ích mỗi 60s khi có Gold Egg / quá sức chứa / tắt thức ăn / `reward.items`, đồng thời giữ nghỉ bảo vệ 60s khi còn mục bị bỏ qua.
- **V. Quản lý State, Lưu trữ & Hiệu năng**: PASS — Giải phóng `tickHen._cooldownUntil` và `nextHenCheck` sạch sẽ trong `stop()` (`src/core/runtime.js`); không thay đổi storage keys.
- **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code từ AI**: PASS — Toàn bộ công thức đã kiểm chứng trực tiếp từ `sunflower-land/sunflower-land` `main` (không có hằng số `UNVERIFIED`), bổ sung đầy đủ unit test hồi quy trong `tests/*.test.cjs`.

## Project Structure

### Documentation (this feature)

```text
specs/007-fix-hen-care-schedule/
├── plan.md                        # Kế hoạch triển khai này
├── research.md                    # 6 quyết định kỹ thuật đối chiếu upstream SFL
├── data-model.md                  # Thực thể AnimalSleepCycle, HenScheduleResult, HenExitCooldown
├── quickstart.md                  # Lệnh kiểm thử mục tiêu & verify toàn bộ
├── contracts/
│   └── hen-care-schedule.md       # Hợp đồng hàm nội bộ & bảo toàn ranh giới slice
└── tasks.md                       # Sinh bởi /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── core/
│   └── runtime.js                 # Reset tickHen._cooldownUntil và nextHenCheck trong stop()
└── modules/
    └── hen-house.js               # henAwakeAt, henCareAt, henHasGoldEgg, henCureCost, henFavFood, henFormatCountdown, henSchedule, tickHen

tests/
├── wait-timers.test.cjs           # Test henAwakeAt fallback + Shrine, henCareAt khi state==='ready', #hen-timing-status format
├── hen-cure.test.cjs              # Test Oracle Syringe/Medic Apron, sleeping sick Bounty, tickHen._cooldownUntil clean vs skipped exit
└── hen-feed-mix.test.cjs          # Test Gold Egg anti-loop, over-capacity, food toggles, reward.items parity
```

**Structure Decision**: Giữ nguyên kiến trúc mô-đun hiện có trong `src/` và `tests/`, không tạo file mới trong `src/` để bảo toàn tuyệt đối `MANIFEST` và các mốc `source.indexOf(...)`.

## Complexity Tracking

Không có vi phạm Hiến pháp nào cần giải trình.
