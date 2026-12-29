# Tasks: Tự Động Chơi Love Island & Mở Hộp Thưởng Ngay Khi Gặp

**Input**: Design documents from `/specs/011-auto-love-island/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/love-island.md`, `quickstart.md`

**Tests**: Bắt buộc theo Hiến pháp Nguyên tắc VI (mọi hàm thuần, máy trạng thái, UI/runtime phải có unit test trong `tests/*.test.cjs` và vượt qua `node scripts/build.js --verify`).

**Organization**: Các tác vụ được nhóm theo từng User Story (`US1`–`US5`) để triển khai và kiểm thử độc lập từng lát chức năng.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc tác vụ chưa hoàn thành)
- **[Story]**: User Story tương ứng (`US1`..`US5`)
- Mọi mô tả tác vụ đều nêu rõ đường dẫn tệp cụ thể.

## Path Conventions

- **Single project (Userscript mô-đun)**: `src/`, `scripts/`, `tests/` tại thư mục gốc `e:\sunflower-land-famer`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Tạo khung mô-đun mới, đăng ký vào `MANIFEST` đúng ranh giới slice an toàn và chuẩn bị harness kiểm thử.

- [X] T001 Tạo khung mô-đun `src/modules/love-island.js` (không có side-effect top-level, mở đầu bằng `const LOVE_ISLAND_VISIT_LIMIT_MS = 300000;` để giữ ổn định ranh giới slice test) và đăng ký `"src/modules/love-island.js"` vào mảng `MANIFEST` trong `scripts/build.js` nằm giữa `src/modules/crafting-box.js` và `src/modules/daily-reward.js`.
- [X] T002 [P] Tạo khung bộ kiểm thử `tests/love-island.test.cjs` cắt lát `const LOVE_ISLAND_VISIT_LIMIT_MS =` đến `const DAILY_REWARD_LEVEL_3_XP =` từ `sunflower_land_auto_farmer.js` kèm harness mock `Date`, `location`, `gameService`, `mmoService` và `LoveIslandScene`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Hạ tầng lõi bắt buộc phải hoàn tất trước khi triển khai các User Story (lịch & xoay vòng UTC, resolver `LoveIslandScene` tập trung, điều khiển phím & khung máy trạng thái `tickLoveIsland`).

**⚠️ CRITICAL**: Không triển khai các User Story trước khi hoàn thành giai đoạn này.

- [X] T003 Triển khai các hằng số xoay vòng UTC và hàm thuần (`getActiveLoveIslandSchedule`, `loveIslandDailyCrowdGame`, `loveIslandDailyCentrePuzzle`, `getLoveIslandClaimsToday`, `loveIslandPendingGames`) trong `src/modules/love-island.js`, tuân thủ ràng buộc tại `data-model.md` (`FloatingIslandScheduleWindow.startAt`, `FloatingIslandScheduleWindow.endAt`, `FloatingIslandPrizeClaim.claimedAt`, `FloatingIslandPrizeClaim.amount`, `FloatingIslandPrizeClaim.game`, `FloatingIslandPrizeClaim.roundId`, `LoveIslandGameId`).
- [X] T004 Triển khai bộ giải mã runtime tập trung gắn nhãn `UNVERIFIED` (`findWorldMmoService`, `findLoveIslandScene`, `resolveLoveIslandSceneApi`), điều khiển phím đi bộ (`computeLoveIslandWalkKeys`, `applyLoveIslandWalkKeys`, `releaseLoveIslandKeys`) và đóng hộp thoại hướng dẫn `petal_clue` (`closeLoveIslandNoticeboard`) trong `src/modules/love-island.js`.
- [X] T005 Khai báo biến trạng thái mô-đun (`loveIslandTask`, `loveIslandNextCheck`, `loveIslandBoxActionAt`) và khung máy trạng thái `tickLoveIsland` (điều kiện rảnh trên nông trại, điều hướng `#/world/love_island` ↔ `#/`, vòng đời `navigate` / `wait_scene` / `play` / `return_farm`, giới hạn 5 phút và cooldown 5 phút) trong `src/modules/love-island.js`, tuân thủ ràng buộc tại `data-model.md` (`LoveIslandTaskState.stage`, `LoveIslandTaskState.visitStartedAt`, `LoveIslandTaskState.at`, `LoveIslandTaskState.activeGame`, `LoveIslandTaskState.pendingDelayMs`, `LoveIslandTaskState.returnReason`, `LoveIslandTaskState.returnSentAt`, `LoveIslandTaskState.initialFarmUrl`).

