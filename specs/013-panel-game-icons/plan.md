# Implementation Plan: Thay Toàn Bộ Biểu Tượng Bảng Điều Khiển Bằng Ảnh Gốc Sunflower Land

**Branch**: `013-panel-game-icons` | **Date**: 2026-12-30 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/013-panel-game-icons/spec.md)

## Summary

Tập trung toàn bộ 76 ánh xạ biểu tượng pixel-art đã xác minh từ `assets/sunnyside.ts` (`game-assets` ưu tiên) và `assets/` (`raw`) vào bảng hằng số `PANEL_GAME_ICONS` trong `src/ui/panel-markup.js`, thay toàn bộ emoji tại 8 tab điều hướng, 25+ tiêu đề `<summary>` (xóa dứt điểm ký tự `🪨` bị lỗi ô vuông tại `Đào đá & mua cuốc`), toàn bộ 11 mục Hen House + thức ăn gà, 32 công tắc `optionDescriptions` và 19 ô lưới `priorityIcons` sang `<img class="panel-game-icon">` sắc nét (`image-rendering: pixelated`), gắn fallback lỗi tải ảnh hoàn toàn bằng JS `addEventListener("error")` (100% CSP-safe), giữ nguyên `optionDescriptions` tương thích 100% test cũ, và bổ sung kiểm chứng tự động trong `tests/assets-verify.test.cjs`.

## Technical Context

**Language/Version**: JavaScript (ES2022+, Userscript IIFE), Node.js ≥ 18.  
**Primary Dependencies**: Không thêm thư viện ngoài.  
**Storage**: Không thay đổi.  
**Testing**: `node scripts/build.js --version 1.5.58 --verify`.  
**Target Platform**: Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`.  
**Project Type**: Single-file Tampermonkey userscript đóng gói từ `src/`.  
**Constraints**: Không dùng inline `onerror=` (CSP-safe); bảo toàn 100% test `tests/ui-settings.test.cjs` và mọi slice test khác; giữ nguyên bảng màu & Shadow DOM.

## Constitution Check

| Nguyên tắc | Pre-Design | Post-Design | Đối chiếu |
|---|---|---|---|
| **I. Kiến trúc phát hành** | PASS | PASS | Sửa trực tiếp `src/ui/panel-markup.js`, `src/ui/panel-controls.js`, build & verify qua `node scripts/build.js --verify`. |
| **II. Shadow DOM & UI** | PASS | PASS | Giữ nguyên `#sfl-auto-farmer`, bảng màu, 3 chế độ Gọn/Rộng/Thu gọn, Event Isolation và mọi control ID. |
| **III. Tương tác Game** | PASS | PASS | Không thay đổi tương tác game hay task runner. |
| **IV. Anti-Ban & Session Guard** | PASS | PASS | Không ảnh hưởng jitter, Session Guard hay CAPTCHA solver. |
| **V. State & Hiệu năng** | PASS | PASS | Dùng `loading="lazy"`, ưu tiên cùng domain `game-assets`, không thay đổi storage. |
| **VI. Kiểm thử & Bàn giao** | PASS | PASS | 100% URL trong `PANEL_GAME_ICONS` được xác minh tự động bởi `tests/assets-verify.test.cjs`. |

## Project Structure

- `specs/013-panel-game-icons/`: `spec.md`, `checklists/requirements.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/panel-icons.md`, `quickstart.md`, `tasks.md`.
- `src/ui/panel-markup.js`: `PANEL_GAME_ICONS`, `panelIconHtml`, CSS `.panel-game-icon`, thay emoji `<summary>` & Hen House.
- `src/ui/panel-controls.js`: `createPanelGameIcon`, gắn `error` fallback listener cho `img.panel-game-icon`, cập nhật `panelTabs`, `optionDescriptions` rendering & `priorityIcons` rendering.
- `tests/assets-verify.test.cjs`: thêm test `013-panel-icons` kiểm chứng 100% URL `PANEL_GAME_ICONS`, không còn `🪨` ở `<summary>` và không có inline `onerror=`.
