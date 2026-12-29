# Implementation Plan: Tự Động Chơi Love Island & Mở Hộp Thưởng Ngay Khi Gặp

**Branch**: `011-auto-love-island` | **Date**: 2026-12-30 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/011-auto-love-island/spec.md)  
**Input**: Feature specification from `/specs/011-auto-love-island/spec.md`

---

## Summary

Bổ sung mô-đun **Tự động chơi Love Island (`src/modules/love-island.js`)** vào Sunflower Land Auto Farmer để tự canh khung giờ mở đảo (`game.floatingIsland.schedule`), di chuyển sang `#/world/love_island` khi nông trại rảnh và còn phần thưởng chưa nhận trong ngày UTC, tự đóng hộp thoại hướng dẫn `petal_clue`, chơi thật cả 2 trò chơi hằng ngày theo thứ tự ưu tiên (**Crowd game** `love_boulder` với nhịp đập **1 hit / 300 ms** hoặc `love_kraken` trước → **Centre puzzle** `love_push` hoặc `love_buttons` sau), tự đổi sang máy chủ MMO đông nhất hoặc đông thứ hai chưa đầy (`population < 125`) khi phòng vắng, mở ngay `Bronze Love Box` / `Bronze Food Box` tại chỗ không cần đợi về farm, giới hạn tối đa **5 phút/lượt** (nghỉ **5 phút** thử lại nếu chưa xong), và tích hợp công tắc riêng `#auto-love-island` (mặc định tắt) cùng đầy đủ cơ chế bảo vệ CAPTCHA freeze, hoãn `checkAutoReload()` và dọn sạch trạng thái trong `stop()`.

---

## Technical Context

