# Implementation Plan: Sửa Lỗi Kẹt Trộn Thức Ăn Trong Hen House

**Branch**: `002-fix-hen-feed-mixer` | **Date**: 2026-12-23 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/002-fix-hen-feed-mixer/spec.md)

**Input**: Feature specification from `specs/002-fix-hen-feed-mixer/spec.md`

## Summary

Khắc phục triệt để lỗi kẹt khi trộn thức ăn trong Hen House (`src/modules/hen-house.js`) bằng 3 thay đổi có chủ đích: (1) thu thập React Fiber trực tiếp từ cây `dialog` portal (kèm fallback DOM khi món đã chọn sẵn + có nút `Mix 1`) để tìm đúng ô thức ăn và công thức, (2) đóng sạch modal máy trộn (`workbenchCloseButton || powerCloseButton` + `gameBridge(nodes)?.animalHouseModal?.set?.(null)`) và không ghi sai kiểu vào `henBlockedMeals` khi timeout 20s, và (3) thêm cơ chế tự gỡ deadlock sau 10s trong `tickHen` nếu hộp thoại không phải CAPTCHA vẫn tồn đọng khi `auto-recover` đang bật.

## Technical Context

**Language/Version**: JavaScript (ES2022+, Tampermonkey Userscript; Node.js thuần cho build & unit test)  
**Primary Dependencies**: Không phụ thuộc thư viện ngoài; tích hợp React Fiber (`__reactFiber$`), Phaser Bridge (`gameBridge`), `node:test` + `node:assert/strict`  
**Storage**: Không thay đổi storage  
**Testing**: `node scripts/build.js --verify` (`node --check` + `node --test tests/*.test.cjs`)  
**Target Platform**: Trình duyệt web chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`  
**Project Type**: Single-file Userscript phát hành từ kiến trúc mô-đun `src/` ghép bởi `scripts/build.js`  
**Performance Goals**: Duyệt fiber trong `dialog` có giới hạn ngưỡng (tối đa 4000 node) để không gây giật tick  
**Constraints**: Bảo toàn ranh giới slice của `tests/hen-feed-mix.test.cjs` (`function henFeedShortfall(` → `function tickHen(startGame`) và toàn bộ các test khác; không đụng vào hộp thoại CAPTCHA  
**Scale/Scope**: Sửa có chủ đích trong 1 file nguồn (`src/modules/hen-house.js`) và mở rộng unit test trong `tests/hen-feed-mix.test.cjs`

## Constitution Check

*GATE: Checked before Phase 0 and re-checked after Phase 1 design.*

| Principle | Status | Compliance Details |
|---|---|---|
| **I. Mục tiêu & Kiến trúc phát hành** | PASS | Sửa trực tiếp trong `src/modules/hen-house.js`, không thêm file ngoài `MANIFEST`, build & verify bằng `node scripts/build.js --verify`, toàn bộ log/status bằng tiếng Việt có dấu. |
| **II. Giao diện Shadow DOM & Preset nhanh** | PASS | Không thay đổi UI panel hay CSS. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | Đọc công thức từ React Fiber trong `dialog` portal; tương thích song song DOM (`workbenchCloseButton` / `powerCloseButton` / `compostClick`) và Phaser (`gameBridge(nodes)?.animalHouseModal?.set?.(null)`); tuân thủ vòng đời `open -> select -> mix -> verify -> close`, giữ nguyên `captchaInterrupted` và không bấm khi `snapshot.blocked`. |
| **IV. Anti-Ban & Session Guard** | PASS | Giữ nguyên `henInterval()` và cơ chế dừng an toàn khi `auto-recover` tắt hoặc gặp CAPTCHA. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | PASS | Không thêm storage key; giới hạn duyệt fiber dialog ≤ 4000 node; giữ sạch kiểu dữ liệu của `henBlockedMeals` và `stop()` cleanup hiện có. |
| **VI. Tiêu chuẩn Kiểm thử & Bàn giao** | PASS | Bổ sung unit test hồi quy đầy đủ trong `tests/hen-feed-mix.test.cjs` và vượt qua `node scripts/build.js --verify`. |

## Project Structure

### Documentation (this feature)

```text
specs/002-fix-hen-feed-mixer/
├── plan.md              # Tài liệu này (/speckit-plan)
├── research.md          # Phase 0: phân tích log/ảnh chụp & quyết định kỹ thuật
├── data-model.md        # Phase 1: mô hình FeedMixSession, BlockedMealEntry, HenHouseDialogGuard
├── quickstart.md        # Phase 1: kịch bản kiểm thử nhanh
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
└── modules/
    └── hen-house.js     # Sửa henDialogFibers, tickHenMix (select/mix/timeout/close), và deadlock guard trong tickHen

tests/
└── hen-feed-mix.test.cjs # Bổ sung unit test cho portal fiber, pre-selected fallback, timeout close & deadlock guard
```

**Structure Decision**: Sửa tập trung đúng trong `src/modules/hen-house.js` và `tests/hen-feed-mix.test.cjs` theo đúng nguyên tắc tối thiểu, không ảnh hưởng các mô-đun khác.

## Complexity Tracking

Không có vi phạm Hiến pháp dự án nào cần giải trình.
