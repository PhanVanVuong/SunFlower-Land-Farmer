---

description: "Danh sách tác vụ triển khai tính năng Tự Động Nhận Hộp Quà & Airdrop"
---

# Tasks: Tự Động Nhận Hộp Quà & Airdrop

**Input**: Design documents from `specs/003-auto-claim-reward-box/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/reward-box-dom.md`, `quickstart.md`

**Tests**: Bắt buộc theo Hiến pháp dự án (Nguyên tắc VI) và `quickstart.md` — kiểm chứng bằng `node scripts/build.js --verify`.

**Organization**: Tác vụ được gom theo từng User Story để triển khai và kiểm thử độc lập từng lát cắt giá trị.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể thực hiện song song (khác tệp, không phụ thuộc tác vụ chưa xong)
- **[Story]**: Nhãn User Story tương ứng (`[US1]`, `[US2]`, `[US3]`)
- Mỗi tác vụ đều ghi rõ đường dẫn tệp cụ thể

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Chuẩn bị điểm nối mô-đun mới trong pipeline build và ranh giới slice test hiện hành

- [X] T001 Tạo khung tệp mô-đun mới `src/modules/reward-box.js` và đăng ký vào mảng `MANIFEST` (ngay sau `src/modules/player-gifts.js`, trước `src/core/loop.js`) trong `scripts/build.js`
- [X] T002 Cập nhật mốc `end` slice mô-đun trong `tests/player-gifts.test.cjs` sang hằng số mở đầu `const AIRDROP_TIMEOUT_MS =` của `src/modules/reward-box.js` để bảo toàn ranh giới kiểm thử

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Thiết lập checkbox điều khiển `#auto-reward-box` trên UI Shadow DOM và lưu trữ bền vững để cả US1, US2 và US3 cùng đọc thống nhất

**⚠️ CRITICAL**: Cần hoàn thành trước khi triển khai các nhánh kiểm tra `#auto-reward-box` ở US1 và US2

- [X] T003 [P] Thêm checkbox `#auto-reward-box` (mặc định `checked`, không gắn `data-ui-only="true"`, nhãn tiếng Việt theo `contracts/reward-box-dom.md` và `data-model.md` mục `auto-reward-box`) ngay dưới `#auto-daily-reward` trong `src/ui/panel-markup.js`
- [X] T004 [P] Thêm mô tả tiếng Việt cho `auto-reward-box` trong `optionDescriptions` và đảm bảo tương thích ngược lưu/khôi phục mặc định bật trong `src/ui/panel-controls.js`

**Checkpoint**: Checkbox `#auto-reward-box` đã sẵn sàng trong Shadow DOM và lưu trữ đồng bộ qua `sfl-auto-farmer-settings-v1`.

---

## Phase 3: User Story 1 - Tự động nhận Hộp quà / Airdrop rơi trên bản đồ nông trại (Priority: P1) 🎯 MVP

**Goal**: Tự động phát hiện, lọc bỏ Airdrop âm, mở lần lượt từng hộp quà Airdrop trên bản đồ nông trại (Phaser + fallback DOM), bấm `Claim`, chờ game xác nhận, đóng sạch hộp thoại và phục hồi an toàn khi timeout/CAPTCHA.

**Independent Test**: Chạy `node --test tests/reward-box.test.cjs` xác minh lọc `MapAirdrop`, máy trạng thái `open -> claim -> verify -> close`, nhận nhiều hộp liên tiếp với jitter 1,5–3s, đóng băng khi CAPTCHA, đóng modal khi timeout 20s và backoff 5 phút sau 3 lỗi.

### Implementation for User Story 1

