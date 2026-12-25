# Tasks: Trộn Thức Ăn Gà Nhanh Bằng Bulk Mixer

**Input**: Design documents from `/specs/004-hen-bulk-mixer/`
**Prerequisites**: [plan.md](file:///e:/sunflower-land-famer/specs/004-hen-bulk-mixer/plan.md), [spec.md](file:///e:/sunflower-land-famer/specs/004-hen-bulk-mixer/spec.md), [research.md](file:///e:/sunflower-land-famer/specs/004-hen-bulk-mixer/research.md), [data-model.md](file:///e:/sunflower-land-famer/specs/004-hen-bulk-mixer/data-model.md), [bulk-mixer-dom.md](file:///e:/sunflower-land-famer/specs/004-hen-bulk-mixer/contracts/bulk-mixer-dom.md)

**Tests**: Bổ sung unit test hồi quy trong `tests/hen-feed-mix.test.cjs` (được yêu cầu rõ trong SC-004 và Nguyên tắc VI của Hiến pháp).

**Organization**: Các tác vụ được chia theo User Story (P1 → P2 → P3) để có thể triển khai và kiểm thử độc lập từng lát cắt.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc tác vụ chưa xong)
- **[Story]**: Nhãn User Story (`[US1]`, `[US2]`, `[US3]`)
- Mỗi mô tả đều nêu rõ đường dẫn file cụ thể và trích dẫn trường ràng buộc từ `data-model.md`.

---

## Phase 1: Setup (Baseline Verification)

**Purpose**: Xác nhận trạng thái build và toàn bộ 254 unit test nền đang PASS trước khi sửa mã nguồn.

- [X] T001 Chạy lệnh kiểm chứng nền `node scripts/build.js --verify` trên toàn bộ repo (kiểm tra `sunflower_land_auto_farmer.js` và `tests/hen-feed-mix.test.cjs` đang PASS 100%)

---

## Phase 2: Foundational (Bulk Mixer DOM Helpers)

**Purpose**: Xây dựng các hàm thuần và helper đọc DOM thẻ `Bulk Mixer` trong `src/modules/hen-house.js` (nằm trong ranh giới slice giữa `henFeedShortfall` và `tickHen` để toàn bộ User Story và unit test cùng sử dụng).

**⚠️ CRITICAL**: Toàn bộ User Story 1–3 phụ thuộc vào các helper nền này.

- [X] T002 Thêm hằng `HEN_BULK_MAX_BATCHES = 10` và hàm `henBulkItemAllowed(item)` trong `src/modules/hen-house.js` ánh xạ `henFoodControls` và `"Barn Delight"` (`#hen-cure`) theo quy tắc FR-003 và `data-model.md` (`BulkMixRow.allowed`)
- [X] T003 Thêm các helper đọc DOM thẻ Bulk Mixer trong `src/modules/hen-house.js`: `henBulkMixerRows(dialog)` trả về mảng `BulkMixRow` (`data-model.md`: `BulkMixRow.item`, `BulkMixRow.el`, `BulkMixRow.checked`, `BulkMixRow.disabled`, `BulkMixRow.allowed`), `henIsBulkMixerDone(dialog)`, `henIsBulkMixerActive(dialog)` và `henBulkMixDisabled(dialog)` theo hợp đồng `contracts/bulk-mixer-dom.md`

**Checkpoint**: Các helper nền đã sẵn sàng và nằm gọn trong phạm vi slice của `tests/hen-feed-mix.test.cjs`.

---

## Phase 3: User Story 1 - Trộn hàng loạt thức ăn cho cả chuồng gà trong một lần mở máy (Priority: P1) 🎯 MVP

**Goal**: Chuyển luồng mặc định của `tickHenMix` sang thẻ `Bulk Mixer` (`open -> bulk-tab -> bulk-prepare -> bulk-verify -> close`), tự bỏ chọn món bị tắt trên panel, không dùng `Omnifeed`, và bấm tiếp nhiều đợt khi vượt trần `MAX_BULK_MIX_AMOUNT`.

**Independent Test**: Mở `tickHenMix` với nhiều món thiếu trên thẻ `Bulk Mixer` (gồm cả món bị tắt trên panel và tình huống chia 2 đợt), xác nhận bot chỉ mở máy 1 lần, bỏ tick món bị tắt, bấm `Bulk Mix`, chờ kho tăng, bấm tiếp đợt 2 nếu còn, rồi đóng modal sạch.

### Implementation for User Story 1

