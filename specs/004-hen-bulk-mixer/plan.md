# Implementation Plan: Trộn Thức Ăn Gà Nhanh Bằng Bulk Mixer

**Branch**: `004-hen-bulk-mixer` | **Date**: 2026-12-26 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/004-hen-bulk-mixer/spec.md)
**Input**: Feature specification from `specs/004-hen-bulk-mixer/spec.md`

## Summary

Nâng cấp máy trạng thái `tickHenMix` trong `src/modules/hen-house.js` để mặc định sử dụng thẻ **Bulk Mixer** của Feeder Machine nhằm trộn toàn bộ thức ăn gà còn thiếu cho cả chuồng trong một lần mở máy thay vì trộn lẻ `Mix 1`/`Mix 10` cho từng con gà. Máy trạng thái tự động lọc bỏ các món bị tắt trên bảng điều khiển (`#hen-food-*`, `#hen-cure`), giải xung đột nguyên liệu dùng chung bằng cách ưu tiên giữ món con gà đang chờ, tự bấm tiếp nhiều đợt nếu vượt trần `MAX_BULK_MIX_AMOUNT`, và tự động fallback về thẻ `Food` (`Mix 1`/`Mix 10`) khi thiếu nguyên liệu một phần hoặc không có thẻ `Bulk Mixer`. Không thêm tùy chọn UI mới.

## Technical Context

**Language/Version**: JavaScript (ES2020+, Browser Userscript + Node.js built-in test runner `node:test`)
**Primary Dependencies**: Không thêm thư viện ngoài; tái sử dụng helper sẵn có trong userscript (`powerButton`, `compostClick`, `henDialogFibers`, `henCloseMixerDialog`, `henInterval`, `uiEl`, `log`, `stop`)
**Storage**: Không thay đổi (`localStorage` / `sessionStorage` giữ nguyên 100%)
**Testing**: `node scripts/build.js --verify` (`node --check` + `node --test tests/*.test.cjs`)
**Target Platform**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`
**Project Type**: Single-file Tampermonkey Userscript build từ modular `src/` qua `scripts/build.js`
**Performance Goals**: Giảm số lần mở/đóng Feeder Machine khi nhiều gà thiếu ăn từ `N` lần xuống tối đa `1` lần trong mỗi lượt Hen House; không tăng chi phí quét DOM/Fiber ngoài lúc modal Feeder mở.
**Constraints**: Bảo toàn ranh giới slice test của `tests/hen-feed-mix.test.cjs` (`function henFeedShortfall(` -> `function tickHen(startGame`), giữ nguyên tiếng Việt có dấu cho log/status, tương thích CAPTCHA & timeout 20s.
**Scale/Scope**: Sửa tập trung vào 1 file mã nguồn (`src/modules/hen-house.js`) và mở rộng 1 file unit test (`tests/hen-feed-mix.test.cjs`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Mục tiêu & Kiến trúc phát hành**: PASS — Chỉ sửa trực tiếp `src/modules/hen-house.js`, không thêm file mới (không làm lệch `MANIFEST` hay TDZ), build & verify qua `node scripts/build.js --verify`, toàn bộ log/status dùng tiếng Việt có dấu và giữ nguyên tên món/nút tiếng Anh (`Bulk Mixer`, `Bulk Mix`, `Food`, `Kernel Blend`, `Barn Delight`).
- **II. Giao diện Shadow DOM & Preset nhanh**: PASS — Không thay đổi Shadow DOM, không thêm control UI mới, bảo toàn 100% preset và sao lưu JSON.
- **III. Tương tác Game (XState / Phaser / DOM) & Chuẩn hóa Task**: PASS — Đọc kho từ `game.inventory` (XState snapshot), thao tác DOM qua `powerButton` + `compostClick` (kiểm tra `visible` & `hitPoint`), tuân thủ vòng đời `open -> bulk-tab -> bulk-prepare -> bulk-verify -> close` (và fallback `food-tab -> select -> mix -> verify -> close`), đóng băng timer khi gặp CAPTCHA và phục hồi sạch khi quá hạn 20s.
- **IV. Chống Phát Hiện Hành Vi & Bảo Vệ Phiên**: PASS — Tôn trọng nhịp `henInterval()` (đã có humanize jitter) giữa các bước thao tác DOM và giữ nguyên cơ chế dừng/phục hồi an toàn.
- **V. Quản lý State, Lưu trữ & Hiệu năng**: PASS — Không đổi storage keys, không quét DOM ngoài lúc modal Feeder đang mở, toàn bộ state tạm nằm trong `henTask.mix` và tự giải phóng sạch trong `stop()`.
- **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code từ AI**: PASS — Toàn bộ selector/attribute/i18n đã kiểm chứng trực tiếp từ mã nguồn `sunflower-land/sunflower-land` nhánh `main` (không có khối `UNVERIFIED`), kèm bộ unit test hồi quy đầy đủ trong `tests/hen-feed-mix.test.cjs`.

*Post-Design Re-check*: PASS (không phát sinh ngoại lệ hay vi phạm Hiến pháp sau khi hoàn tất `research.md`, `data-model.md`, `contracts/bulk-mixer-dom.md`).

## Project Structure

### Documentation (this feature)

```text
specs/004-hen-bulk-mixer/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/
│   └── requirements.md
└── contracts/
    └── bulk-mixer-dom.md
```

### Source Code (repository root)

```text
src/
└── modules/
    └── hen-house.js          # Cập nhật helper Bulk Mixer + mở rộng máy trạng thái tickHenMix

tests/
└── hen-feed-mix.test.cjs     # Bổ sung unit test cho Bulk Mixer, lọc món, xung đột nguyên liệu, fallback, capped, CAPTCHA/timeout

sunflower_land_auto_farmer.js # File phát hành tự động sinh bởi `node scripts/build.js --verify`
```

**Structure Decision**: Mọi logic Bulk Mixer thuộc phạm vi máy trạng thái `tickHenMix` nên đặt trực tiếp trong `src/modules/hen-house.js` (giữa `henFeedShortfall` và `tickHen`) để giữ nguyên thứ tự `MANIFEST`, tránh thêm biến toàn cục và giúp `tests/hen-feed-mix.test.cjs` kiểm thử trực tiếp qua cùng cơ chế slice.

## Complexity Tracking

Không có vi phạm Hiến pháp; không cần giải trình ngoại lệ.
