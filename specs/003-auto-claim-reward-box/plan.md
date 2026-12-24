# Implementation Plan: Tự Động Nhận Hộp Quà & Airdrop

**Branch**: `003-auto-claim-reward-box` | **Date**: 2026-12-24 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/003-auto-claim-reward-box/spec.md)

**Input**: Feature specification from `specs/003-auto-claim-reward-box/spec.md`

## Summary

Bổ sung tính năng tự động phát hiện và nhận hộp quà/Airdrop rơi trên bản đồ nông trại (`src/modules/reward-box.js`) kết hợp nâng cấp bộ xử lý hộp thoại phần thưởng trong `src/core/dialogs.js` để xử lý trọn vẹn các popup hộp quà/rương thưởng bật lên giữa chừng (`BoxOpening` animation `<canvas>`, `ClaimReward` với tiêu đề tùy chỉnh, và popup chồng lớp). Toàn bộ tính năng được điều khiển bằng một checkbox riêng `#auto-reward-box` (mặc định bật) trên panel Shadow DOM, lưu trữ đồng bộ trong `sfl-auto-farmer-settings-v1` và không làm gián đoạn các module độc lập như `Auto Daily Reward` hoặc `Player Gifts`.

## Technical Context

**Language/Version**: JavaScript (ES2022+) chạy trong môi trường trình duyệt Userscript (Tampermonkey/Greasemonkey) và Node.js (`node --test`, `node --check`).

**Primary Dependencies**: Không có thư viện bên ngoài; ghép module bằng `scripts/build.js` theo `MANIFEST` cố định thành `sunflower_land_auto_farmer.js`.

**Storage**: `localStorage` (`sfl-auto-farmer-settings-v1`, giữ nguyên định dạng sao lưu `parseSettingsBackup`).

**Testing**: Node built-in test runner (`node --test tests/*.test.cjs`) kích hoạt qua `node scripts/build.js --verify`.

**Target Platform**: Trình duyệt desktop/mobile hỗ trợ userscript trên `https://sunflower-land.com/*` (`@run-at document-end`, `@grant none`, `@noframes`).

**Project Type**: Single-file Userscript được biên dịch từ mã nguồn mô-đun trong `src/`.

**Performance Goals**: Tái sử dụng cache `_tickId` (`sharedNodes`, `gameContext`, `gameBridge`, `errorDialogSnapshot`); không quét DOM dư thừa khi không có hộp quà/dialog; độ trễ giữa các Airdrop liên tiếp 1,5–3 giây (có jitter tự nhiên).

**Constraints**:
- Không chỉnh sửa trực tiếp `sunflower_land_auto_farmer.js`.
- Bảo toàn TDZ và ranh giới slice trong `tests/*.test.cjs` (cập nhật slice marker của `tests/player-gifts.test.cjs` khi chèn `src/modules/reward-box.js` vào `MANIFEST`).
- Mọi nhãn UI, `log()`, `status` phải bằng tiếng Việt có dấu; giữ nguyên tên nút/item/event tiếng Anh gốc của game.
- Không thao tác khi `errorDialogSnapshot().blocked` (CAPTCHA), `!navigator.onLine`, `autosaving` hoặc đang ở chế độ `/visit/`.