- [X] T004 [US1] Cập nhật stage `"open"` trong `tickHenMix` tại `src/modules/hen-house.js` để chuyển sang `task.mix.stage = "bulk-tab"` (theo `data-model.md`: `task.mix.stage`, `task.mix.bulkTabClicked`, `task.mix.bulkBatches`, `task.mix.at`) thay vì nhảy thẳng sang `"select"`
- [X] T005 [US1] Triển khai stage `"bulk-tab"` trong `tickHenMix` tại `src/modules/hen-house.js`: gán `task.mix.dialog`, kiểm tra `henIsBulkMixerActive(dialog)` để sang `"bulk-prepare"`, hoặc bấm tab `Bulk Mixer` qua `powerButton(dialog, "Bulk Mixer")` và cập nhật `task.mix.bulkTabClicked` (`data-model.md`: `task.mix.dialog`, `task.mix.bulkTabClicked`, `task.mix.stage`)
- [X] T006 [US1] Triển khai stage `"bulk-prepare"` (luồng chuẩn + lọc món + terminal states) trong `tickHenMix` tại `src/modules/hen-house.js`: đóng ngay khi tắt tùy chọn hoặc `henIsBulkMixerDone(dialog)`, bỏ tick các `BulkMixRow` có `!allowed && checked && !disabled` (tuyệt đối không chạm nút chọn `Omnifeed`), chụp `task.mix.bulkBefore` và bấm nút `Bulk Mix` sang `"bulk-verify"` (`data-model.md`: `task.mix.bulkBefore`, `task.mix.bulkBatches`, `task.mix.stage`, `task.mix.at`)
- [X] T007 [US1] Triển khai stage `"bulk-verify"` trong `tickHenMix` tại `src/modules/hen-house.js`: xác nhận ít nhất 1 món trong `task.mix.bulkBefore` tăng thực tế trên `game.inventory`, ghi log tiếng Việt có dấu, tăng `task.mix.bulkBatches`, và quay lại `"bulk-prepare"` để trộn tiếp nếu chưa đạt `HEN_BULK_MAX_BATCHES` hoặc chuyển `"close"` (`data-model.md`: `task.mix.bulkBefore`, `task.mix.bulkBatches`, `task.mix.stage`, `task.mix.at`)

### Tests for User Story 1

- [X] T008 [US1] Bổ sung unit test cho US1 trong `tests/hen-feed-mix.test.cjs`: (a) luồng chuẩn `open -> bulk-tab -> bulk-prepare -> bulk-verify -> close` trộn 1 phát nhiều món; (b) tự bỏ tick món bị tắt trên panel (`#hen-food-hay` tắt, `#hen-cure` tắt với `Barn Delight`); (c) bấm tiếp đợt 2 khi bị giới hạn trần rồi đóng khi thấy `All requests covered`

**Checkpoint**: User Story 1 (MVP) hoạt động độc lập và có unit test xác minh đầy đủ.

---

## Phase 4: User Story 2 - Tự động xử lý thiếu nguyên liệu một phần và xung đột nguyên liệu dùng chung (Priority: P2)

**Goal**: Giải quyết xung đột khi nhiều món dùng chung nguyên liệu làm nút `Bulk Mix` bị vô hiệu hóa, và tự chuyển về thẻ `Food` (`food-tab -> select -> mix -> verify -> close`) khi món chính bị khóa do thiếu nguyên liệu cho trọn cả đàn.

**Independent Test**: Mô phỏng (a) 2 món hợp lệ đều `checked` nhưng nút `Bulk Mix` bị `disabled` → bot bỏ tick món phụ và bấm `Bulk Mix` thành công; (b) món chính bị `aria-disabled="true"` → bot bấm tab `Food` rồi trộn lẻ `Mix 1` thành công hoặc skip sạch nếu không đủ cho 1 khẩu phần.

### Implementation for User Story 2

- [X] T009 [US2] Bổ sung nhánh giải xung đột nguyên liệu dùng chung trong stage `"bulk-prepare"` tại `src/modules/hen-house.js`: khi `henBulkMixDisabled(dialog)` là `true` và có `>= 2` dòng hợp lệ đang `checked`, ưu tiên giữ `task.mix.item` và bỏ tick dần các dòng phụ khác cho đến khi nút `Bulk Mix` bật lên (`data-model.md`: `task.mix.item`, `BulkMixRow.checked`, `BulkMixRow.allowed`)
- [X] T010 [US2] Triển khai nhánh chuyển về thẻ `Food` (`"food-tab"`) trong `tickHenMix` tại `src/modules/hen-house.js`: khi món `task.mix.item` bị `disabled` trong `Bulk Mixer` (hoặc không có dòng hợp lệ nào chọn được trong khi kho vẫn thiếu `task.mix.item`), chuyển `task.mix.stage = "food-tab"`, bấm tab `Food` qua `powerButton(dialog, "Food")` (`data-model.md`: `task.mix.foodTabClicked`, `task.mix.stage`) rồi chuyển sang stage `"select"` hiện có

### Tests for User Story 2

