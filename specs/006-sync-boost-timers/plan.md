# Implementation Plan: Đồng Bộ Tính Toán Thời Gian Hồi Tài Nguyên, Thú & Power Skills Theo Buff NFT / Shrine / Thời Tiết

**Branch**: `006-sync-boost-timers` | **Date**: 2026-12-26 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/006-sync-boost-timers/spec.md)

**Input**: Feature specification from `/specs/006-sync-boost-timers/spec.md`

## Summary

Đồng bộ toàn bộ phép tính cửa sổ tăng tốc và thời điểm sẵn sàng của tài nguyên (Crop, Fruit, Tree, Stone, Flower, Greenhouse, Oil), thú (Chicken, Cow, Sheep, Pig) và điều kiện Power Skills trong `src/` theo mã nguồn hiện hành của `sunflower-land/sunflower-land` (`main`: `collectibleBuilt.ts`, `boostWindows.ts`, `animals.ts`, `skillUsed.ts`, `weather.ts`). Trọng tâm gồm: sửa 5 mốc `BOOST_EXPIRY_MS` bị thiếu và bổ sung các Shrine mới, hỗ trợ `Golden Shrine` gộp chung không stack kép, mở rộng `Weather Flood (0.5×)` cho cả 6 loại tài nguyên, cập nhật `Sun Shower` 1-day (`2×/3×/4×`), phân tách `henAwakeAt` theo loài thú, và đồng bộ cửa sổ boost cho `Petal Blessed`, `Greenhouse Guru`, `Grease Lightning` cùng test hồi quy cho `powerReadyAt`.

## Technical Context

**Language/Version**: JavaScript (ES2022, Tampermonkey Userscript) + Node.js (`node:test`, `node:assert/strict`)
**Primary Dependencies**: Không dùng thư viện ngoài; build ghép nối thuần Node.js qua `scripts/build.js` theo thứ tự cố định `MANIFEST`.
**Storage**: Không thay đổi `localStorage` / `sessionStorage` keys hay định dạng backup settings.
**Testing**: `node scripts/build.js --verify` (chạy `node --check sunflower_land_auto_farmer.js` + toàn bộ `tests/*.test.cjs`).
**Target Platform**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`.
**Project Type**: Single-file userscript build từ thư mục mô-đun `src/`.
**Performance Goals**: Tính toán thuần trên memory snapshot theo từng tick, không cấp phát nặng hay quét lại DOM/Fiber.
**Constraints**: Bảo toàn 100% thứ tự `MANIFEST`, TDZ, và các ranh giới slice trong `tests/boost-windows.test.cjs`, `tests/wait-timers.test.cjs`, `tests/hen-cure.test.cjs`, `tests/hen-feed-mix.test.cjs`, `tests/power-skills.test.cjs`. Không thêm UI checkbox mới.
**Scale/Scope**: 4 file nguồn trong `src/` (`game-bridge.js`, `hen-house.js`, `flowers.js`, `power-skills.js`) và mở rộng các file test tương ứng trong `tests/`.

## Constitution Check

*GATE: Checked pre-research and re-checked post-design.*

- **I. Mục tiêu & Kiến trúc phát hành**: PASS — Chỉ chỉnh sửa trong `src/`, không thêm file mới vào `MANIFEST`, đóng gói & kiểm chứng bằng `node scripts/build.js --verify`. Không đổi ngôn ngữ UI/log tiếng Việt.
- **II. Giao diện Shadow DOM & Preset nhanh**: PASS — Không thay đổi DOM/CSS/UI panel hay định dạng JSON preset/backup.
- **III. Tương tác Game (XState / Phaser / DOM) & Chuẩn hóa Task**: PASS — Đọc trực tiếp từ state chuẩn của game (`collectibles`, `boostHistory`, `weather.forecast`, `calendar`, `bumpkin`, `baseDurationMs`); đồng bộ công thức thời gian với mã nguồn game thay vì tự đoán sai.
- **IV. Chống Phát Hiện Hành Vi & Bảo Vệ Phiên**: PASS — Giảm spam click sớm khi Flood hoặc khi tài nguyên chưa sẵn sàng; không ảnh hưởng jitter hay session guard.
- **V. Quản lý State, Lưu trữ & Hiệu năng**: PASS — Không đổi storage keys, không tăng số lần quét DOM/Fiber, hàm thuần nhẹ.
- **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code từ AI**: PASS — Toàn bộ mốc thời hạn, hệ số và công thức đã được đối chiếu trực tiếp từ `sunflower-land/sunflower-land` `main` (không có hằng số `UNVERIFIED`), bổ sung đầy đủ unit tests trong `tests/*.test.cjs`.

## Project Structure

### Documentation (this feature)

```text
specs/006-sync-boost-timers/
├── plan.md              # Kế hoạch triển khai này
├── research.md          # Đối chiếu chi tiết với mã nguồn Sunflower Land (main)
├── data-model.md        # Bảng thời hạn, cửa sổ boost theo hoạt động và cooldown Power Skills
├── quickstart.md        # Hướng dẫn chạy build & verify
├── contracts/
│   └── boost-timers.md  # Hợp đồng hàm nội bộ & bảo toàn slice boundary
└── tasks.md             # Sinh bởi /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── core/
│   └── game-bridge.js       # BOOST_EXPIRY_MS, GOLDEN_SHRINE_BUFFS, goldenShrinePeriods, weatherFloodWindows, collectBoostWindows, phaserCropWindows, phaserFruitStage, phaserTreeReadyAt, phaserStoneReadyAt
└── modules/
    ├── hen-house.js         # henAwakeAt (theo loài + Golden Shrine), henHasActiveBantamShrine (+ Golden Shrine)
    ├── flowers.js           # flowerHarvestChoice (+ weatherFloodWindows)
    └── power-skills.js      # Petal Blessed, Greenhouse Guru, Grease Lightning (+ kiểm chứng powerReadyAt)

tests/
├── boost-windows.test.cjs   # Test BOOST_EXPIRY_MS, Golden Shrine, Weather Flood (6 loại), Sun Shower 1-day/multi-day
├── wait-timers.test.cjs     # Test henAwakeAt (Chicken/Cow/Sheep/Pig + Golden Shrine) & powerReadyAt (8 skills × 3 ranks + wearables)
├── hen-feed-mix.test.cjs    # Test Golden Shrine giảm 5% thức ăn gà qua henHasActiveBantamShrine
└── power-skills.test.cjs    # Test Petal Blessed, Greenhouse Guru, Grease Lightning với boost windows
```

**Structure Decision**: Giữ nguyên kiến trúc mô-đun hiện có trong `src/` và `tests/`, không tạo file mới trong `src/` để bảo toàn tuyệt đối `MANIFEST` và các mốc `source.indexOf(...)` trong toàn bộ bộ test.

## Complexity Tracking

Không có vi phạm Hiến pháp nào cần giải trình.