**Language/Version**: JavaScript (ES2022+, Userscript IIFE đóng gói từ mô-đun `src/`), Node.js ≥ 18 cho build & unit tests (`*.test.cjs`).  
**Primary Dependencies**: Không dùng thư viện ngoài; tương tác trực tiếp với React Fiber, XState (`gameService`, `mmoService`), Phaser 3 (`LoveIslandScene`, `BaseScene.cursorKeys`), Colyseus (`mmoServer`), và `HashRouter`.  
**Storage**: `localStorage["sfl-auto-farmer-settings-v1"]` (thêm khóa `controls["auto-love-island"]` mặc định `false`, tương thích ngược `parseSettingsBackup`), `localStorage["mmo_server"]` (đồng bộ máy chủ MMO đã chọn).  
**Testing**: Node built-in test runner (`node --test tests/*.test.cjs`) + kiểm tra cú pháp (`node --check sunflower_land_auto_farmer.js`) qua `node scripts/build.js --verify`.  
**Target Platform**: Trình duyệt máy tính chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*` (`@run-at document-end`, `@grant none`, `@noframes`).  
**Project Type**: Single-file Tampermonkey userscript phát triển theo kiến trúc mô-đun (`src/` → `scripts/build.js` → `sunflower_land_auto_farmer.js`).  
**Performance Goals**: Tái sử dụng cache `_tickId` (`getTickNodes()`), nhịp tick linh hoạt (`300 ms` đập `Love Boulder`, `100 ms` canh vòng quay `Love Kraken` / di chuyển, `500 ms` chờ/điều hướng), không rò rỉ phím giữ hoặc timer nền.  
**Constraints**: Bảo toàn 100% ranh giới slice của 33 file `tests/*.test.cjs` hiện có; không chạm bất kỳ mã CAPTCHA solver nào; giữ `@match` production chỉ `https://sunflower-land.com/*`; mọi truy cập thuộc tính nội bộ `LoveIslandScene` tập trung tại 1 resolver duy nhất gắn nhãn `UNVERIFIED` cho tới khi kiểm thử live in-game.  
**Scale/Scope**: 1 mô-đun mới (`src/modules/love-island.js`), 1 file test mới (`tests/love-island.test.cjs`), cập nhật mục tiêu tại 5 file hiện có (`scripts/build.js`, `src/core/runtime.js`, `src/core/loop.js`, `src/ui/panel-markup.js`, `src/ui/panel-controls.js`) + bổ sung test vào `tests/ui-settings.test.cjs`.

---

## Constitution Check

*GATE: Evaluated both Pre-Design (before Phase 0) and Post-Design (after Phase 1).*

| Nguyên tắc | Pre-Design | Post-Design | Đối chiếu & Biện pháp tuân thủ |
|---|---|---|---|
| **I. Mục tiêu & Kiến trúc phát hành** | PASS | PASS | Tạo mô-đun `src/modules/love-island.js` đăng ký vào `MANIFEST` của `scripts/build.js` giữa `crafting-box.js` và `daily-reward.js`; toàn bộ UI/log dùng tiếng Việt có dấu, giữ tên riêng tiếng Anh của game; kiểm chứng bằng `node scripts/build.js --verify`. |
| **II. Giao diện Shadow DOM & Preset nhanh** | PASS | PASS | Thêm đúng 1 checkbox `id="auto-love-island"` (không gắn `data-ui-only="true"`) trong Shadow DOM tab **Cài đặt**, giữ nguyên bảng màu chuẩn và tương thích Quick Profiles / Backup JSON. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | PASS | Đọc lịch/thưởng từ `gameService`, đọc phòng/server từ `mmoService` qua React Fiber; dùng `simClick` đóng `petal_clue`; đóng băng quỹ 5 phút khi gặp CAPTCHA (`errorDialogSnapshot().blocked`); chạy trước `waitForDialog()` khi đang trên `#/world/love_island`. |
| **IV. Chống Phát Hiện & Bảo Vệ Phiên** | PASS | PASS | Nhịp đập `Love Boulder` 300 ms > hồi chiêu 200 ms; đưa `loveIslandTask` vào `busyModal` của `Session Guard` để không cắt ngang giữa lượt; nhả sạch phím khi tạm dừng hoặc gặp CAPTCHA. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | PASS | PASS | Giữ nguyên toàn bộ key `localStorage` / `sessionStorage`; mặc định `false` cho `#auto-love-island` tương thích ngược `parseSettingsBackup`; tái sử dụng `getTickNodes()`; dọn sạch `loveIslandTask`, `loveIslandNextCheck`, `loveIslandBoxActionAt` và nhả phím trong `stop()`. |
| **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code** | PASS | PASS | Mọi hàm thuần (lịch, xoay vòng UTC, chọn server, tính phím đi bộ, chọn mục tiêu Push/Buttons, canh vòng Kraken, mở box) có unit test trong `tests/love-island.test.cjs`; toàn bộ thuộc tính runtime của `LoveIslandScene` gom vào `resolveLoveIslandSceneApi(scene)` và đánh dấu `UNVERIFIED` kèm console snippet kiểm chứng. |

**Gate Result**: **6/6 PASS** (Pre-Design & Post-Design) — không có vi phạm Hiến pháp.

---

## Project Structure

### Documentation (this feature)

```text
specs/011-auto-love-island/
├── spec.md                    # Đặc tả tính năng (/speckit-specify)
├── checklists/
│   └── requirements.md        # Checklist chất lượng spec (16/16 PASS)
├── plan.md                    # Kế hoạch triển khai (/speckit-plan)
├── research.md                # Nghiên cứu upstream & 8 quyết định kiến trúc (R1–R8)
├── data-model.md              # Mô hình dữ liệu & máy trạng thái LoveIslandTaskState
├── contracts/
│   └── love-island.md         # Hợp đồng hàm thuần, runtime, sự kiện, UNVERIFIED & slice matrix
├── quickstart.md              # Hướng dẫn build, chạy test & kiểm chứng end-to-end
└── tasks.md                   # Danh sách tác vụ (/speckit-tasks — chưa tạo ở bước này)
```

### Source Code (repository root)

```text
scripts/
└── build.js                       # [EDIT] Đăng ký "src/modules/love-island.js" vào MANIFEST (giữa crafting-box.js và daily-reward.js)

src/
├── core/
│   ├── runtime.js                 # [EDIT] Thêm loveIslandTask vào hasActiveBlockingTask() & dọn sạch + nhả phím trong stop()
│   └── loop.js                    # [EDIT] Gọi tickLoveIsland() (active trước waitForDialog, idle trên farm), pauseTaskTimers, busyModal, #start guard
├── ui/
│   ├── panel-markup.js            # [EDIT] Thêm checkbox #auto-love-island (mặc định tắt) ngay sau #auto-reward-box
│   └── panel-controls.js          # [EDIT] Thêm mô tả toggle "auto-love-island" & cập nhật syncPanelTabDots() tab settings
└── modules/
    └── love-island.js             # [NEW] Toàn bộ logic thuần, resolver LoveIslandScene (UNVERIFIED), điều hướng, chơi 4 trò, đổi server MMO & mở box ngay

tests/
├── love-island.test.cjs           # [NEW] Unit test toàn bộ hàm thuần, state machine, đổi server, nhịp 300ms, CAPTCHA freeze & mở box ngay
└── ui-settings.test.cjs           # [EDIT] Bổ sung test #auto-love-island (markup, mô tả, tab dot, #start, hasActiveBlockingTask, stop, backup cũ)
```

**Structure Decision**: Giữ nguyên kiến trúc mô-đun phẳng hiện hữu của dự án (`src/modules/` + `scripts/build.js` `MANIFEST`), thêm 1 file mô-đun độc lập `src/modules/love-island.js` đặt đúng khe an toàn giữa `src/modules/crafting-box.js` và `src/modules/daily-reward.js` để không ảnh hưởng bất kỳ ranh giới slice nào của 33 bộ test hiện tại.

---

## Complexity Tracking

Không có vi phạm Constitution Check nào cần giải trình.
