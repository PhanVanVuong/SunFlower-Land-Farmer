# Tasks: Sửa Lỗi Lặp Mở Bulk Mixer Do Tính Sai Khẩu Phần & Sức Chứa Gà

**Input**: Design documents from `/specs/005-fix-hen-bulk-loop/`
**Prerequisites**: [plan.md](file:///e:/sunflower-land-famer/specs/005-fix-hen-bulk-loop/plan.md), [spec.md](file:///e:/sunflower-land-famer/specs/005-fix-hen-bulk-loop/spec.md), [research.md](file:///e:/sunflower-land-famer/specs/005-fix-hen-bulk-loop/research.md), [data-model.md](file:///e:/sunflower-land-famer/specs/005-fix-hen-bulk-loop/data-model.md), [hen-feed-cost.md](file:///e:/sunflower-land-famer/specs/005-fix-hen-bulk-loop/contracts/hen-feed-cost.md)

**Tests**: Bổ sung unit test hồi quy trong `tests/hen-feed-mix.test.cjs` theo yêu cầu FR-006 và SC-004.

**Organization**: Chia theo 3 User Story (P1 → P2 → P3) để triển khai và kiểm chứng độc lập từng lát cắt.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc tác vụ chưa xong)
- **[Story]**: Nhãn User Story (`[US1]`, `[US2]`, `[US3]`)
- Mỗi tác vụ ghi rõ đường dẫn file và trích dẫn trường/hàm ràng buộc từ `data-model.md`.

---

## Phase 1: Setup (Baseline Verification)

**Purpose**: Xác nhận build nền và toàn bộ 261 unit test hiện có đều PASS trước khi sửa mã nguồn.

- [X] T001 Chạy `node scripts/build.js --verify` để xác nhận baseline `v1.5.49` và `tests/hen-feed-mix.test.cjs` đang PASS 100%

---

## Phase 2: Foundational (Pure Cost & Skill Helpers)

**Purpose**: Cài đặt helper đọc cấp kỹ năng và kiểm tra vật phẩm đặt trên 4 bề mặt trong `src/modules/hen-house.js` (nằm trong ranh giới slice giữa `henFeedShortfall` và `tickHen`).

**⚠️ CRITICAL**: User Story 1 và User Story 3 dùng chung các helper nền này.

- [X] T002 Thêm helper `henSkillLevel(skills, name)` (theo `data-model.md`: `henSkillLevel`) và helper kiểm tra vật phẩm đặt trên 4 bề mặt (`henHasPlacedCollectible(game, name)` / `henHasActiveBantamShrine(game, now)`) trong `src/modules/hen-house.js`

**Checkpoint**: Helper nền đã sẵn sàng cho US1 và US3.

---

## Phase 3: User Story 1 - Tính đúng khẩu phần thực tế cho từng lần cho gà ăn theo toàn bộ buff và kỹ năng (Priority: P1) 🎯 MVP

**Goal**: Tính chính xác khẩu phần 1 lượt cho gà ăn (`henFeedUnitCost`) gồm đủ NFT (`Fat Chicken`, `Cluckulator`), `Bantam Shrine` còn hạn, `Honey Treat` và 6 Bumpkin Skills rank 1–3, rồi dùng mức này kiểm tra kho trong nhánh Phaser của `tickHen`.

**Independent Test**: Gọi `henFeedUnitCost` với các tổ hợp NFT/Shrine/Skill/Feed Buff và chạy nhánh Phaser của `tickHen` khi kho có `0.68 Mixed Grain` + `Fat Chicken` + `Cluckulator` → gửi thẳng `animal.fed` với 0 lần mở máy trộn.

### Implementation for User Story 1

- [X] T003 [US1] Cài đặt hàm thuần `henFeedUnitCost(game, animal, now = Date.now())` trong `src/modules/hen-house.js` (theo `data-model.md`: `henFeedUnitCost` và bảng hệ số trong `contracts/hen-feed-cost.md`) nhân đủ 10 nguồn buff/skill (`Fat Chicken`, `Cluckulator`, `Efficient Feeding`, `Clucky Grazing`, `Sheepwise Diet`, `Cow-Smart Nutrition`, `Swill Savvy`, `Chonky Feed`, `Bantam Shrine` còn hạn, `Honey Treat`)
- [X] T004 [US1] Cập nhật nhánh Phaser trong `tickHen` tại `src/modules/hen-house.js` để tính `unitCost = henFeedUnitCost(game, animal, now)` và kiểm tra `Number(game.inventory[fav] || 0) + 1e-9 < unitCost` trước khi mở `task.mix` (chỉ mở máy khi thực sự không đủ cho 1 lượt ăn; nếu thiếu thì đặt `needed = Math.max(1, Math.ceil(unitCost))`)

### Tests for User Story 1

- [X] T005 [US1] Bổ sung unit test cho US1 trong `tests/hen-feed-mix.test.cjs`: kiểm tra `henFeedUnitCost` với NFT + Shrine còn hạn/hết hạn + `Honey Treat` + đủ 6 Bumpkin Skills rank 1–3, và kiểm tra nhánh Phaser cho gà ăn thẳng khi kho có `0.68 Mixed Grain` (`Fat Chicken` + `Cluckulator` -> `unitCost = 0.675`) mà không mở máy trộn

