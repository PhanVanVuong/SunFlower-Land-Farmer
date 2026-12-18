# Research: Tự Động Nhận Daily Reward & Hộp Thưởng v3.1.6

**Feature**: `001-auto-daily-reward`  
**Date**: 2026-12-18  
**Reference**: Sunflower Land release `v3.1.6-fast-reward-boxes` (PR #8200)

## 1. Điều kiện sẵn sàng Daily Reward (`isDailyRewardReady`)

- **Decision**: Tính điều kiện nhận thưởng trực tiếp từ `gameState` (`context.state`) theo đúng logic `claimDailyReward.ts` và `level.ts` của game:
  - Điều kiện cấp độ: `(game.island?.ascensionLevel ?? 0) >= 1 || Number(game.bumpkin?.experience ?? 0) >= 22` (tương đương `meetsLevelRequirement(..., { ascension: 0, level: 3 })`, vì `LEVEL_EXPERIENCE[3] === 22`).
  - Điều kiện ngày UTC: nếu `!game.dailyRewards` thì sẵn sàng; ngược lại so sánh `new Date(game.dailyRewards.chest?.collectedAt ?? 0).toISOString().slice(0, 10) !== new Date(now).toISOString().slice(0, 10)`.
- **Rationale**: Tuân thủ Nguyên tắc III của Hiến pháp dự án (đọc state từ nguồn chuẩn `gameService`, không đoán timer) và khớp 100% với mã nguồn thực tế của Sunflower Land v3.1.6.
- **Alternatives considered**: Đọc huy hiệu đỏ / chữ trên DOM trước khi mở LetterBox — loại bỏ vì trên bản Phaser mới hộp thư là sprite trên canvas, không có phần tử DOM ổn định để đọc trạng thái trước khi mở.

## 2. Cơ chế mở LetterBox & chuyển tab Daily Gift

- **Decision**:
  - Trên bản Phaser hiện đại: gọi `openPhaserModal(nodes, "letterBox")` (đã xác minh trực tiếp trong `src/features/farmEngine/overlay/FarmModals.tsx`: `<LetterBoxModals isOpen={open?.name === "letterBox"} onClose={close} />`).
  - Fallback trên bản DOM truyền thống: tìm phần tử hộp thư khả dụng trên đảo (nếu có) và bấm qua `simClick`.
  - Khi `LetterBoxModals` mở (mặc định đang ở tab `news`): tìm và bấm tab `Daily Gift` (`t("mailbox.dailyGift")`, kèm icon `gift.png`) bằng `powerButton(dialog, "Daily Gift")` / tab matcher an toàn (`visible` + `hitPoint` + `simClick`).
  - Khi tab `Daily Gift` hiển thị `DailyRewardClaim`: bấm nút `Claim` (`powerButton(dialog, "Claim")`).
- **Rationale**: Khớp yêu cầu DOM-driven của người dùng, tái sử dụng đúng hạ tầng `openPhaserModal` / `powerButton` / `simClick` vốn đang dùng cho Workbench, Market, Aging Shed, Composter và Giant Fruit.
- **Alternatives considered**: Dispatch thẳng `{ type: "dailyReward.claimed" }` — người dùng đã chọn rõ luồng thao tác qua giao diện DOM để sát hành vi chơi thật và chạy trọn luồng hộp thưởng một hộp của v3.1.6.

## 3. Luồng popup `DailyRewardBox` & `InventoryBox` mới của v3.1.6

- **Decision**:
  - **Sau khi bấm `Claim` trong `DailyRewardClaim`**: `DailyRewardClaim.open()` gọi `claim()`, `setDailyRewardOpening(...)` và `onClaimed?.()` (tự đóng `LetterBoxModals`), sau đó `<RewardBox />` bật `<Modal show={!!dailyReward || !!box}>` chứa `<DailyRewardBox />` → `<BoxOpening />`.
  - **Giai đoạn hoạt ảnh của `DailyRewardBox`**: `<BoxOpening>` hiện `<Label type="vibrant">Daily Reward</Label>` và `<canvas className="pointer-events-none">`, tự mở sau `DAILY_REWARD_PAUSE_MS = 400ms` (không có bước `Tap to open`). Trong lúc chưa reveal xong (`!isRevealed`), không có nút `Claim`, `Continue` hay chữ `Tap to collect`. `tryCloseDialog` PHẢI giữ nguyên hộp thoại và chờ, không đóng nhầm bằng bấm ngoài hay nút X.
  - **Giai đoạn đã mở (`isRevealed === true`)**: xuất hiện `<span className="text-xs text-white">Tap to collect</span>` bên trong `<div className="flex flex-col items-center cursor-pointer select-none" onClick={...}>`. Bấm vào vùng tương tác (`findRewardTapPoint` → `simPointerClick`) để gọi `onCollect()` (thu hộp và đóng modal).
  - **Trạng thái đã nhận rồi trong ngày (`hasClaimed === true`)**: `DailyRewardClaim` hiển thị `Come back tomorrow` / `Return tomorrow` + đồng hồ đếm ngược, không có nút `Claim`. `tryCloseDialog` PHẢI phát hiện mẫu chữ đã nhận này để đóng modal an toàn (tránh kẹt vĩnh viễn ở trạng thái "đang chờ nút Claim / Continue / Tap to collect").
  - **Hộp thưởng túi đồ (`InventoryBox`)**: trong v3.1.6 không còn `<img>` rương trước khi mở mà dùng `<canvas className="pointer-events-none">` cùng `<Label type="warning">Tap to open</Label>` trong container `cursor-pointer`. `tryOpenRewardBox` ưu tiên tìm container bấm được (`clickableElement(label)` hoặc `hitPoint(label)`) thay vì phụ thuộc vào `<img>` cũ, vẫn giữ tương thích nếu có `<img>`.
- **Rationale**: Xác minh trực tiếp từ diff PR #8200 (`BoxOpening.tsx`, `RewardBox.tsx`, `DailyReward.tsx`, `OpeningCanvas.tsx`).
- **Alternatives considered**: Giữ nguyên `tryOpenRewardBox` cũ chỉ tìm `img` — dễ thất bại hoặc báo sai nếu fallback chọn sai phần tử khi `<canvas>` có `pointer-events-none`.

## 4. Vị trí mô-đun, cấu hình UI & Anti-Ban Jitter qua 00:00 UTC

- **Decision**:
  - Tách logic tự nhận Daily Reward vào mô-đun mới `src/modules/daily-reward.js` (chứa các hàm thuần dễ unit test như `isDailyRewardReady`, `computeDailyRewardJitterDelay`, và máy trạng thái `tickDailyReward`), đăng ký vào `MANIFEST` trong `scripts/build.js` ngay trước `src/core/loop.js` (sau `src/modules/crafting-box.js`) để bảo toàn tuyệt đối thứ tự TDZ và slice của toàn bộ `tests/*.test.cjs` hiện có.
  - Thêm checkbox `#auto-daily-reward` (mặc định `checked`) vào mục `⚙️ Tự động hóa & hướng dẫn` (`#general-settings`) trong `src/ui/panel-markup.js` và mô tả điều khiển trong `src/ui/panel-controls.js` (nếu cần), không gắn `data-ui-only="true"` để tự động được `saveSettings` / `loadSettings` / `parseSettingsBackup` lưu và khôi phục.
  - Khi phát hiện chuyển ngày UTC trong phiên chạy liên tục (so sánh `lastSeenUtcDay` với ngày UTC hiện tại): sinh jitter ngẫu nhiên 15.000–60.000 ms (`15–60s`) cho ngày mới; nếu khởi động bot khi `isDailyRewardReady` đã sẵn sàng sẵn (và đã qua hơn 60s tính từ 00:00 UTC), cho phép chạy ngay ở nhịp rảnh đầu tiên.
  - Thất bại lặp lại: tối đa 3 lần liên tiếp → backoff 5 phút (`300000 ms`), đồng thời dọn sạch `dailyRewardTask` trong `stop()` và đóng băng timeout khi gặp CAPTCHA (`taskGuardCaptcha`).
- **Rationale**: Tuân thủ đầy đủ 6 Nguyên tắc Hiến pháp (I–VI), không làm vỡ bất kỳ test slice nào (`tests/dialog-close.test.cjs`, `tests/ui-settings.test.cjs`, v.v.).
- **Alternatives considered**: Nhét thẳng vào `src/core/dialogs.js` — loại bỏ vì `tests/dialog-close.test.cjs` cắt chuỗi theo mốc `const dialogCloseAttempts` đến `let _cachedRoot =`; tách mô-đun riêng vừa sạch kiến trúc vừa không đụng ranh giới slice test.