**Checkpoint**: Hạ tầng Love Island sẵn sàng — có thể triển khai từng User Story độc lập.

---

## Phase 3: User Story 1 - Tự động vào Love Island và hoàn thành trò chơi cộng đồng hằng ngày (`Love Boulder` / `Love Kraken`) (Priority: P1) 🎯 MVP

**Goal**: Tự canh lịch mở đảo khi nông trại rảnh, bay sang `#/world/love_island`, đóng hộp thoại hướng dẫn mở đầu, và ưu tiên hoàn thành `Love Boulder` (đập liên tục 1 hit / 300 ms rồi claim trong cửa sổ 5 giây) hoặc `Love Kraken` (kéo đúng vùng mục tiêu ≤ 18° ở nhịp 100 ms rồi chờ nhận thưởng).

**Independent Test**: Mô phỏng lịch mở đảo vào ngày `Love Boulder` hoặc `Love Kraken` khi chưa claim trong ngày UTC; xác nhận chờ nông trại rảnh, di chuyển sang `#/world/love_island`, đóng `petal_clue`, đập đúng nhịp 300 ms / kéo đúng vùng mục tiêu và nhận thưởng thành công.

- [X] T006 [US1] Triển khai chiến lược chơi thật `Love Boulder` (đi vào điểm đứng `{ x: 620, y: 392 }` trong tầm `BOULDER_REACH = 50`, đập liên tục đúng nhịp 1 hit / 300 ms, bấm nhận thưởng ngay trong cửa sổ 5 giây khi `round.broken`) trong `src/modules/love-island.js`, tuân thủ ràng buộc tại `data-model.md` (`LoveIslandTaskState.lastBoulderHitAt`, `LoveIslandTaskState.crowdStallSince`, `LoveIslandTaskState.crowdLastProgress`).
- [X] T007 [US1] Triển khai `isLoveKrakenRingOnTarget` và chiến lược chơi thật `Love Kraken` (nhả phím suốt `krakenWalk`, canh độ lệch góc vòng quay ≤ 18° ở nhịp 100 ms để kéo hợp lệ, chờ `round.caught` tự nhận thưởng) trong `src/modules/love-island.js`.
- [X] T008 [US1] Bổ sung unit test cho lịch mở đảo, xoay vòng UTC, ưu tiên Crowd game trước, nhịp đập `Love Boulder` 1 hit / 300 ms + nhận thưởng trong cửa sổ 5 giây, và canh vòng `Love Kraken` trong `tests/love-island.test.cjs`.

**Checkpoint**: User Story 1 (MVP) hoạt động độc lập và kiểm thử được hoàn chỉnh.

---

## Phase 4: User Story 2 - Hoàn thành câu đố trung tâm hằng ngày (`Lover's Push` / `Love Buttons`) và quay về nông trại (Priority: P1)

**Goal**: Chuyển ngay sang `Lover's Push` hoặc `Love Buttons` sau khi xong (hoặc đã nhận sẵn) trò chơi cộng đồng trong cùng lượt 5 phút để lấy `1 Bronze Love Box`; tự quay về `#/` ngay khi xong cả 2 trò (không vào lại trong ngày UTC) hoặc khi hết 5 phút (kèm cooldown 5 phút).

**Independent Test**: Mô phỏng lượt chơi vào ngày `Lover's Push` hoặc `Love Buttons` khi Crowd game đã xong; xác nhận chọn đúng tảng đá/hướng đông người đẩy nhất hoặc nút trống gần nhất, thoát sớm về `#/` ngay khi xong cả 2 trò và thoát quá hạn 5 phút kèm cooldown 5 phút.