- [X] T011 [US2] Bổ sung unit test cho US2 trong `tests/hen-feed-mix.test.cjs`: (a) xung đột nguyên liệu dùng chung bỏ tick món phụ và giữ `mix.item` để `Bulk Mix`; (b) thiếu nguyên liệu một phần (`aria-disabled="true"`) tự chuyển `food-tab -> select -> mix -> verify` trộn lẻ `Mix 1`

**Checkpoint**: User Story 1 và User Story 2 đều hoạt động trơn tru và vượt qua unit test.

---

## Phase 5: User Story 3 - Tương thích ngược, phục hồi an toàn và giữ nguyên giao diện bảng điều khiển (Priority: P3)

**Goal**: Đảm bảo fallback tự động khi không có thẻ `Bulk Mixer`, đóng băng/phục hồi mượt khi gặp CAPTCHA ở `bulk-verify`, xử lý timeout 20s đóng modal sạch và không thay đổi bất kỳ control UI/settings nào.

**Independent Test**: Mô phỏng (a) dialog không có tab `Bulk Mixer` → fallback sang `select`; (b) CAPTCHA xen ngang giữa `bulk-verify` → sau 4s tiếp tục lại `bulk-prepare`; (c) quá 20s ở `bulk-prepare` với `auto-recover` bật → đóng sạch modal và bỏ qua gà đó.

### Implementation for User Story 3

- [X] T012 [US3] Hoàn thiện cơ chế fallback khi thiếu tab `Bulk Mixer` trong stage `"bulk-tab"` (chuyển thẳng `"select"` nếu không có tab `Bulk Mixer` hoặc quá 2s sau khi bấm vẫn chưa vào thẻ) và phục hồi `task.mix.captchaInterrupted` sau 4s trong stage `"bulk-verify"` tại `src/modules/hen-house.js` (`data-model.md`: `task.mix.captchaInterrupted`, `task.mix.timedOut`, `task.mix.at`, `task.mix.stage`)

### Tests for User Story 3

- [X] T013 [US3] Bổ sung unit test cho US3 trong `tests/hen-feed-mix.test.cjs`: (a) dialog không có tab `Bulk Mixer` fallback về `select`; (b) CAPTCHA xen ngang ở `bulk-verify` tự phục hồi về `bulk-prepare` sau 4s; (c) timeout 20s ở `bulk-prepare` đóng sạch modal qua `henCloseMixerDialog` và thêm `mix.id` vào `task.skipped`

**Checkpoint**: Tất cả 3 User Story đã hoàn tất và được bao phủ bởi unit test hồi quy.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Đóng gói phiên bản mới, xác minh cú pháp, chạy toàn bộ bộ test và đối chiếu tiêu chuẩn Hiến pháp + `quickstart.md`.

- [X] T014 Build và xác minh toàn bộ userscript bằng `node scripts/build.js --version 1.5.49 --verify` (xác nhận `sunflower_land_auto_farmer.js` qua `node --check` và 100% `tests/*.test.cjs` PASS, không thêm control UI/settings ngoài phạm vi)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Chạy trước để chốt baseline.
- **Phase 2 (Foundational)**: Phụ thuộc Phase 1 — **CHẶN** toàn bộ Phase 3, 4, 5.
- **Phase 3 (US1 - P1 MVP)**: Phụ thuộc Phase 2.
- **Phase 4 (US2 - P2)**: Phụ thuộc Phase 3 (mở rộng nhánh xung đột & fallback ngay trong `bulk-prepare` và thêm `food-tab`).
- **Phase 5 (US3 - P3)**: Phụ thuộc Phase 3–4 (hoàn thiện fallback thiếu tab + CAPTCHA/timeout ở các stage mới).
- **Phase 6 (Polish)**: Phụ thuộc hoàn tất Phase 3–5.

### Parallel Opportunities

- Vì toàn bộ mã nguồn thuộc 1 file (`src/modules/hen-house.js`) và toàn bộ test thuộc 1 file (`tests/hen-feed-mix.test.cjs`), các bước triển khai nên chạy tuần tự theo phase để tránh xung đột edit; tuy nhiên các nhóm test trong mỗi phase (`T008`, `T011`, `T013`) có thể viết gom cùng 1 lượt sau khi hoàn tất mã nguồn tương ứng.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Hoàn tất Phase 1 + Phase 2 (baseline + helper đọc DOM Bulk Mixer).
2. Hoàn tất Phase 3 (US1: `open -> bulk-tab -> bulk-prepare -> bulk-verify -> close` + lọc món + chia đợt).
3. Chạy `node scripts/build.js --verify` xác nhận MVP PASS.

### Incremental Delivery

1. Sau MVP (US1), bổ sung Phase 4 (US2: xung đột nguyên liệu dùng chung + fallback `food-tab` trộn lẻ).
2. Bổ sung Phase 5 (US3: thiếu tab Bulk Mixer + CAPTCHA/timeout).
3. Chạy Phase 6 (`node scripts/build.js --version 1.5.49 --verify`) hoàn tất bản phát hành.
