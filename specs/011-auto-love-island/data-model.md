# Data Model: Tự Động Chơi Love Island & Mở Hộp Thưởng Ngay Khi Gặp (`011-auto-love-island`)

**Date**: 2026-12-30  
**Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/011-auto-love-island/spec.md)  
**Research**: [research.md](file:///e:/sunflower-land-famer/specs/011-auto-love-island/research.md)

---

## 1. Thực thể nguồn từ Game State (`gameService` & `mmoService`)

### 1.1 `FloatingIslandScheduleWindow`
Đọc từ `game.floatingIsland.schedule[]`:
- `startAt: number` — Epoch ms bắt đầu mở đảo.
- `endAt: number` — Epoch ms đóng đảo.
- **Validation**: Hợp lệ khi `Number.isFinite(startAt) && Number.isFinite(endAt) && now >= startAt && now <= endAt`.

### 1.2 `FloatingIslandPrizeClaim`
Đọc từ `game.floatingIsland.prizeClaims[]`:
- `claimedAt: number` — Epoch ms thời điểm nhận thưởng.
- `amount: number` — Số Love Charm (`0` đối với trò thưởng item hoặc server-paid box/coins).
- `game?: LoveIslandGameId` — Tên trò chơi (`"love_boulder" | "love_kraken" | "love_push" | "love_buttons" | "love_dilemma" | "petal_puzzle"`).
- `roundId?: number` — Mã vòng chơi đã nhận.
- **Validation**: Thuộc ngày UTC hiện tại khi `new Date(claimedAt).toISOString().slice(0, 10) === new Date(now).toISOString().slice(0, 10)`.

### 1.3 `LoveIslandGameId` & Lịch xoay vòng UTC
- `LOVE_ISLAND_DAILY_GAMES` (theo `new Date(now).getUTCDay()`):
  - `0` (CN), `2` (T3), `5` (T6) → `"love_kraken"`
  - `1` (T2), `3` (T4), `4` (T5), `6` (T7) → `"love_boulder"`
- `LOVE_ISLAND_CENTRE_PUZZLE_ROTATION` (theo `Math.floor(now / 86400000) % 2`):
  - `0` → `"love_push"`
  - `1` → `"love_buttons"`
- **Priority Order**: `[crowdGame, centrePuzzle]` — loại bỏ các trò đã có trong `prizeClaims` của ngày UTC hiện tại.

### 1.4 `LoveIslandServerCandidate`
Đọc từ `mmoService.getSnapshot().context.availableServers[]`:
- `id: string` — Định danh máy chủ (vd. `"sunflorea_bliss"`, `"sunflorea_dream"`, `"sunflorea_oasis"`, ...).
- `name: string` — Tên hiển thị của máy chủ.
- `population: number` — Số người đang kết nối hiện tại.
- `purpose: string` — Mục đích máy chủ (`"Chill & Chat"` / `"Trading"`).
- **Constraint**: `LOVE_ISLAND_SERVER_MAX_PLAYERS = 125`; chỉ chọn máy chủ có `population < 125`, `id !== currentServerId`, `!triedServers.has(id)` và `population > currentPopulation`.

### 1.5 `LoveIslandBoxState`
Đọc từ `game.inventory` và `game.rewardBoxes`:
- `LOVE_ISLAND_BOX_NAMES = ["Bronze Love Box", "Bronze Food Box"]`.
- Trạng thái mỗi hộp `name`:
  - **Unopened**: `Number(game.inventory?.[name] ?? 0) >= 1` và chưa có `game.rewardBoxes?.[name]?.spunAt`.
  - **Spinning / Pending Save**: `Boolean(game.rewardBoxes?.[name]?.spunAt)` và chưa có `game.rewardBoxes?.[name]?.reward`.
  - **Ready to Acknowledge**: `Boolean(game.rewardBoxes?.[name]?.reward)`.

---

## 2. Thực thể trạng thái nội bộ của Bot (`src/modules/love-island.js`)

### 2.1 Biến module-level
- `loveIslandTask: LoveIslandTaskState | null` — Phiên Love Island đang chạy (dọn về `null` trong `stop()`).
- `loveIslandNextCheck: number` — Epoch ms sớm nhất được phép kiểm tra vào đảo lại (đặt `now + 300000` sau khi hết 5 phút chưa xong hoặc gặp lỗi; reset `0` trong `stop()`).
- `loveIslandBoxActionAt: number` — Epoch ms lần gần nhất gửi lệnh mở/xác nhận hộp (throttle 2000 ms; reset `0` trong `stop()`).

### 2.2 `LoveIslandTaskState`
| Trường | Kiểu | Mô tả |
|---|---|---|
| `stage` | `"navigate" \| "wait_scene" \| "play" \| "switch_server" \| "open_box" \| "return_farm"` | Giai đoạn hiện tại của phiên |
| `visitStartedAt` | `number` | Epoch ms bắt đầu tính quỹ 5 phút (cộng bù thời gian bị đóng băng khi gặp CAPTCHA) |
| `at` | `number` | Epoch ms chuyển giai đoạn gần nhất (dùng cho timeout từng bước) |
| `captchaInterrupted` | `boolean` | Đánh dấu bị CAPTCHA xen ngang |
| `captchaPausedAt` | `number \| null` | Mốc bắt đầu tạm dừng do CAPTCHA (`null` khi không bị chặn) |
| `activeGame` | `"love_boulder" \| "love_kraken" \| "love_push" \| "love_buttons" \| null` | Trò chơi đang ưu tiên thực hiện |
| `triedServers` | `Set<string>` | Danh sách `serverId` đã đứng hoặc đã chuyển thử trong lượt này (chống lặp vòng) |
| `targetServerId` | `string \| null` | Máy chủ mục tiêu đang chờ kết nối khi `stage === "switch_server"` |
| `lastBoulderHitAt` | `number` | Mốc cú đập `Love Boulder` gần nhất (ép nhịp ≥ 300 ms) |
| `lastServerCheckAt` | `number` | Mốc đánh giá dân số phòng gần nhất (tránh check quá dày) |
| `crowdStallSince` | `number \| null` | Mốc bắt đầu không thấy tiến triển cho `Love Boulder` / `Love Kraken` |
| `crowdLastProgress` | `number \| null` | Giá trị `hitsRemaining` (Boulder) hoặc `progress` (Kraken) lần gần nhất |
| `pendingDelayMs` | `number` | Độ trễ đề xuất cho `tick()` tiếp theo (`100` / `300` / `500` ms) |
| `returnReason` | `string` | Lý do quay về farm (`"done" \| "timeout" \| "closed" \| "error"`) |
| `returnSentAt` | `number` | Mốc gửi lệnh quay về `#/` |
| `initialFarmUrl` | `string` | Lưu `initialURL` trước khi rời farm để đối chiếu khi trở về |

### 2.3 `LoveIslandSettingsControl`
- Control ID: `"auto-love-island"` (`<input id="auto-love-island" type="checkbox">`, mặc định `checked = false`).
- Vị trí lưu trữ: `localStorage["sfl-auto-farmer-settings-v1"].controls["auto-love-island"]` (`boolean`).
- Tương thích ngược: Khi khôi phục bản sao lưu JSON cũ qua `parseSettingsBackup()` chưa có khóa `"auto-love-island"`, control giữ giá trị mặc định `false`, không phát sinh lỗi.

---

## 3. Máy trạng thái chuyển đổi (`LoveIslandTaskState.stage`)

```text
[Farm Idle]
   │  (auto-love-island ON, đảo mở, còn trò chưa claim UTC, now >= loveIslandNextCheck, farm rảnh)
   ▼
[navigate] ──(gọi navigateTo("/world/love_island") / location.hash = "#/world/love_island")──► [wait_scene]
                                                                                                    │
   ┌───────────────────────────(quá 20s không thấy scene/MMO)───────────────────────────────────────┘
   ▼                                                                                                │ (scene + MMO ready,
[return_farm] ◄───────(đủ 2 trò xong / hết 5 phút / đảo đóng lịch)───────────┐                      │  đóng popup petal_clue)
   │                                                                         │                      ▼
   │ (location.hash = "#/" & farm đã mount lại)                              ├─────────────────── [play]
   ▼                                                                         │                 ▲    │    ▲
[Farm Idle]                                                                  │                 │    │    │
   (nếu còn trò chưa xong → loveIslandNextCheck = now + 300000)              │   (phòng vắng)  │    │    │ (có Bronze Love/Food Box)
                                                                             │        ┌────────┘    │    └────────┐
                                                                             │        ▼             │             ▼
                                                                             │ [switch_server]      │        [open_box]
                                                                             │   (top 1/2 chưa đầy) │    (opened → SAVE →
                                                                             │        │             │     acknowledged → SAVE)
                                                                             │        └─────────────┴─────────────┘
```

### Quy tắc bất biến (Invariants)
1. **CAPTCHA Freeze**: Khi `errorDialogSnapshot().blocked === true` ở bất kỳ `stage` nào → gọi `releaseLoveIslandKeys(scene)`, lưu `captchaPausedAt ??= now`, trả về `true` (giữ task sống, không trừ thời gian vào quỹ 5 phút). Khi hết block → `visitStartedAt += (now - captchaPausedAt)`, `captchaPausedAt = null`.
2. **Immediate Box Open**: Ngay cả trong `stage === "play"`, nếu phát hiện `Bronze Love Box` hoặc `Bronze Food Box` trong `inventory` hoặc `rewardBoxes`, mở/xác nhận ngay lập tức mà không cần đợi quay về farm.
3. **Key Release Guarantee**: Mọi chuyển trạng thái rời `play` (`switch_server`, `open_box`, `return_farm`, CAPTCHA, `stop()`) đều PHẢI gọi `releaseLoveIslandKeys(scene)`.
