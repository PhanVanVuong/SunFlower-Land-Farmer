# Implementation Plan: Tự Động Nhận Daily Reward & Hộp Thưởng v3.1.6

**Branch**: `001-auto-daily-reward` | **Date**: 2026-12-18 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/001-auto-daily-reward/spec.md)

**Input**: Feature specification from `specs/001-auto-daily-reward/spec.md`

## Summary

Tự động hóa trọn vẹn quy trình nhận **Daily Reward** hàng ngày (kể cả khi treo bot liên tục qua mốc `00:00 UTC`) thông qua luồng giao diện DOM chuẩn của Sunflower Land `v3.1.6-fast-reward-boxes` (`LetterBox` → tab `Daily Gift` → `Claim` → chờ hoạt ảnh `DailyRewardBox` → `Tap to collect`), đồng thời cập nhật `src/core/dialogs.js` để xử lý chính xác `DailyRewardBox` và `InventoryBox` (`<OpeningCanvas>`, không còn `<img>` rương trước khi mở, tự đóng khi đã nhận thưởng trong ngày) và bổ sung công tắc `#auto-daily-reward` độc lập trên panel Shadow DOM.

## Technical Context

**Language/Version**: JavaScript (ES2022+, Userscript chạy trực tiếp trên trình duyệt; Node.js thuần cho build & unit test)  
**Primary Dependencies**: Không phụ thuộc thư viện ngoài; tích hợp với React Fiber (`reactRoot`, `gameContext`), Phaser Bridge (`gameBridge`, `openPhaserModal`), Shadow DOM (`#sfl-auto-farmer`), `node:test` + `node:assert/strict`  
**Storage**: `localStorage` (`sfl-auto-farmer-settings-v1` qua hệ thống `saveSettings` / `loadSettings` / `parseSettingsBackup`)  
**Testing**: `node scripts/build.js --verify` (`node --check sunflower_land_auto_farmer.js` + `node --test tests/*.test.cjs`)  
**Target Platform**: Trình duyệt web chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`  
**Project Type**: Single-file Userscript phát hành từ kiến trúc mô-đun `src/` ghép bởi `scripts/build.js`  
**Performance Goals**: Không quét lại DOM/Fiber thừa (tái sử dụng cache `_tickId`), hoàn tất chu trình nhận thưởng trong vòng tối đa 90s sau 00:00 UTC (gồm 15–60s jitter)  
**Constraints**: Bảo toàn thứ tự `MANIFEST` và ranh giới slice của các file `tests/*.test.cjs`; không chặn vòng lặp farm khi lỗi lặp lại; toàn bộ UI/log bằng tiếng Việt có dấu  
**Scale/Scope**: 1 mô-đun mới (`src/modules/daily-reward.js`), cập nhật có chủ đích trên 6 file hiện có (`scripts/build.js`, `src/core/dialogs.js`, `src/core/runtime.js`, `src/core/loop.js`, `src/ui/panel-markup.js`, `src/ui/panel-controls.js`), cùng unit test mới và cập nhật test hiện có

## Constitution Check

*GATE: Checked before Phase 0 and re-checked after Phase 1 design.*

| Principle | Status | Compliance Details |
|---|---|---|
| **I. Mục tiêu & Kiến trúc phát hành** | PASS | Sửa trực tiếp trong `src/`, đăng ký `src/modules/daily-reward.js` vào `MANIFEST` của `scripts/build.js` trước `src/core/loop.js`, build & verify bằng `node scripts/build.js --verify`, toàn bộ UI/log tiếng Việt có dấu. |
| **II. Giao diện Shadow DOM & Preset nhanh** | PASS | Checkbox `#auto-daily-reward` gắn trong Shadow DOM `#general-settings`, có `id` duy nhất, không gắn `data-ui-only="true"`, giữ nguyên hệ màu & tương thích cả 3 chế độ panel và JSON backup. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | Đọc `dailyRewards.chest.collectedAt`, `bumpkin.experience`, `island.ascensionLevel` từ `gameService`; mở modal qua `openPhaserModal(nodes, "letterBox")` kèm fallback DOM; bấm bằng `simClick`/`simPointerClick` sau khi kiểm tra `visible`/`hitPoint`; tuân thủ vòng đời `open -> tab -> claim -> verify -> close` kèm `taskGuardCaptcha` và snapshot trước/sau. |
| **IV. Anti-Ban & Session Guard** | PASS | Áp dụng jitter ngẫu nhiên 15–60s khi qua 00:00 UTC; không chạy khi CAPTCHA/lỗi chặn; giới hạn tối đa 3 lần thất bại liên tiếp → backoff 5 phút. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | PASS | Không thêm key `localStorage` mới (dùng `sfl-auto-farmer-settings-v1`), tái sử dụng `sharedNodes` / `_tickId`, dọn sạch `dailyRewardTask` trong `stop()`. |
| **VI. Tiêu chuẩn Kiểm thử & Bàn giao** | PASS | Bổ sung unit test thuần Node (`tests/daily-reward.test.cjs`) + mở rộng `tests/dialog-close.test.cjs` và `tests/ui-settings.test.cjs`; chạy `node scripts/build.js --verify` đạt 100% PASS. |

## Project Structure

### Documentation (this feature)

```text
specs/001-auto-daily-reward/
├── plan.md                        # Tài liệu này (/speckit-plan)
├── research.md                    # Phase 0: phân tích v3.1.6 & quyết định kỹ thuật
├── data-model.md                  # Phase 1: mô hình dữ liệu & máy trạng thái
├── quickstart.md                  # Phase 1: hướng dẫn build & kiểm thử nhanh
├── contracts/
│   └── daily-reward-dom.md        # Phase 1: hợp đồng DOM/Bridge/State v3.1.6
└── tasks.md                       # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
scripts/
└── build.js                       # Đăng ký src/modules/daily-reward.js vào MANIFEST

src/
├── core/
│   ├── dialogs.js                 # Cập nhật tryOpenRewardBox & tryCloseDialog cho v3.1.6
│   ├── runtime.js                 # Dọn sạch dailyRewardTask trong stop()
│   └── loop.js                    # Tích hợp tickDailyReward vào vòng lặp tick() & pauseTaskTimers()
├── modules/
│   └── daily-reward.js            # MỚI: isDailyRewardReady, jitter 00:00 UTC, máy trạng thái tickDailyReward
└── ui/
    ├── panel-markup.js            # Thêm checkbox #auto-daily-reward (mặc định checked)
    └── panel-controls.js          # Cập nhật mô tả/tích hợp settings nếu cần

tests/
├── daily-reward.test.cjs          # MỚI: test điều kiện ready, jitter 00:00 UTC, backoff & luồng task
├── dialog-close.test.cjs          # Cập nhật test animation DailyRewardBox, đã nhận trong ngày & InventoryBox canvas
└── ui-settings.test.cjs           # Kiểm tra mặc định & sao lưu #auto-daily-reward
```

**Structure Decision**: Giữ nguyên kiến trúc mô-đun phẳng trong `src/` + `scripts/build.js` hiện hành của dự án; tách logic tự nhận Daily Reward sang `src/modules/daily-reward.js` để tách bạch trách nhiệm với `src/core/dialogs.js` và tránh xê dịch các điểm cắt test hiện có.

## Complexity Tracking

Không có vi phạm Hiến pháp dự án nào cần giải trình.