- [X] T005 [US1] Cài đặt hàm thuần `isNegativeAirdrop`, `collectClaimableMapAirdrops` (tuân thủ ràng buộc `data-model.md`: `MapAirdrop.id`, `MapAirdrop.coordinates`, `MapAirdrop.items`, `MapAirdrop.sfl`, `MapAirdrop.coins`, `MapAirdrop.vipDays`) và helper backoff/jitter trong `src/modules/reward-box.js`
- [X] T006 [US1] Cài đặt máy trạng thái `tickRewardBox` (tuân thủ `data-model.md`: `RewardBoxTask.airdropId`, `RewardBoxTask.stage`, `RewardBoxTask.at`, `RewardBoxTask.openAttempts`, `RewardBoxTask.claimClicked`, `RewardBoxTask.captchaInterrupted`) với `openPhaserModal(nodes, "airdrop", { id })`, fallback click `img[src*="treasure_chest"]`, bấm `Claim`, xác nhận `airdropId` biến mất khỏi `game.airdrops`, đóng modal sạch, timeout 20s + backoff 5 phút sau 3 lỗi và thông báo tiếng Việt trong `src/modules/reward-box.js`
- [X] T007 [US1] Tích hợp `rewardBoxTask` và `tickRewardBox` vào vòng lặp `tick()` (nhánh đang chạy, nhánh rảnh, `pauseTaskTimers` khi CAPTCHA, và `busyModal` của Session Guard) trong `src/core/loop.js`
- [X] T008 [P] [US1] Dọn sạch `rewardBoxTask = null` và reset trạng thái chờ trong `stop()` ở `src/core/runtime.js`
- [X] T009 [P] [US1] Cập nhật các guard kiểm tra tác vụ đang bận ở `src/modules/daily-reward.js` và `src/modules/player-gifts.js` để không mở chồng modal khi `rewardBoxTask` đang chạy

### Tests for User Story 1

- [X] T010 [P] [US1] Viết bộ unit test cho `collectClaimableMapAirdrops`, `isNegativeAirdrop` và máy trạng thái `tickRewardBox` (Phaser open, DOM fallback, bỏ qua Airdrop âm, nhận nhiều hộp liên tiếp, CAPTCHA pause, timeout đóng modal + backoff 3 lỗi, tắt `#auto-reward-box`, bỏ qua khi `/visit/`) trong `tests/reward-box.test.cjs`

**Checkpoint**: User Story 1 hoạt động độc lập, tự nhận toàn bộ Airdrop hợp lệ trên bản đồ và vượt qua toàn bộ test trong `tests/reward-box.test.cjs`.

---

## Phase 4: User Story 2 - Tự bấm trọn luồng popup hộp quà / rương thưởng bật giữa chừng (Priority: P1)

**Goal**: Sửa triệt để các trường hợp popup hộp quà/rương thưởng bật giữa chừng không tự bấm được: giữ chờ hiệu ứng `<canvas>` của `BoxOpening` (`InventoryBox`), nhận diện `ClaimReward` với tiêu đề tùy chỉnh, và xử lý dialog nằm trên cùng khi chồng lớp.

**Independent Test**: Chạy `node --test tests/dialog-close.test.cjs` xác minh đầy đủ các bước `Tap to open` -> giữ chờ hiệu ứng `<canvas>` (không đóng nhầm) -> `Tap to collect` / `Claim` (kể cả tiêu đề tùy chỉnh & nhiều dialog chồng lớp) -> đóng sạch popup.

### Implementation for User Story 2

- [X] T011 [US2] Cập nhật `tryOpenRewardBox` trong `src/core/dialogs.js` để đọc dialog trên cùng (`snapshot.dialogs[snapshot.dialogs.length - 1]`), áp dụng cổng `#auto-reward-box` (trừ trường hợp `Daily Reward`), và bấm chính xác vùng mở rương `Tap to open`
- [X] T012 [US2] Cập nhật `tryCloseDialog` trong `src/core/dialogs.js` để: (a) nhận diện giai đoạn animation `<canvas>` của `BoxOpening` (`InventoryBox`) và giữ chờ thay vì rơi xuống `auto-close-dialog`; (b) nhận diện `ClaimReward` kể cả khi tiêu đề tùy chỉnh có nút `Claim` kèm ngữ cảnh phần thưởng; (c) xử lý dialog trên cùng khi popup thưởng chồng lớp; và (d) tôn trọng cổng `#auto-reward-box` cho hộp thưởng chung mà không chặn `Daily Reward`, `Player Gifts`, `Marketplace`, `Bee Swarm`

### Tests for User Story 2