- [X] T009 [US2] Triển khai `pickLovePushTarget` và chiến lược chơi thật `Lover's Push` (chọn tảng đá chưa vào đích ưu tiên hướng đang có nhiều người đẩy nhất, áp sát phía ngược hướng đẩy và giữ phím hướng đẩy vào đá) trong `src/modules/love-island.js`.
- [X] T010 [US2] Triển khai `pickLoveButtonTarget` và chiến lược chơi thật `Love Buttons` (chọn nút chưa có người khác đứng gần nhất, di chuyển tới tâm ô và đứng giữ tới khi `round.solved`), đồng thời hoàn tất tự thoát về `#/` ngay khi xong đủ 2 trò hoặc hết 5 phút / đóng lịch mở đảo trong `src/modules/love-island.js`.
- [X] T011 [US2] Bổ sung unit test cho `pickLovePushTarget`, `pickLoveButtonTarget`, chuyển tiếp Crowd → Centre, thoát sớm về farm khi xong cả 2 trò (không vào lại trong ngày UTC), và thoát quá hạn 5 phút kèm cooldown 5 phút trong `tests/love-island.test.cjs`.

**Checkpoint**: User Story 1 và User Story 2 đều hoàn chỉnh — bot lấy đủ cả 2 phần thưởng hằng ngày và tự quay về farm an toàn.

---

## Phase 5: User Story 3 - Tự động đổi sang máy chủ đông người khi phòng vắng (Priority: P2)

**Goal**: Khi phòng hiện tại quá vắng không đủ người giải trò đang chơi, tự động chuyển sang máy chủ đông nhất chưa đầy (`population < 125`), hoặc máy chủ đông thứ hai nếu máy chủ đông nhất đã đầy / trùng hiện tại / đã thử trong lượt, chống nhảy lặp vòng.

**Independent Test**: Mô phỏng danh sách máy chủ nhiều người chơi với các mức dân số khác nhau (đầy 125, hiện tại vắng, top 1 và top 2); xác nhận chọn đúng máy chủ mục tiêu, bỏ qua máy chủ đầy hoặc đã thử, và không nhảy lặp vòng.

- [X] T012 [US3] Triển khai `shouldSwitchLoveIslandServer`, `pickBestLoveIslandServer` và giai đoạn `switch_server` (lưu `mmo_server`, gửi `CHANGE_SERVER` / `PICK_SERVER` tới `mmoService`, lưu danh sách đã thử chống lặp vòng, chờ `joined` tối đa 15 giây) trong `src/modules/love-island.js`, tuân thủ ràng buộc tại `data-model.md` (`LoveIslandServerCandidate.id`, `LoveIslandServerCandidate.name`, `LoveIslandServerCandidate.population`, `LoveIslandServerCandidate.purpose`, `LoveIslandTaskState.triedServers`, `LoveIslandTaskState.targetServerId`, `LoveIslandTaskState.lastServerCheckAt`).
- [X] T013 [US3] Bổ sung unit test cho ngưỡng phòng vắng theo từng trò, chọn máy chủ đông nhất chưa đầy (< 125), fallback sang máy chủ đông thứ hai khi máy chủ #1 đầy/trùng/đã thử, và chống nhảy lặp vòng trong `tests/love-island.test.cjs`.

**Checkpoint**: User Story 3 hoạt động độc lập, tự tìm phòng đông người an toàn không lặp vòng.

---

## Phase 6: User Story 4 - Tự động mở hộp thưởng ngay khi nhận được (Priority: P2)

**Goal**: Tự động mở ngay `Bronze Love Box` và `Bronze Food Box` qua `rewardBox.opened` + `SAVE` → chờ `reward` → `rewardBox.acknowledged` + `SAVE` ngay khi xuất hiện (kể cả khi đang ở `#/world/love_island`), không cần đợi quay về nông trại.

