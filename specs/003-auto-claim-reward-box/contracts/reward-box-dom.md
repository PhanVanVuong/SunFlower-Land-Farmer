# Contract: Giao Diện DOM, Phaser & Cài Đặt Hộp Quà / Airdrop

## 1. Giao diện Game — Bản đồ Airdrop (Phaser & DOM)

| Thành phần | Kênh tương tác | Quy ước đã xác minh |
| --- | --- | --- |
| Nguồn dữ liệu Airdrop | `gameContext(nodes).gameService.getSnapshot().context.state.airdrops` | Mảng các đối tượng `{ id, coordinates?, items?, sfl?, coins?, vipDays?, message? }`. |
| Mở Airdrop trên Phaser | `openPhaserModal(nodes, "airdrop", { id: airdrop.id })` | Khớp `AirdropRenderer.ts` (`this.bridge.farmModal.open("airdrop", { id: airdrop.id })`). |
| Fallback mở Airdrop trên DOM cũ | `img[src*="treasure_chest"]` hiển thị trên bản đồ (`visible(el) && hitPoint(el)`) | Bấm thông qua `clickableElement(img)` + `simClick` / `compostClick`. |
| Xác nhận đã nhận | `!game.airdrops?.some(a => a?.id === task.airdropId)` | Chỉ coi là thành công khi `airdropId` biến mất khỏi `game.airdrops`. |

## 2. Giao diện Game — Popup Hộp Thưởng (`src/core/dialogs.js`)

| Loại Popup | Dấu hiệu nhận diện DOM (dialog trên cùng) | Hành động mong đợi | Chịu ảnh hưởng `#auto-reward-box`? |
| --- | --- | --- | --- |
| `InventoryBox` / `BoxOpening` chờ mở | Nhãn lá `/^Tap\s+to\s+open$/i` | Bấm vùng rương / container `cursor-pointer` | Có (trừ khi tiêu đề `Daily Reward`) |
| `BoxOpening` đang chạy hiệu ứng | Có `<canvas>` (`canvas.pointer-events-none` hoặc trong `.cursor-pointer`) và chưa có `Tap to open` / `Tap to collect` / `Claim`, không phải `Come back tomorrow` | Giữ chờ, KHÔNG đóng modal | Có (trừ `Daily Reward`) |
| `BoxOpening` đã lộ thưởng | Nhãn lá `/^Tap\s+to\s+collect$/i` | `simPointerClick` vào nhãn / container mở thưởng | Có (trừ `Daily Reward`) |
| `ClaimReward` / `AirdropModal` | `Reward Discovered` HOẶC có nút `Claim` kèm dấu hiệu phần thưởng (`img[src*="treasure_chest"]` / `airdrop` / `reward` / `bonus` / `referral`) và không phải `Daily Reward` / `Gift` | `simClick` nút `Claim` | Có (trừ khi `rewardBoxTask` đang chạy, vốn đã kiểm tra `#auto-reward-box`) |
| `Daily Reward` / `Gift` / `Marketplace` / `Bee Swarm` | Giữ nguyên quy tắc hiện có trong `dialogs.js` | Giữ nguyên | **Không** (độc lập theo FR-008) |

## 3. Giao diện Bảng Điều Khiển (`#sfl-auto-farmer`)

- **Vị trí**: Ngay sau `#auto-daily-reward` trong thẻ cài đặt hệ thống (`src/ui/panel-markup.js`).
- **HTML Contract**:
  ```html
  <label><input id="auto-reward-box" type="checkbox" checked> Tự nhận hộp quà / Airdrop (trên đảo &amp; popup)</label>
  ```
- **Quy tắc bắt buộc**:
  - Có `id="auto-reward-box"` duy nhất, KHÔNG có `data-ui-only="true"`.
  - Có mô tả tiếng Việt tương ứng trong `optionDescriptions` của `src/ui/panel-controls.js`.
  - Không thay đổi key `localStorage` (`sfl-auto-farmer-settings-v1`).
