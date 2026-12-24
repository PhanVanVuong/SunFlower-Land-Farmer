# Research: Tự Động Nhận Hộp Quà & Airdrop

## 1. Cơ chế Airdrop trên bản đồ trong Sunflower Land (đã xác minh từ mã nguồn game)

- **Nguồn xác minh**: `sunflower-land/sunflower-land` (`main`):
  - `src/features/farmEngine/entities/characters/AirdropRenderer.ts`
  - `src/features/game/expansion/components/Airdrop.tsx`
  - `src/features/game/expansion/components/ClaimReward.tsx`
- **Decision**: Đọc `game.airdrops` từ `gameService`, lọc các Airdrop có `coordinates` và không chứa item âm (`Object.values(airdrop.items || {}).some(v => Number(v) < 0)`), sau đó mở modal bằng `openPhaserModal(nodes, "airdrop", { id: airdrop.id })` với fallback tìm & bấm rương DOM (`img[src*="treasure_chest"]`) trên bản đồ cũ.
- **Rationale**:
  - `AirdropRenderer.ts` thực hiện chính xác `this.bridge.farmModal.open("airdrop", { id: airdrop.id })` khi người chơi click vào rương Airdrop trên Phaser canvas.
  - Mở modal rồi bấm nút `Claim` trên `ClaimReward` khớp hoàn toàn luồng tương tác người chơi thực (kích hoạt đúng `airdrop.claimed`, `onClaimed()`, `playActionSound`, và xử lý tự nhiên các popup theo sau như `MARKETPLACE_TUTORIAL`), nhất quán với `daily-reward.js` và `player-gifts.js`.
  - `AirdropPopup` (trong `Airdrop.tsx`) chỉ hiển thị Airdrop **không có `coordinates`**; các Airdrop có `coordinates` sẽ nằm trên đất cho đến khi bấm vào.
- **Alternatives considered**:
  - Gửi thẳng `gameService.send({ type: "airdrop.claimed", id })`: Bị loại theo quyết định người dùng vì bỏ qua giao diện DOM/modal và không nhất quán với cơ chế DOM-driven đã thống nhất.

## 2. Nguyên nhân popup hộp quà / rương thưởng bật giữa chừng không tự bấm được

- **Nguồn xác minh**: `src/features/rewardBoxes/BoxOpening.tsx`, `src/features/rewardBoxes/RewardBox.tsx`, `src/features/game/expansion/components/ClaimReward.tsx`, và `src/core/dialogs.js` hiện tại.
- **Decision**: Nâng cấp `tryOpenRewardBox` và `tryCloseDialog` trong `src/core/dialogs.js` với 4 cải tiến:
  1. **Giữ nhịp animation `BoxOpening` cho mọi loại rương (`InventoryBox`)**: Sau khi bấm `Tap to open`, `BoxOpening` ẩn nhãn `Tap to open` và chạy `<OpeningCanvas>` (`<canvas>` nằm trong container `cursor-pointer` có overlay `bg-black/60`) trong khi chưa hiện `Tap to collect`. Tiêu đề lúc này là tên hộp (ví dụ `Bronze Love Box`, `Basic Tool Box`, `Weekly Box`, không phải `Daily Reward`). Hiện tại `tryCloseDialog` chỉ chờ `<canvas>` khi `dailyReward` là `true`, khiến các hộp thưởng khác rơi xuống nhánh `auto-close-dialog` và bị đóng nhầm. Cần nhận diện `rewardBoxOpening = hasRewardCanvas && !dailyAlreadyClaimed && Boolean(dialog.querySelector('.cursor-pointer canvas, canvas.pointer-events-none'))` (hoặc `<canvas>` trong hộp thoại không có nút `Close`/`Cancel` và không phải CAPTCHA) để giữ chờ tới khi hiện `Tap to collect`.
  2. **Hỗ trợ `ClaimReward` với tiêu đề tùy chỉnh**: `ClaimReward.tsx` cho phép truyền prop `label` tùy chỉnh thay cho `t("reward.discovered")`, luôn hiển thị `<Button>Claim</Button>` (và đôi khi kèm icon `treasure_chest`). Nhận diện bổ sung `claimRewardDialog` khi dialog có nút `Claim` hợp lệ kèm ngữ cảnh phần thưởng (như `treasure_chest`, `reward`, `airdrop`, `bonus`, `referral`, hoặc có nút `Claim` trong panel `ClaimReward`) để ưu tiên bấm `Claim` thay vì bấm `Close` hay bấm ngoài.
  3. **Xử lý dialog trên cùng khi có nhiều dialog chồng lớp**: Đọc `const dialog = snapshot.dialogs[snapshot.dialogs.length - 1]` trong `tryOpenRewardBox` và nhánh nhận thưởng của `tryCloseDialog` (thay vì yêu cầu cứng `snapshot.dialogs.length === 1`), tránh trường hợp popup hộp quà bật chồng lên một modal khác bị bỏ qua.
  4. **Cổng kiểm soát `#auto-reward-box`**: Tách rõ 2 nhóm trong `dialogs.js`:
     - Nhóm **chức năng độc lập**: `Daily Reward`, `Player Gifts` (`giftReceived`), `Marketplace` (`item sold`), `Bee Swarm` — vẫn chạy bình thường ngay cả khi `#auto-reward-box` tắt (đảm bảo FR-008).
     - Nhóm **hộp quà / rương thưởng chung**: `Tap to open`, hiệu ứng mở `BoxOpening` (ngoài `Daily Reward`), `Reward Discovered` / `ClaimReward` / Airdrop popup, `Tap to collect` (ngoài `Daily Reward`) — chỉ tự bấm khi `isAutoRewardBoxEnabled()` trả về `true` (hoặc khi `rewardBoxTask` đang chạy).
- **Rationale**: Giải quyết triệt để cả 2 lỗi thực tế (đóng nhầm giữa animation rương & bỏ lỡ `ClaimReward` tiêu đề mới/chồng lớp) mà không phá vỡ 245 unit test hiện có.
- **Alternatives considered**:
  - Chặn toàn bộ `dialogs.js` khi `#auto-reward-box` tắt: Bị loại vì sẽ làm gãy `Auto Daily Reward` và `Player Gifts` (trái FR-008).

## 3. Tương thích Test & Vị trí `MANIFEST`

- **Decision**: Thêm `src/modules/reward-box.js` vào `MANIFEST` trong `scripts/build.js` ngay sau `src/modules/player-gifts.js` và trước `src/core/loop.js`, đồng thời cập nhật mốc `end` trong `tests/player-gifts.test.cjs` từ `  function tick() {` sang hằng số đầu tiên của `src/modules/reward-box.js` (`  const AIRDROP_TIMEOUT_MS =`).
- **Rationale**: Giữ nguyên thứ tự phụ thuộc TDZ (`reward-box.js` dùng `gameContext`, `openPhaserModal`, `errorDialogSnapshot`, `powerButton`, `powerCloseButton`, `simClick`, `taskEvaluateTimeout`, `taskGuardCaptcha` đều được khai báo trước đó) và không làm gãy bất kỳ slice test nào khác.
- **Alternatives considered**:
  - Ghép code Airdrop vào `src/core/dialogs.js`: Bị loại vì `dialogs.js` nằm trước `game-bridge.js` trong `MANIFEST` và `tests/dialog-close.test.cjs` slice chặt từ `dialogCloseAttempts` đến `let _cachedRoot =`.