**Independent Test**: Mô phỏng `Bronze Love Box` / `Bronze Food Box` xuất hiện trong `inventory` hoặc `rewardBoxes` ngay khi đang ở Love Island; xác nhận mở hộp và thu nhận phần thưởng đúng 1 lần với throttle 2000 ms, không kẹt khi trò cộng đồng thưởng xu.

- [X] T014 [US4] Triển khai `nextLoveIslandBoxAction` và luồng mở hộp tức thì (`rewardBox.opened` + `SAVE` → chờ `reward` → `rewardBox.acknowledged` + `SAVE` với throttle 2000 ms) chạy ngay trong `tickLoveIsland` (trên `#/world/love_island`) lẫn khi rảnh trên farm trong `src/modules/love-island.js`, tuân thủ ràng buộc tại `data-model.md` (`LoveIslandBoxState`).
- [X] T015 [US4] Bổ sung unit test cho tự mở ngay `Bronze Love Box` / `Bronze Food Box`, throttle chống gửi trùng, chờ `SAVE` khi đang `spunAt`, và không chờ hộp khi trò cộng đồng trả xu trong `tests/love-island.test.cjs`.

**Checkpoint**: User Story 4 hoàn chỉnh — hộp thưởng mở ngay lập tức không tồn đọng.

---

## Phase 7: User Story 5 - Công tắc điều khiển trên bảng Cài đặt, bảo vệ phiên & tương thích cấu hình (Priority: P3)

**Goal**: Gắn công tắc mặc định tắt `#auto-love-island` vào tab Cài đặt, hỗ trợ `#start`, chấm xanh tab, tương thích ngược `parseSettingsBackup`, đóng băng quỹ 5 phút khi gặp CAPTCHA, hoãn `checkAutoReload()` khi đang ở đảo, và dọn sạch trạng thái + nhả phím trong `stop()`.

**Independent Test**: Bật riêng `#auto-love-island` và bấm `#start`, kiểm tra đèn báo tab Cài đặt, nhập JSON backup phiên bản cũ, kiểm tra `checkAutoReload()` hoãn khi `loveIslandTask` đang chạy, kiểm tra CAPTCHA freeze quỹ 5 phút và `stop()` dọn sạch state + phím.

- [X] T016 [P] [US5] Thêm checkbox mặc định tắt `#auto-love-island` ngay sau `#auto-reward-box` trong tab Cài đặt tại `src/ui/panel-markup.js`, tuân thủ ràng buộc tại `data-model.md` (`LoveIslandSettingsControl.id`).
- [X] T017 [P] [US5] Thêm mô tả toggle `"auto-love-island"` và bổ sung `uiEl("auto-love-island")?.checked` vào `syncPanelTabDots()` (tab `settings`) trong `src/ui/panel-controls.js`.
- [X] T018 [P] [US5] Thêm `loveIslandTask` vào `hasActiveBlockingTask()` và bổ sung nhả phím `releaseLoveIslandKeys()` cùng reset `loveIslandTask`, `loveIslandNextCheck`, `loveIslandBoxActionAt` trong `stop()` tại `src/core/runtime.js`.
- [X] T019 [US5] Tích hợp `tickLoveIsland` vào `src/core/loop.js` (chạy active task trước `waitForDialog()` với `nextDelay = loveIslandTask.pendingDelayMs || 500`, đóng băng quỹ 5 phút trong `pauseTaskTimers()`, thêm vào `busyModal` của Session Guard, gọi khi rảnh trên farm, và bổ sung `!uiEl("auto-love-island")?.checked` vào guard nút `#start`), tuân thủ ràng buộc tại `data-model.md` (`LoveIslandTaskState.captchaInterrupted`, `LoveIslandTaskState.captchaPausedAt`).
- [X] T020 [US5] Bổ sung unit test cho CAPTCHA freeze quỹ 5 phút trong `tests/love-island.test.cjs` và bổ sung test UI/runtime cho `#auto-love-island` (markup mặc định tắt, mô tả, tab dot, `#start`, `hasActiveBlockingTask`, `stop()`, khôi phục backup cũ qua `parseSettingsBackup`) trong `tests/ui-settings.test.cjs`.