- [X] T013 [P] [US2] Mở rộng `tests/dialog-close.test.cjs` với các ca kiểm thử: `BoxOpening` animation `<canvas>` không bị đóng nhầm, `ClaimReward` tiêu đề tùy chỉnh bấm `Claim`, popup thưởng nằm trên cùng trong danh sách 2 dialog, và tắt `#auto-reward-box` dừng hộp thưởng chung nhưng vẫn chạy `Daily Reward` / `Gift`

**Checkpoint**: User Story 1 và User Story 2 đều hoạt động độc lập và xử lý trọn vẹn cả Airdrop trên bản đồ lẫn popup hộp thưởng bật giữa chừng.

---

## Phase 5: User Story 3 - Bật/tắt tùy chọn Tự nhận hộp quà & Airdrop trên bảng điều khiển (Priority: P2)

**Goal**: Đảm bảo checkbox `#auto-reward-box` hiển thị rõ ràng, mặc định bật, lưu bền vững qua reload, tương thích ngược bản sao lưu cũ, và đồng bộ hoàn hảo với US1/US2.

**Independent Test**: Chạy `node --test tests/ui-settings.test.cjs` xác nhận `#auto-reward-box` tồn tại đúng hợp đồng UI, mặc định bật, khôi phục trạng thái tắt/bật và giữ mặc định bật khi nhập backup JSON cũ không chứa khóa này.

### Tests for User Story 3

- [X] T014 [P] [US3] Bổ sung kiểm thử lưu/khôi phục `#auto-reward-box` (mặc định bật, lưu trạng thái tắt, tương thích ngược backup JSON cũ) và mô tả tiếng Việt trong `tests/ui-settings.test.cjs`

**Checkpoint**: Tất cả 3 User Stories đều hoàn chỉnh và có kiểm thử tự động riêng.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Đóng gói, tăng phiên bản phát hành, chạy toàn bộ cổng xác minh theo Hiến pháp và đối chiếu `quickstart.md`

- [X] T015 Chạy `node scripts/build.js --version 1.5.48 --verify` để ghép 27 mô-đun vào `sunflower_land_auto_farmer.js`, kiểm tra cú pháp (`node --check`) và xác nhận 100% unit test trong `tests/*.test.cjs` PASS
- [X] T016 Rà soát lại toàn bộ thông báo tiếng Việt, kiểm tra `git status` / `git diff --stat` đảm bảo không có file thừa và đối chiếu hoàn tất các mục trong `specs/003-auto-claim-reward-box/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 -> T002 (chạy ngay đầu tiên).
- **Foundational (Phase 2)**: T003 và T004 chạy song song ngay sau Phase 1; hoàn tất trước khi kiểm tra cờ `#auto-reward-box` trong US1/US2.
- **User Story 1 (Phase 3)**: T005 -> T006 -> T007; T008, T009, T010 có thể thực hiện song song sau khi T006 định hình `rewardBoxTask`.
- **User Story 2 (Phase 4)**: T011 -> T012 -> T013; độc lập với US1, có thể chạy song song với US1 sau Phase 2.
- **User Story 3 (Phase 5)**: T014 phụ thuộc Phase 2 (đã tạo control UI).
- **Polish (Phase 6)**: T015 -> T016 sau khi hoàn tất toàn bộ US1, US2, US3.

### Parallel Opportunities

```text
# Sau Phase 1:
- T003 (src/ui/panel-markup.js) || T004 (src/ui/panel-controls.js)

# Sau Phase 2:
- Nhánh US1: T005 -> T006 -> T007 || T008 (src/core/runtime.js) || T009 (daily-reward.js, player-gifts.js) || T010 (tests/reward-box.test.cjs)
- Nhánh US2: T011 -> T012 (src/core/dialogs.js) -> T013 (tests/dialog-close.test.cjs)
- Nhánh US3: T014 (tests/ui-settings.test.cjs)
```

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)
1. Hoàn tất Phase 1 (Setup) + Phase 2 (UI `#auto-reward-box`).
2. Triển khai Phase 3 (US1 — Airdrop trên bản đồ) và Phase 4 (US2 — Popup hộp thưởng `BoxOpening` & `ClaimReward`).
3. Hoàn tất Phase 5 (test cài đặt UI) và Phase 6 (`node scripts/build.js --version 1.5.48 --verify`).