**Checkpoint**: User Story 1 (MVP) hoạt động độc lập và đã được kiểm thử.

---

## Phase 4: User Story 2 - Thoát vòng lặp an toàn khi Bulk Mixer xác nhận kho đã đủ (Priority: P2)

**Goal**: Ghi nhận cờ `task.bulkCovered` khi `Bulk Mixer` hiển thị `All requests covered` / `Free feeding active` để sau khi đóng modal bot cho gà ăn thẳng luôn và tự xóa cờ sau khi xác nhận ăn thành công.

**Independent Test**: Mô phỏng `tickHenMix` gặp `All requests covered` -> ghi `task.bulkCovered.add(mix.item)` và đóng modal -> nhịp tiếp theo `tickHen` bỏ qua kiểm tra thiếu kho để gửi `animal.fed`, rồi xóa `task.bulkCovered` khi fingerprint gà thay đổi.

### Implementation for User Story 2

- [X] T006 [US2] Khởi tạo `bulkCovered: new Set()` khi tạo `henTask`, cập nhật `tickHenMix` (stage `"bulk-prepare"`) đánh dấu `task.bulkCovered.add(mix.item)` khi gặp `All requests covered` / `Free feeding active`, cập nhật nhánh Phaser trong `tickHen` bỏ qua kiểm tra thiếu kho khi `task.bulkCovered?.has(fav)`, và xóa `task.bulkCovered?.clear()` khi `task.pending` xác nhận thành công tại `src/modules/hen-house.js` (theo `data-model.md`: `task.bulkCovered`)

### Tests for User Story 2

- [X] T007 [US2] Bổ sung unit test cho US2 trong `tests/hen-feed-mix.test.cjs`: mô phỏng `Bulk Mixer` trả về `All requests covered` -> đóng modal -> `tickHen` gửi thẳng `animal.fed` thay vì mở lại `Bulk Mixer`, và kiểm tra `task.bulkCovered` được xóa sạch sau khi gà đổi fingerprint

**Checkpoint**: User Story 1 và User Story 2 cùng hoạt động trơn tru và chống lặp tuyệt đối.

---

## Phase 5: User Story 3 - Đồng bộ đúng luật sức chứa chuồng gà để tránh kích hoạt trộn cho gà bị khóa quá tải (Priority: P3)

**Goal**: Đồng bộ logic sức chứa `henFeedableIds(game)` ở nhánh Phaser khớp hoàn toàn `getOverCapacityAnimalIds` của game (`henCapacity(game)` nhân cấp chuồng cho `Chicken Coop` + khóa các con gà cũ nhất theo `createdAt`).

**Independent Test**: Gọi `henFeedableIds` với chuồng cấp 2 có `Chicken Coop` (sức chứa 25) và chuồng quá sức chứa (12 gà, sức chứa 10) -> xác nhận khóa đúng 2 con cũ nhất theo `createdAt` và giữ lại 10 con mới nhất.

### Implementation for User Story 3

- [X] T008 [US3] Cài đặt hàm thuần `henFeedableIds(game)` (theo `data-model.md`: `henFeedableIds` và `contracts/hen-feed-cost.md`) và thay thế đoạn tính `capacity`/`feedableIds` cũ trong nhánh Phaser của `tickHen` tại `src/modules/hen-house.js`

### Tests for User Story 3

- [X] T009 [US3] Bổ sung unit test cho US3 trong `tests/hen-feed-mix.test.cjs`: kiểm tra `henFeedableIds` với `Chicken Coop` ở chuồng cấp 2+ và kịch bản quá sức chứa khóa đúng các con gà cũ nhất theo `createdAt` (tie-break theo thứ tự chèn)

**Checkpoint**: Cả 3 User Story đều hoàn tất và có test hồi quy riêng.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Đóng gói phiên bản `v1.5.50`, kiểm tra cú pháp và chạy toàn bộ bộ kiểm thử tự động.

- [X] T010 Build và xác minh toàn bộ userscript bằng `node scripts/build.js --version 1.5.50 --verify` (xác nhận `sunflower_land_auto_farmer.js` qua `node --check` và 100% `tests/*.test.cjs` PASS)

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)** → **Phase 3 (US1 - MVP)** → **Phase 4 (US2)** → **Phase 5 (US3)** → **Phase 6 (Polish)**.
- Vì tất cả thay đổi mã nguồn nằm trong `src/modules/hen-house.js` và test nằm trong `tests/hen-feed-mix.test.cjs`, triển khai tuần tự theo phase để giữ diff gọn và sạch.

## Implementation Strategy

- **MVP First**: Hoàn tất Phase 1–3 (`T001`–`T005`) giải quyết ngay tình huống kho lẻ `< 1` như `0.68 Mixed Grain`.
- **Incremental Hardening**: Tiếp tục Phase 4 (`T006`–`T007`) để chống lặp tuyệt đối khi `All requests covered`, và Phase 5 (`T008`–`T009`) để đồng bộ sức chứa quá tải, cuối cùng đóng gói `v1.5.50` ở Phase 6 (`T010`).
