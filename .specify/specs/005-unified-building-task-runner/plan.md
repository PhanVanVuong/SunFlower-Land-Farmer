# Implementation Plan: Chuẩn hóa Khung Máy Trạng Thái Công Trình (`005-unified-building-task-runner`)

**Branch**: `005-unified-building-task-runner` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `.specify/specs/005-unified-building-task-runner/spec.md`

## Summary

Xây dựng bộ hàm thuần **Unified Building Task Runner** tại cuối `src/core/helpers.js` (giữ nguyên 24 mô-đun `MANIFEST`) để chuẩn hóa vòng đời `open -> select -> act -> verify -> close`, đóng băng timeout khi CAPTCHA xen ngang, so sánh snapshot trước–sau, và tách rõ 2 nhánh tự phục hồi quá hạn (`recover` vs `recover-keep-pending` defer 30s, hoặc `stop()` khi tắt tự phục hồi), rồi áp dụng thống nhất cho 4 tác vụ DOM hay kẹt nhất (`saltTask`, `compostTask`, `cookingTask`, `seedBuyTask`) cùng `pauseTaskTimers` trong `src/core/loop.js`, phát hành bản `v1.5.43`.

## Technical Context

**Language/Version**: JavaScript (ES2022+, strict mode IIFE) chạy trên trình duyệt; Node.js `v24.20.0` cho build & test (`node:test`, `node:assert/strict`).

**Primary Dependencies**: Zero runtime dependencies; đóng gói bằng script thuần Node `scripts/build.js`.

**Storage**: Giữ nguyên `localStorage` (`sfl-auto-farmer-settings-v1`, `sfl-auto-farmer-panel-position`, `sfl-auto-farmer-running`, `sfl-auto-farmer-cook-*`) và `sessionStorage` (`sfl-auto-farmer-error-refresh-history`).

**Testing**: `node --test tests/*.test.cjs` và `node --check sunflower_land_auto_farmer.js` qua `node scripts/build.js --version 1.5.43 --verify`.

**Target Platform**: Tampermonkey / Greasemonkey trên `https://sunflower-land.com/*`.

**Project Type**: Single-file Userscript phát triển theo 24 mô-đun trong `src/`.

**Performance Goals**: Không tăng số lần quét DOM/Fiber trong 1 tick; các hàm helper thuần có chi phí `O(1)`.

**Constraints**:
- Giữ nguyên thứ tự 24 file trong `MANIFEST` (`scripts/build.js`).
- Không phá vỡ mốc slice `formatLogTime`..`SUPPORTED_POWER_SKILLS` và `humanizeDelay`..`SUPPORTED_POWER_SKILLS`.
- Bảo toàn 100% cơ chế chống nấu lặp (`plan.pending`) của `cookingTask`, ưu tiên 2 tab Aging/Spice của `saltTask`, và bảo vệ chi tiêu Coin của `seedBuyTask`.

**Scale/Scope**: Chỉnh sửa 5 file trong `src/` + tạo `tests/building-task-runner.test.cjs` + cập nhật harness ở 3 file test module (`tests/cooking.test.cjs`, `tests/salt-aging.test.cjs`, `tests/seed-buy-queue.test.cjs`), đóng gói `sunflower_land_auto_farmer.js` bản `v1.5.43`.

## Constitution Check

*GATE: Checked before Phase 0 and re-checked post-Phase 1 design.*

| Nguyên tắc | Trạng thái | Đối chiếu |
|------------|------------|-----------|
| **I. Kiến trúc phát hành & Ngôn ngữ** | PASS | Sửa trực tiếp trong `src/`, giữ nguyên 24 file `MANIFEST`, đóng gói qua `node scripts/build.js --version 1.5.43 --verify`; log/thông báo tiếng Việt có dấu. |
| **II. Shadow DOM & Thiết kế UI** | PASS | Không thay đổi cấu trúc Shadow DOM, CSS hay bảng màu chuẩn. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | Triển khai trực tiếp yêu cầu Unified Building Task Runner của Hiến pháp Mục III: vòng đời chuẩn, snapshot trước–sau, đóng băng timeout khi CAPTCHA (`captchaInterrupted`), auto-recover quá hạn 15–20s (18s mặc định) kèm chống gửi lặp. |
| **IV. Anti-Ban & Session Guard** | PASS | Giữ nguyên Humanize Jitter, Scheduled Break và CAPTCHA Failure Guard; đóng băng timeout khi CAPTCHA tránh dừng giả. |
| **V. State, Lưu trữ & Hiệu năng** | PASS | Không đổi storage keys, giữ nguyên `stop()` cleanup, không thêm DOM scan mới. |
| **VI. Kiểm thử & Bàn giao Code** | PASS | Toàn bộ 6 hàm điều khiển vòng đời viết dạng hàm thuần có unit test độc lập (`tests/building-task-runner.test.cjs`); 0 hằng số `UNVERIFIED`. |

*Ghi chú ngoại lệ đã duyệt từ Spec 001*: Giữ `@grant GM_xmlhttpRequest`, `@grant unsafeWindow`, `@connect sfl.world` trong `src/meta.js`.

## Project Structure

### Documentation (this feature)

```text
.specify/specs/005-unified-building-task-runner/
├── spec.md              # Đặc tả yêu cầu (đã hoàn tất)
├── plan.md              # Kế hoạch triển khai (file này)
├── research.md          # Phase 0: quyết định kỹ thuật & bảo vệ chống gửi lặp
├── data-model.md        # Phase 1: cấu trúc Building Task State & Timeout Decision
├── quickstart.md        # Phase 1: hướng dẫn build, test & smoke check
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (files touched in repository)

```text
src/
├── core/
│   ├── helpers.js              # Thêm 6 hàm thuần Unified Building Task Runner ở cuối file
│   └── loop.js                 # Đồng bộ pauseTaskTimers() dùng taskGuardCaptcha()
└── modules/
    ├── salt-and-compost.js     # Áp dụng helper chuẩn cho saltTask & compostTask (CAPTCHA, snapshot, defer 30s)
    ├── cooking.js              # Áp dụng helper chuẩn cho cookingTask (giữ plan.pending khi recover-keep-pending)
    └── tools-and-seeds.js      # Áp dụng helper chuẩn cho seedBuyTask (chặn auto-resend sau CAPTCHA, defer 30s)

tests/
├── building-task-runner.test.cjs  # Mới: unit test toàn bộ 6 hàm thuần + edge cases
├── cooking.test.cjs               # Bơm helper runner vào harness + test recover-keep-pending
├── salt-aging.test.cjs            # Bơm helper runner vào harness
└── seed-buy-queue.test.cjs        # Bơm helper runner vào harness + test chặn gửi lại mua hạt sau CAPTCHA
```

**Structure Decision**: Đặt 6 hàm thuần ở cuối `src/core/helpers.js` để giữ nguyên `MANIFEST` 24 file, không gây TDZ và không phải thay đổi cấu trúc bundler.

## Complexity Tracking

Không có vi phạm Hiến pháp cần giải trình ngoại lệ mới.
