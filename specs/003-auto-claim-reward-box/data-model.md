# Data Model: Tự Động Nhận Hộp Quà & Airdrop

## 1. MapAirdrop (Read-Only Projection từ `game.airdrops`)

Nguồn dữ liệu: `state.context.state.airdrops` (mảng `Airdrop[]` trong XState `gameService`).

| Trường | Kiểu | Quy tắc xác thực / Ý nghĩa |
| --- | --- | --- |
| `id` | `string` | Định danh duy nhất, bắt buộc không rỗng (`typeof id === "string" && id.trim().length > 0`). |
| `coordinates` | `{ x: number, y: number } \| undefined` | Chỉ những Airdrop **có `coordinates`** mới nằm trên bản đồ nông trại để `tickRewardBox` chủ động mở. Airdrop không có `coordinates` tự hiện dạng `AirdropPopup` và được `dialogs.js` xử lý. |
| `items` | `Record<string, number> \| undefined` | Nếu có bất kỳ giá trị nào `Number(amount) < 0` -> phân loại **Airdrop âm (bỏ qua)**. |
| `sfl` / `coins` / `vipDays` | `number \| undefined` | Nếu bất kỳ giá trị số nào `< 0` -> cũng phân loại **Airdrop âm (bỏ qua)**. |

### Hàm thuần lọc danh sách: `collectClaimableMapAirdrops(game, skippedIds)`
- Đầu vào: `game` (`GameState`), `skippedIds` (`Set<string>` các ID tạm bỏ qua trong phiên).
- Đầu ra: Danh sách các Airdrop hợp lệ (`Boolean(a?.id && a?.coordinates)` và `!isNegativeAirdrop(a)` và `!skippedIds?.has(a.id)`).

## 2. RewardBoxTask (Trạng thái tác vụ nội bộ trong `src/modules/reward-box.js`)

| Trường | Kiểu | Mô tả |
| --- | --- | --- |
| `airdropId` | `string` | ID của Airdrop đang xử lý. |
| `stage` | `"open" \| "claim" \| "verify" \| "close"` | Giai đoạn hiện tại theo vòng đời chuẩn của Hiến pháp III. |
| `at` | `number` | Mốc thời gian (`Date.now()`) vào giai đoạn hiện tại (đóng băng khi gặp CAPTCHA). |
| `openAttempts` | `number` | Số lần đã thử mở modal cho Airdrop này (tối đa 2 trước khi timeout). |
| `claimClicked` | `boolean` | Đánh dấu đã gửi click `Claim` trên modal. |
| `captchaInterrupted` | `boolean` | Cờ báo hiệu tác vụ bị CAPTCHA xen ngang. |

### Chuyển đổi trạng thái (`RewardBoxTask`)

```text
idle
  --[auto-reward-box ON, bot rảnh trên farm chính, có Airdrop hợp lệ, now >= rewardBoxNextCheck]-->
stage: "open"
  --[gọi openPhaserModal(nodes, "airdrop", { id }) hoặc click rương DOM -> dialog xuất hiện]-->
stage: "claim"
  --[tìm nút Claim trong dialog trên cùng & simClick thành công]-->
stage: "verify"
  --[airdropId biến mất khỏi game.airdrops]-->
stage: "close" (nếu dialog vẫn còn mở thì bấm Close/X; nếu đã đóng thì kết thúc ngay)
  --[dialog đã đóng]-->
idle (đặt rewardBoxNextCheck = now + jitter(1500..3000ms) nếu còn Airdrop tiếp theo, reset failCount = 0)
```

### Nhánh lỗi / Timeout (`20000ms`)
- Nếu quá hạn 20 giây ở bất kỳ bước nào (và không bị CAPTCHA chặn):
  1. Đóng modal sạch nếu còn mở (`workbenchCloseButton || powerCloseButton || powerButton("Close")`).
  2. Tăng `rewardBoxFailCount`; nếu `>= 3` -> đặt `rewardBoxNextCheck = now + 300000` (5 phút) và reset `rewardBoxFailCount = 0`; ngược lại đặt `rewardBoxNextCheck = now + 15000` (15 giây).
  3. Ghi log tiếng Việt mức `warn`, gán `rewardBoxTask = null`.

## 3. RewardPopupState (Xử lý tức thời trong `src/core/dialogs.js`)

| Trạng thái nhận diện | Điều kiện DOM trên dialog trên cùng | Hành động |
| --- | --- | --- |
| `Tap to open` | Leaf label khớp `/^Tap\s+to\s+open$/i` (khi `auto-reward-box` bật hoặc đang ở `Daily Reward`) | Bấm vùng rương / container `cursor-pointer` (tối đa 3 lần, giãn cách 5s). |
| `BoxOpening animation` | Có `<canvas>` trong vùng mở thưởng, chưa có `Tap to open` / `Tap to collect` / nút `Claim`, không phải `dailyAlreadyClaimed` | Giữ chờ (trả `true`), cập nhật `status`, KHÔNG cho rơi xuống `auto-close-dialog`. |
| `Ready to collect / claim` | Có `Tap to collect` hoặc nút `Claim` / `Continue` / `Open gift` / `Close` thuộc nhóm popup thưởng hợp lệ | Bấm bằng `simClick` (nút) hoặc `simPointerClick` (`Tap to collect`), tối đa 3 lần cách nhau 5s. |
| `Gated off` | `#auto-reward-box` đang tắt và popup thuộc nhóm hộp thưởng chung (không phải `Daily Reward` / `Player Gifts` / `Marketplace` / `Bee Swarm`) | Trả `false`, không tự bấm nhận (vẫn không đóng nhầm nếu đang chờ). |

## 4. Cài đặt UI (`sfl-auto-farmer-settings-v1`)

| Control ID | Kiểu | Mặc định | Lưu trữ |
| --- | --- | --- | --- |
| `auto-reward-box` | `checkbox` | `true` (checked) | Tự động lưu qua `saveSettings()` / khôi phục qua `restoreSettings()` & `parseSettingsBackup()`. Backup cũ không có key này sẽ giữ nguyên mặc định `checked = true`. |