**Scale/Scope**: 1 module mới (`src/modules/reward-box.js`), cập nhật 5 file nguồn hiện có (`src/core/dialogs.js`, `src/core/loop.js`, `src/core/runtime.js`, `src/ui/panel-markup.js`, `src/ui/panel-controls.js`), cập nhật `scripts/build.js`, 1 file test mới (`tests/reward-box.test.cjs`) và mở rộng `tests/dialog-close.test.cjs`, `tests/player-gifts.test.cjs`, `tests/ui-settings.test.cjs`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Nguyên tắc | Đánh giá trước thiết kế | Đánh giá sau thiết kế |
| --- | --- | --- |
| **I. Kiến trúc phát hành & Ngôn ngữ** | Đạt — thêm `src/modules/reward-box.js`, đăng ký vào `MANIFEST` trong `scripts/build.js`, build & kiểm chứng bằng `node scripts/build.js --verify`, toàn bộ UI/log tiếng Việt có dấu. | Đạt — vị trí `MANIFEST` ngay sau `src/modules/player-gifts.js` và trước `src/core/loop.js`; cập nhật ranh giới slice `tests/player-gifts.test.cjs`. |
| **II. Shadow DOM & Thiết kế UI** | Đạt — thêm checkbox `#auto-reward-box` (không gắn `data-ui-only="true"`, mặc định `checked`) trong `#sfl-auto-farmer`, tương thích 3 chế độ gọn/rộng/thu gọn. | Đạt — đặt ngay cạnh `#auto-daily-reward`, có mô tả trong `optionDescriptions` của `src/ui/panel-controls.js`. |
| **III. Tương tác Game & Chuẩn hóa Task** | Đạt — đọc `game.airdrops` từ `gameService`, mở bằng `openPhaserModal(nodes, "airdrop", { id })` + fallback DOM `treasure_chest`, click bằng `simClick`/`simPointerClick`, tuân theo vòng đời `open -> claim -> verify -> close`, đóng băng timeout khi CAPTCHA. | Đạt — chuẩn hóa đầy đủ `taskGuardCaptcha` / `taskEvaluateTimeout`, kiểm tra `visible()` & `hitPoint()`, xác nhận `airdrop.id` biến mất khỏi `game.airdrops`. |
| **IV. Anti-Ban & Session Guard** | Đạt — áp dụng jitter 1,5–3s giữa các hộp liên tiếp; backoff 5 phút sau 3 lỗi liên tiếp; dừng thao tác khi CAPTCHA. | Đạt — tích hợp `rewardBoxTask` vào `busyModal` của Session Guard và `pauseTaskTimers` của CAPTCHA trong `src/core/loop.js`. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | Đạt — không đổi key `localStorage`; mặc định bật tương thích ngược `parseSettingsBackup`; dùng `sharedNodes`; dọn sạch `rewardBoxTask` trong `stop()`. | Đạt — reset `rewardBoxTask = null` và mốc kiểm tra khi `stop()`. |
| **VI. Kiểm thử & Bàn giao** | Đạt — viết unit test thuần Node cho hàm lọc Airdrop, máy trạng thái, backoff và các kịch bản `dialogs.js`; chạy `node scripts/build.js --verify` đạt 100% PASS. | Đạt — tách rõ contract DOM đã xác minh từ repo game gốc. |

Không có vi phạm Hiến pháp; không cần mục ngoại lệ ở `Complexity Tracking`.

## Project Structure

### Documentation (this feature)

```text
specs/003-auto-claim-reward-box/
├── plan.md              # Tài liệu này
├── research.md          # Phase 0: Phân tích mã nguồn game gốc & khoảng trống hiện tại
├── data-model.md        # Phase 1: Mô hình thực thể & máy trạng thái
├── quickstart.md        # Phase 1: Kịch bản kiểm chứng thủ công & tự động
├── contracts/
│   └── reward-box-dom.md # Phase 1: Hợp đồng DOM/Phaser/UI cho Airdrop & Reward Box
└── tasks.md             # Phase 2 (tạo bằng /speckit-tasks)
```

### Source Code (repository root)

```text
scripts/
└── build.js                     # Đăng ký src/modules/reward-box.js trong MANIFEST

src/
├── core/
│   ├── dialogs.js               # Nâng cấp tryOpenRewardBox & tryCloseDialog (BoxOpening animation, ClaimReward custom title, top-dialog, gate #auto-reward-box)
│   ├── loop.js                  # Tích hợp tickRewardBox, pauseTaskTimers, Session Guard busyModal
│   └── runtime.js               # Dọn rewardBoxTask trong stop()
├── modules/
│   └── reward-box.js            # Module mới: lọc game.airdrops, máy trạng thái mở/Claim/verify/close từng Airdrop trên map
└── ui/
    ├── panel-markup.js          # Thêm checkbox #auto-reward-box (checked mặc định)
    └── panel-controls.js        # Thêm mô tả optionDescriptions cho auto-reward-box

tests/
├── reward-box.test.cjs          # Test mới cho module reward-box.js
├── dialog-close.test.cjs        # Mở rộng test BoxOpening animation, ClaimReward custom label, multi-dialog & tắt #auto-reward-box
├── player-gifts.test.cjs        # Cập nhật mốc slice end do chèn reward-box.js vào MANIFEST
└── ui-settings.test.cjs         # Kiểm tra lưu/khôi phục #auto-reward-box & tương thích ngược backup cũ
```

**Structure Decision**: Tách logic Airdrop trên bản đồ thành module riêng `src/modules/reward-box.js` (cùng mẫu kiến trúc với `src/modules/daily-reward.js` và `src/modules/player-gifts.js`) để giữ `src/core/dialogs.js` gọn, chuyên trách xử lý popup tức thời, đồng thời dễ viết unit test độc lập theo ranh giới slice.

## Complexity Tracking

Không có vi phạm Hiến pháp cần giải trình.
