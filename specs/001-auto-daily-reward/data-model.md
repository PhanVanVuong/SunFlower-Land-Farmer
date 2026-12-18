# Data Model: Tự Động Nhận Daily Reward & Hộp Thưởng v3.1.6

**Feature**: `001-auto-daily-reward`  
**Date**: 2026-12-18

## 1. DailyRewardEligibility (Read-only từ `gameState`)

Nguồn dữ liệu: `gameService.getSnapshot().context.state`

| Field | Type | Source in GameState | Validation / Rule |
|---|---|---|---|
| `bumpkinExperience` | `number` | `game.bumpkin?.experience ?? 0` | Hữu hạn, mặc định `0` |
| `ascensionLevel` | `number` | `game.island?.ascensionLevel ?? 0` | Số nguyên ≥ 0 |
| `collectedAt` | `number \| null` | `game.dailyRewards?.chest?.collectedAt ?? null` | Timestamp ms UTC; `null` nghĩa là chưa từng nhận |
| `streaks` | `number` | `game.dailyRewards?.streaks ?? 0` | Số ngày chuỗi hiện tại |
| `isUnlocked` | `boolean` | `ascensionLevel >= 1 \|\| bumpkinExperience >= 22` | Phải `true` mới đủ điều kiện |
| `isReady` | `boolean` | `isUnlocked && (!collectedAt \|\| utcDay(collectedAt) !== utcDay(now))` | Điều kiện kích hoạt task |

## 2. DailyRewardTask (Runtime State Machine trong `src/modules/daily-reward.js`)

Biến module: `let dailyRewardTask = null;` (bắt buộc reset về `null` trong `stop()`).

| Field | Type | Description |
|---|---|---|
| `stage` | `"open" \| "tab" \| "claim" \| "verify" \| "close"` | Giai đoạn hiện tại theo chuẩn Unified Building Task Runner |
| `at` | `number` | Timestamp ms lần chuyển stage gần nhất (dùng cho timeout 18–20s và `taskGuardCaptcha`) |
| `beforeCollectedAt` | `number \| null` | Snapshot `dailyRewards.chest.collectedAt` trước khi bấm `Claim` để xác nhận thay đổi state |
| `utcDay` | `string` | Chuỗi `YYYY-MM-DD` UTC của phiên nhận thưởng |
| `captchaInterrupted` | `boolean?` | Cờ do `taskGuardCaptcha` gắn khi CAPTCHA xen ngang |
| `closeSent` | `boolean?` | Đánh dấu đã gửi bấm nút đóng nếu cần đóng LetterBox thủ công |

### State Transitions

```text
[idle] --(isDailyRewardReady && !busy && now >= dailyRewardReadyAt)--> open
  open   --(openPhaserModal("letterBox") hoặc DOM fallback OK)-------> tab
  tab    --(thấy nút Claim hoặc đã ở tab Daily Gift)-----------------> claim
  tab    --(bấm tab "Daily Gift" thành công)-------------------------> claim
  claim  --(bấm nút "Claim" thành công)------------------------------> verify
  claim  --(phát hiện đã nhận rồi trong ngày / không có Claim)-------> close
  verify --(collectedAt đổi sang hôm nay || dialog chuyển DailyRewardBox)--> [done / handoff to dialogs.js]
  close  --(đóng LetterBox xong)-------------------------------------> [idle]
  any    --(timeout > 20s / lỗi)-------------------------------------> [idle + tăng failCount / backoff]
```

## 3. DailyRewardSchedulerState (Biến lịch & chống lặp)

| Variable | Type | Default | Description |
|---|---|---|---|
| `dailyRewardLastUtcDay` | `string` | `""` | Ngày UTC gần nhất quan sát được để phát hiện thời điểm bước qua 00:00 UTC |
| `dailyRewardReadyAt` | `number` | `0` | Mốc thời gian sớm nhất được phép mở LetterBox (áp dụng jitter 15–60s khi rollover qua 00:00 UTC) |
| `dailyRewardNextCheck` | `number` | `0` | Mốc cooldown/backoff giữa các lần thử lại |
| `dailyRewardFailCount` | `number` | `0` | Số lần thất bại liên tiếp trong chu kỳ hiện tại (reset về `0` khi thành công hoặc sang ngày UTC mới; đạt 3 → backoff 5 phút) |

## 4. RewardBoxDialogState (`src/core/dialogs.js`)

| Structure | Key | Value | Description |
|---|---|---|---|
| `dailyRewardActions` | `Element` (dialog) | `{ actionKey, at, count }` | Theo dõi lượt bấm cho từng giai đoạn (`Claim`, `Continue`, `Tap to collect`, `Close`); cooldown 5000ms, tối đa 3 lần |
| `openedRewardBoxes` | `Element` (dialog) | `{ at, count }` | Theo dõi lượt bấm `Tap to open` cho `InventoryBox`; cooldown 5000ms, tối đa 3 lần |

### Phân loại trạng thái hộp thoại Daily Reward / Reward Box

1. **DailyRewardClaim — Chưa nhận**: có tiêu đề `Daily Reward` + nút `Claim` khả dụng → bấm `Claim`.
2. **DailyRewardClaim — Đã nhận rồi**: có tiêu đề `Daily Reward`, không có `Claim`/`Continue`/`Tap to collect`/`Tap to open`, và khớp chữ đã nhận (`come back tomorrow` / `return tomorrow` / `claimed` + `time left` hoặc không có `<canvas>`) → đóng modal an toàn.
3. **DailyRewardBox — Đang chạy hoạt ảnh**: có tiêu đề `Daily Reward` + có `<canvas>` (chưa hiện `Tap to collect`) → giữ nguyên và chờ, không đóng.
4. **DailyRewardBox / InventoryBox — Sẵn sàng thu**: có dòng lá `Tap to collect` → bấm vào vùng container/label tương tác (`simPointerClick`).
5. **InventoryBox — Chờ mở**: có dòng lá `Tap to open` → chuyển cho `tryOpenRewardBox` bấm vùng container/label tương tác (`simPointerClick` / `simClick`).

## 5. UI Setting (`#auto-daily-reward`)

| Attribute | Value |
|---|---|
| DOM `id` | `auto-daily-reward` |
| Input type | `checkbox` |
| Default | `checked` (`true`) |
| `data-ui-only` | Không gắn (được lưu vào `sfl-auto-farmer-settings-v1` và JSON backup) |
| Backward compatibility | Khi nhập JSON backup cũ không có key `auto-daily-reward`, giữ mặc định `true` |