**Checkpoint**: Toàn bộ 5 User Story đã tích hợp hoàn chỉnh vào panel, vòng lặp chính và cơ chế bảo vệ phiên.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Rà soát ngôn ngữ nhật ký, khối `UNVERIFIED`, phạm vi thay đổi, đóng gói phiên bản mới và xác minh toàn bộ bộ kiểm thử.

- [X] T021 Rà soát toàn bộ nhật ký hoạt động tiếng Việt có dấu (giữ nguyên tên trò chơi & hộp thưởng tiếng Anh), xác nhận khối `UNVERIFIED` trong `src/modules/love-island.js` và kiểm tra phạm vi thay đổi không chạm mã CAPTCHA solver hay `@match` production.
- [X] T022 Chạy `node scripts/build.js --version 1.5.56 --verify` và chạy kiểm chứng nhóm slice test liền kề theo `specs/011-auto-love-island/quickstart.md`, xác nhận `node --check sunflower_land_auto_farmer.js` và 100% unit test PASS.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Bắt đầu ngay (`T001`, `T002`).
- **Phase 2 (Foundational)**: Phụ thuộc Phase 1 — **CHẶN** toàn bộ User Story (`T003` → `T004` → `T005`).
- **Phase 3–7 (User Stories)**: Phụ thuộc Phase 2; triển khai tuần tự theo độ ưu tiên `US1` → `US2` → `US3` → `US4` → `US5` (riêng `T016`, `T017`, `T018` của `US5` sửa các file độc lập nên có thể chạy song song).
- **Phase 8 (Polish)**: Phụ thuộc hoàn thành toàn bộ Phase 1–7 (`T021` → `T022`).

### Parallel Opportunities

- **Phase 1**: `T001` (`src/modules/love-island.js`, `scripts/build.js`) và `T002` (`tests/love-island.test.cjs`) có thể thực hiện song song.
- **Phase 7 (`US5`)**: `T016` (`src/ui/panel-markup.js`), `T017` (`src/ui/panel-controls.js`) và `T018` (`src/core/runtime.js`) sửa 3 file hoàn toàn độc lập, chạy song song trước khi tích hợp `T019` (`src/core/loop.js`) và kiểm thử `T020`.

### Parallel Example: Phase 7 (User Story 5)

```text
# Chạy song song 3 file UI & Runtime độc lập:
- T016 [P] [US5]: src/ui/panel-markup.js
- T017 [P] [US5]: src/ui/panel-controls.js
- T018 [P] [US5]: src/core/runtime.js

# Sau đó nối vòng lặp và chạy test:
- T019 [US5]: src/core/loop.js
- T020 [US5]: tests/love-island.test.cjs & tests/ui-settings.test.cjs
```

---

## Implementation Strategy

### MVP First (Phase 1–3: User Story 1)
1. Hoàn thành **Phase 1 (Setup)** và **Phase 2 (Foundational)**.
2. Hoàn thành **Phase 3 (US1 — Crowd game `Love Boulder` 1 hit / 300 ms & `Love Kraken`)** và chạy test độc lập.
3. Tại mốc này bot đã tự canh lịch mở đảo, bay sang `#/world/love_island`, đóng hướng dẫn và lấy được phần thưởng Crowd game hằng ngày.

### Incremental Delivery
1. **MVP (`US1`)** → Lấy thưởng Crowd game (`Love Boulder` / `Love Kraken`).
2. **+ `US2`** → Chơi tiếp `Lover's Push` / `Love Buttons` lấy `Bronze Love Box`, tự về farm khi xong 2 trò hoặc hết 5 phút + nghỉ 5 phút.
3. **+ `US3`** → Tự đổi sang server MMO đông nhất / đông thứ hai chưa đầy khi phòng vắng.
4. **+ `US4`** → Tự mở ngay `Bronze Love Box` / `Bronze Food Box` không cần đợi về farm.
5. **+ `US5` & Polish** → Công tắc `#auto-love-island`, CAPTCHA freeze, Auto-Reload guard, `stop()` cleanup, build `v1.5.56` và pass 100% unit tests.
