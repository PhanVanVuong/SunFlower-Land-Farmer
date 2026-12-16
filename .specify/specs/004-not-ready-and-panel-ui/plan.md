# Implementation Plan: Sửa lỗi `Not ready` & Nâng cấp Bố cục Chung Panel (`004-not-ready-and-panel-ui`)

**Branch**: `004-not-ready-and-panel-ui` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `.specify/specs/004-not-ready-and-panel-ui/spec.md`

## Summary

Sửa tận gốc vòng lặp lỗi `Not ready` ở `harvestCropFromPlot` và gỡ bỏ nguyên nhân làm tắc Cào muối cùng các nhóm ưu tiên dưới, đồng thời nâng cấp bố cục chung bảng điều khiển (Header 1 tầng, thanh Tab 4×2 có icon, Mini-Bar thu gọn `250px` có nút bật/tắt nhanh và 1 dòng trạng thái) cho bản phát hành `v1.5.42`.

- **Phần A (Logic Boost & Cooldown)**:
  - Thêm hàm thuần `mergeBoostWindows(windows)` trong `src/core/game-bridge.js`, gộp chồng lấn theo từng boost và gộp chung `Super Totem` + `Time Warp Totem` (`2×`), bỏ qua collectible boost không có `coordinates` (chưa đặt), và bổ sung cửa sổ thời tiết `flood` (`0.5×` khi thiếu Guardian/Sandbag) vào `phaserCropWindows`.
  - Theo dõi `lastAttemptedKey = target.key` trước khi gọi `click(target)` trong `src/core/loop.js`; khi `click(target)` ném lỗi, đưa đúng ô đó vào `failures` với cooldown 30 giây để `tick()` bỏ qua và xử lý ô/nhóm khác.
- **Phần B (Panel Shell UI)**:
  - Nâng cấp `src/ui/panel-markup.js`, `src/ui/panel-controls.js`, `src/core/state.js` và `src/core/loop.js` theo đúng đặc tả Header 1 tầng, Tab 4×2 có icon và Mini-Bar `250px` giữ xác nhận dừng 2 chạm.
- **Phần C (Kiểm thử & Phát hành `v1.5.42`)**:
  - Bổ sung unit test cho `mergeBoostWindows`, `collectBoostWindows`, `phaserCropWindows` (`flood`), cooldown `Not ready` trong `tick()`, và cấu trúc UI mới; kiểm chứng bằng `node scripts/build.js --version 1.5.42 --verify`.

## Technical Context

**Language/Version**: JavaScript (ES2022+, strict mode IIFE) chạy trên trình duyệt; Node.js `v24.20.0` cho build & test (`node:test`, `node:assert/strict`).

**Primary Dependencies**: Zero runtime dependencies; đóng gói bằng script thuần Node `scripts/build.js`.

**Storage**: Giữ nguyên `localStorage` (`sfl-auto-farmer-settings-v1`, `sfl-auto-farmer-panel-position`, `sfl-auto-farmer-running`) và `sessionStorage` (`sfl-auto-farmer-error-refresh-history`); không thay đổi schema sao lưu.

**Testing**: `node --test tests/*.test.cjs` và `node --check sunflower_land_auto_farmer.js` qua `node scripts/build.js --version 1.5.42 --verify`.

**Target Platform**: Tampermonkey / Greasemonkey trên `https://sunflower-land.com/*`.

**Project Type**: Single-file Userscript phát triển theo 24 mô-đun trong `src/`.

**Performance Goals**: Không tăng số lần quét DOM/Fiber trong 1 tick; không thêm DOM update nặng khi tab ẩn hoặc panel thu gọn (`isMinimized`).

**Constraints**:
- Giữ nguyên thứ tự 24 file trong `MANIFEST` (`scripts/build.js`).
- Không phá vỡ các ranh giới slice của 28 file test hiện tại (`randomCropId`..`phaserPlotWeatherLocked`, `tick()`..`uiEl("start").addEventListener`, `syncPanelTabDots()`..`showPanelTab(`, TDZ `uiInitComplete`/`seedInventory`).
- Giữ nguyên chuỗi version fallback `GM_info?.script?.version ? GM_info.script.version : "..."` trong `src/ui/panel-markup.js` để `scripts/build.js --version` hoạt động.

**Scale/Scope**: Chỉnh sửa 5 file trong `src/` + bổ sung/cập nhật 3 file test trong `tests/`, đóng gói `sunflower_land_auto_farmer.js` bản `v1.5.42`.

## Constitution Check

