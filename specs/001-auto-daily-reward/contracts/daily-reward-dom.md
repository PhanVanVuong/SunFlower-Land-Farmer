# Interface Contract: Sunflower Land v3.1.6 Daily Reward & Reward Box DOM/Bridge

**Feature**: `001-auto-daily-reward`  
**Verified Against**: `sunflower-land/sunflower-land@v3.1.6-fast-reward-boxes` (PR #8200)

## 1. Game State Read Contract (`gameService.getSnapshot().context.state`)

```ts
interface GameDailyRewardSlice {
  bumpkin?: { experience?: number };
  island?: { ascensionLevel?: number };
  dailyRewards?: {
    streaks?: number;
    chest?: {
      code?: number;
      collectedAt?: number; // epoch ms
    };
  };
}
```

- **Level 3 Gate**: `(island?.ascensionLevel ?? 0) >= 1 || Number(bumpkin?.experience ?? 0) >= 22`
- **UTC Day Key**: `new Date(ms).toISOString().slice(0, 10)`
- **Ready**: `isUnlocked && (!dailyRewards || utcDay(dailyRewards.chest?.collectedAt ?? 0) !== utcDay(now))`

## 2. Phaser Modal Bridge Contract

- **Open Mailbox**: `openPhaserModal(nodes, "letterBox")`
  - Verified in `FarmModals.tsx`: `<LetterBoxModals isOpen={open?.name === "letterBox"} onClose={close} />`
- **Legacy DOM Fallback** (chỉ dùng khi không có Phaser bridge):
  - Tìm phần tử hộp thư khả dụng trên đảo nếu có; nếu không tìm thấy thì ghi trạng thái và backoff (không bấm bừa lên bản đồ).

## 3. DOM Interaction Contract

### 3.1 `LetterBoxModals`
- **Tabs**: `News` (`news`), `Daily Gift` (`dailyGift`, icon `gift.png`), `Community` (`community`).
- **Switch Tab**: tìm tab khớp chữ `Daily Gift` (ưu tiên phần tử hiển thị và bấm được trong `dialog` qua `powerButton(dialog, "Daily Gift")` hoặc leaf text match trong tab bar).

### 3.2 `DailyRewardClaim`
- **Claimable State**:
  - Có nhãn `Daily Reward` (`t("dailyReward.title")`).
  - Có nút `<Button>` chứa chữ `Claim` (`t("dailyReward.claim")`), không bị `disabled`.
  - Khi bấm `Claim`: game tự gọi `dailyReward.claimed` + `CONTINUE`, gọi `setDailyRewardOpening(...)`, và gọi `onClaimed()` đóng `LetterBoxModals`.
- **Already Claimed State**:
  - Có nhãn `Daily Reward`.
  - Không có nút `Claim` khả dụng.
  - Có đoạn chữ `Come back tomorrow` / `Return tomorrow` (`t("dailyReward.returnTomorrow")`) kèm bộ đếm thời gian (`stopwatch`).

### 3.3 `BoxOpening` (`DailyRewardBox` & `InventoryBox`)
```html
<div class="flex flex-col items-center cursor-pointer select-none">
  <!-- DailyRewardBox có title "Daily Reward"; InventoryBox không có title -->
  <canvas class="pointer-events-none" ...></canvas>
  <div class="min-h-16 flex flex-col items-center gap-2">
    <!-- InventoryBox chưa mở: -->
    <span>Tap to open</span>
    <!-- Sau khi reveal xong (cả DailyRewardBox & InventoryBox): -->
    <div class="grid ...">...prizes...</div>
    <span class="text-xs text-white">Tap to collect</span>
  </div>
</div>
```
- **Opening (`Tap to open`)**: `<canvas>` có `pointer-events-none` và không còn `<img>` rương trước khi mở; điểm bấm hợp lệ là container `cursor-pointer` (qua `clickableElement(label)`) hoặc chính `label` / `panel` (`hitPoint`).
- **Animating (`DailyRewardBox`, `!isRevealed`)**: có `Daily Reward` + `<canvas>`, chưa có `Tap to collect` → chờ, không đóng modal.
- **Collecting (`Tap to collect`)**: bấm vào vùng tương tác của container/label bằng `simPointerClick`.

## 4. UI Control Contract (`#sfl-auto-farmer` Shadow DOM)

- Control ID: `#auto-daily-reward` (`<input id="auto-daily-reward" type="checkbox" checked>`)
- Vị trí: trong `<details id="general-settings">` ngay cạnh `#auto-close-dialog`.
- Persistence: tự động lưu/khôi phục qua `localStorage["sfl-auto-farmer-settings-v1"]` và `parseSettingsBackup`.