*GATE: Checked before Phase 0 and re-checked post-Phase 1 design.*

| Nguyên tắc | Trạng thái | Đối chiếu |
|------------|------------|-----------|
| **I. Kiến trúc phát hành & Ngôn ngữ** | PASS | Sửa trực tiếp trong `src/`, giữ nguyên 24 file `MANIFEST`, build bằng `node scripts/build.js --version 1.5.42 --verify`; UI/log tiếng Việt có dấu, giữ tên game gốc (`Super Totem`, `Time Warp Totem`, `flood`, `Sandbag`). |
| **II. Shadow DOM & Thiết kế UI** | PASS | Giữ `#sfl-auto-farmer` Shadow DOM, Event Isolation, bảng màu chuẩn (`--bg: #101b1b`, `--card: #172625`, `--accent: #b4e181`, `--line: #344a44`), hỗ trợ đủ 3 chế độ `320px`, `400px` và Mini-Bar `250px` (`:host([data-collapsed])`), không thêm control lưu thừa vào `settingsControls`. |
| **III. Tương tác Game & Task** | PASS | Đọc boost/weather từ XState snapshot (`game`), tái sử dụng `failures` cooldown của `scan()`/`tick()`, không đoán timer trái quy tắc SFL (`boostWindows.ts`). |
| **IV. Anti-Ban & Session Guard** | PASS | Giữ nguyên Humanize Jitter, Scheduled Break và CAPTCHA Failure Guard hiện hành; giảm spam lỗi `Not ready` giúp hành vi tự nhiên hơn. |
| **V. State, Lưu trữ & Hiệu năng** | PASS | Không đổi storage keys, tương thích ngược `parseSettingsBackup`, giữ nguyên chặn cập nhật DOM nặng khi `isMinimized` / `document.hidden`, không tạo rò rỉ tài nguyên mới trong `stop()`. |
| **VI. Kiểm thử & Bàn giao Code** | PASS | Tách hàm thuần `mergeBoostWindows` + kiểm thử đơn vị cho boost/flood/cooldown/UI; hằng số `FLOOD_SPEED = 0.5` đã xác minh từ `boostWindows.ts` (0 giá trị `UNVERIFIED`). |

*Ghi chú ngoại lệ đã được duyệt từ Spec 001*: Giữ `@grant GM_xmlhttpRequest`, `@grant unsafeWindow`, `@connect sfl.world` trong `src/meta.js`.

## Project Structure

### Documentation (this feature)

```text
.specify/specs/004-not-ready-and-panel-ui/
├── spec.md              # Đặc tả yêu cầu (đã hoàn tất)
├── plan.md              # Kế hoạch triển khai (file này)
├── research.md          # Phase 0: quyết định kỹ thuật & đối chiếu SFL
├── data-model.md        # Phase 1: cấu trúc Boost Window, Cooldown & UI State
├── quickstart.md        # Phase 1: hướng dẫn build, test & smoke check
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (files touched in repository)

```text
src/
├── core/
│   ├── game-bridge.js   # Thêm mergeBoostWindows; chuẩn hóa collectBoostWindows & phaserCropWindows (flood)
│   ├── loop.js          # Ghi lastAttemptedKey -> đặt failures cooldown 30s khi lỗi; sync #mini-toggle-btn khi arm/reset stop
│   └── state.js         # Sync icon/title #mini-toggle-btn trong log()
└── ui/
    ├── panel-markup.js  # Header 1 tầng, #mini-toggle-btn, CSS Tab 4×2 có icon, Mini-Bar 250px giữ 1 dòng #status
    └── panel-controls.js # Cập nhật panelTabs (icon + nhãn ngắn) và gắn click #mini-toggle-btn -> #start/#stop

tests/
├── boost-windows.test.cjs   # Mới: unit test mergeBoostWindows, collectBoostWindows (totem/unplaced), phaserCropWindows (flood)
├── serial-actions.test.cjs  # Bổ sung test cooldown 30s khi click(target) ném Not ready
└── ui-settings.test.cjs     # Bổ sung kiểm tra hồi quy Header 1 tầng, 8 tab icon, Mini-Bar 250px & #mini-toggle-btn
```

**Structure Decision**: Giữ nguyên kiến trúc 24 mô-đun hiện hành trong `src/` và thư mục `tests/*.test.cjs`, không thêm mô-đun mới vào `MANIFEST` để bảo toàn tuyệt đối TDZ và các ranh giới slice của bộ test cũ.

## Complexity Tracking

Không có vi phạm Hiến pháp cần giải trình ngoại lệ mới.
