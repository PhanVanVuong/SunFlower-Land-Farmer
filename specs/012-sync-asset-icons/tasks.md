# Tasks: Chuẩn Hóa & Đồng Bộ Biểu Tượng Vật Phẩm Theo Kho Tài Nguyên Game

**Input**: Design documents from `/specs/012-sync-asset-icons/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/asset-icons.md`, `quickstart.md`

**Tests**: Bắt buộc theo Hiến pháp Nguyên tắc VI — bổ sung `tests/assets-verify.test.cjs` đối chiếu tự động 100% đường dẫn ảnh với `assets/` và `assets/sunnyside.ts` (tự `skip` an toàn khi không có folder `assets/`).

**Organization**: Các tác vụ được nhóm theo từng User Story (`US1`–`US4`) để triển khai và kiểm thử độc lập từng phần.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc tác vụ chưa hoàn thành)
- **[Story]**: User Story tương ứng (`US1`..`US4`)
- Mọi mô tả tác vụ đều nêu rõ đường dẫn tệp cụ thể.

## Path Conventions

- **Single project (Userscript mô-đun)**: `src/`, `scripts/`, `tests/`, `.gitignore` tại thư mục gốc `e:\sunflower-land-famer`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Loại trừ thư mục ảnh tham chiếu cục bộ khỏi Git để giữ kho mã nguồn sạch gọn.

- [X] T001 Thêm dòng `assets/` vào `.gitignore` để loại trừ toàn bộ kho ảnh tham chiếu cục bộ khỏi Git, tuân thủ ràng buộc tại `data-model.md` (`LocalAssetsMirrorPolicy.ignorePattern`).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Cập nhật `craftingIcon` hỗ trợ chế độ `strict` (chặn 404 dây chuyền cho vật phẩm ngoài nhóm chế tạo) và bổ sung ánh xạ 5 giường nằm riêng trong `assets/sfts/`.

**⚠️ CRITICAL**: Hoàn tất trước khi cập nhật `deliveryItemIcons` ở US1.

- [X] T002 Mở rộng `craftingIcon(name, strict = false)` trong `src/modules/crafting-box.js` (giữ hoàn toàn tự chứa TDZ-safe giữa `function craftingIcon(` và `function formatCraftDuration(`, bổ sung 5 giường `Double Bed`, `Messy Bed`, `Pearl Bed`, `Pet Bed`, `Salt Crystal Bed` vào `specialIcons` trỏ thẳng `sfts/`, và hỗ trợ chế độ `strict = true` trả `[]` cho vật phẩm không thuộc nhóm chế tạo), tuân thủ ràng buộc tại `data-model.md` (`CraftingIconMode.strict`).

**Checkpoint**: `craftingIcon` sẵn sàng phục vụ an toàn cho cả Crafting Box UI lẫn `deliveryItemIcons`.

---

## Phase 3: User Story 1 - Hiển thị chính xác biểu tượng vật phẩm đơn hàng, kho báu, trái cây và hạt giống (Priority: P1) 🎯 MVP

**Goal**: Sửa toàn bộ đường dẫn ảnh đang bị 404 trong đơn hàng và bộ chọn hạt giống (`Seaweed`, `Celestine`, `Lunara`, `Duskberry`, `Crystal Leaf Seed`, kho báu & tài nguyên), đồng thời loại bỏ 2 request 404 crafting thừa trên cây trồng/kho báu.

**Independent Test**: Tra cứu `deliveryItemIcons` cho toàn bộ vật phẩm đơn hàng/kho báu/trái cây và kiểm tra slug hạt giống `Crystal Leaf Seed` / `Saltwort Seed` / `Broccoli Seed`; xác nhận 100% URL đầu tiên khớp đúng ảnh gốc và không có URL crafting 404 đứng trước.

- [X] T003 [P] [US1] Chuẩn hóa slug hạt giống cây trồng có khoảng trắng (`cropName.toLowerCase().replace(/\s+/g, "_")`, giữ ngoại lệ `Broccoli` → `brocolli`) trong `src/ui/panel-controls.js`, tuân thủ ràng buộc tại `data-model.md` (`CropSeedSlugRule.cropName`, `CropSeedSlugRule.slug`).
- [X] T004 [US1] Sửa các đường dẫn sai (`Seaweed`, `Celestine`, `Lunara`, `Duskberry`), bổ sung ánh xạ kho báu & tài nguyên (`Crab`, `Starfish`, `Coral`, `Sea Cucumber`, `Clam Shell`, `Sand`, `Pirate Bounty`, `Old Bottle`, `Camel Bone`, `Pearl`, `Pipi`, `Acorn`, `Ruffroot`, `Moonfur`, `Chewed Bone`, `Ribbon`, `Frost Pebble`, `Fossil Shell`, `Wild Grass`) và chuyển sang gọi `craftingIcon(name, true)` trong `src/modules/delivery.js`, tuân thủ ràng buộc tại `data-model.md` (`IconResolutionEntry.itemName`, `IconResolutionEntry.category`, `IconResolutionEntry.primaryUrl`, `IconResolutionEntry.fallbackUrls`, `IconResolutionEntry.mustExistIn`).
- [X] T005 [US1] Tạo tệp kiểm thử `tests/assets-verify.test.cjs` với kiểm chứng đường dẫn cho toàn bộ vật phẩm đơn hàng/kho báu/trái cây đã sửa, slug `Crystal Leaf Seed` / `Saltwort Seed` / `Broccoli Seed`, và xác nhận không có URL crafting 404 đứng trước cây trồng/kho báu.

**Checkpoint**: User Story 1 (MVP) hoạt động độc lập — không còn đường dẫn 404 trên đơn hàng và bộ chọn hạt giống.

---

## Phase 4: User Story 2 - Hiển thị biểu tượng riêng biệt cho 76 loại cá ủ (`Aged` & `Prime Aged`) (Priority: P1)

**Goal**: Hiển thị đúng ảnh riêng cho toàn bộ 76 biến thể cá ủ (`38 Aged` + `38 Prime Aged`) từ `fish/aged/generated/`, kèm dự phòng ảnh cá tươi tương ứng.

**Independent Test**: Duyệt đủ 38 loài `SALT_FISH_NAMES` × 2 tiền tố (`Aged `, `Prime Aged `); xác nhận URL đầu tiên tồn tại trong `assets/fish/aged/generated/` và URL dự phòng trỏ đúng ảnh cá tươi.

- [X] T006 [US2] Cập nhật `deliveryItemIcons` trong `src/modules/delivery.js` để trả về biểu tượng cá ủ `fish/aged/generated/{aged|prime-aged}-{kebab}.webp` làm URL ưu tiên đầu và ảnh cá tươi tương ứng làm dự phòng, tuân thủ ràng buộc tại `data-model.md` (`AgedFishIconRule.prefix`, `AgedFishIconRule.fishName`, `AgedFishIconRule.kebabSlug`, `AgedFishIconRule.primaryPath`, `AgedFishIconRule.fallbackPath`).
- [X] T007 [US2] Bổ sung kiểm chứng 76/76 biến thể cá ủ (`38 Aged` + `38 Prime Aged`) tồn tại trong `assets/fish/aged/generated/` kèm ảnh dự phòng cá tươi hợp lệ trong `tests/assets-verify.test.cjs`.

**Checkpoint**: Toàn bộ 76 biến thể cá ủ hiển thị đúng biểu tượng riêng có dự phòng an toàn.

---

## Phase 5: User Story 3 - Ưu tiên tải nhanh từ máy chủ tài nguyên chính của game & khớp 100% nhóm chế tạo, nấu ăn, lên men, hoa (Priority: P2)

**Goal**: Ưu tiên `https://sunflower-land.com/game-assets/...` cho mọi tài nguyên có mặt trong `assets/sunnyside.ts` kèm fallback `raw`, và xác nhận khớp 100% mọi nhóm chế tạo, nấu ăn, lên men, cá thường và hoa.

**Independent Test**: Xác nhận `coins`, `Fish Oil`, `Giant Isopod`, `Crab`, nhóm tài nguyên/giáp xác và vật liệu crafting ưu tiên `game-assets`, đồng thời 100% `cookingIcon`, `fermentationIcon`, `SALT_FISH_ICONS`, `craftingIcon` và hoa khớp `assets/` + `assets/sunnyside.ts`.

- [X] T008 [P] [US3] Nâng cấp `cookingIcon("Fish Oil")` trong `src/data/game-data.js` sang `game-assets/animals/foods/fish_oil.webp` và ưu tiên nguồn `game-assets` trước `raw` cho `coins`, `Fish Oil`, `Giant Isopod` cùng chuỗi fallback `crops`/`crustaceans`/`resources` trong `src/modules/delivery.js`, tuân thủ ràng buộc tại `data-model.md` (`AssetSourceTier`).
- [X] T009 [US3] Bổ sung kiểm chứng ưu tiên `game-assets` và đối chiếu khớp 100% toàn bộ `cookingIcon`, `fermentationIcon`, `SALT_FISH_ICONS`, `craftingIcon` (11 vật liệu, 25 dolls, 15 beds, 33 bears) và nhóm hoa với `assets/` + `assets/sunnyside.ts` trong `tests/assets-verify.test.cjs`.

**Checkpoint**: 100% nguồn ưu tiên `game-assets` và mọi nhóm biểu tượng đều khớp kho tài nguyên gốc.

---

## Phase 6: User Story 4 - Kiểm chứng tự động đối chiếu kho ảnh cục bộ & quản lý kho lưu trữ gọn nhẹ (Priority: P3)

**Goal**: Bảo đảm `tests/assets-verify.test.cjs` tự `skip` sạch sẽ khi không có folder `assets/` và `.gitignore` loại trừ hoàn toàn `assets/`.

**Independent Test**: Kiểm tra nhánh `t.skip(...)` khi thiếu `assets/` trong `tests/assets-verify.test.cjs` và xác nhận `git status -s -- assets` trả về rỗng.

- [X] T010 [US4] Hoàn thiện kiểm tra tự bỏ qua an toàn khi thiếu thư mục `assets/` hoặc `assets/sunnyside.ts` trong `tests/assets-verify.test.cjs`, tuân thủ ràng buộc tại `data-model.md` (`LocalAssetsMirrorPolicy.testSkipPolicy`), và xác nhận `git status -s -- assets` trả về rỗng.

**Checkpoint**: Toàn bộ 4 User Story hoàn chỉnh và kiểm chứng độc lập.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Kiểm tra bảo toàn ranh giới slice test, phạm vi thay đổi sạch, đóng gói `v1.5.57` và vượt qua 100% bộ unit tests.

- [X] T011 Rà soát phạm vi thay đổi trên `src/data/game-data.js`, `src/modules/crafting-box.js`, `src/modules/delivery.js` và `src/ui/panel-controls.js`, bảo đảm giữ nguyên ranh giới slice test (`standaloneIcon` trong `tests/crafting-box.test.cjs`), không chạm mã CAPTCHA solver hay emoji trang trí của panel.
- [X] T012 Chạy `node scripts/build.js --version 1.5.57 --verify` và chạy kiểm chứng nhóm test theo `specs/012-sync-asset-icons/quickstart.md`, xác nhận `node --check sunflower_land_auto_farmer.js` và 100% unit test PASS.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Bắt đầu ngay (`T001`).
- **Phase 2 (Foundational)**: Chạy trước `US1` (`T002` → `T004`).
- **Phase 3–6 (User Stories)**: Triển khai theo thứ tự `US1` → `US2` → `US3` → `US4`.
- **Phase 7 (Polish)**: Sau khi hoàn tất Phase 1–6 (`T011` → `T012`).

### Parallel Opportunities

- `T001` (`.gitignore`), `T002` (`src/modules/crafting-box.js`), `T003` (`src/ui/panel-controls.js`) và nhánh `src/data/game-data.js` của `T008` sửa 4 file hoàn toàn độc lập nên có thể chạy song song.

### Parallel Example

```text
# Chạy song song 4 file độc lập:
- T001: .gitignore
- T002: src/modules/crafting-box.js
- T003 [US1]: src/ui/panel-controls.js
- T008 (phần game-data.js) [US3]: src/data/game-data.js

# Sau đó cập nhật delivery.js (T004, T006, T008) và viết tests/assets-verify.test.cjs (T005, T007, T009, T010).
```

---

## Implementation Strategy

### MVP First (Phase 1–3: User Story 1)
1. Thêm `assets/` vào `.gitignore` (`T001`) và thêm chế độ `strict` cho `craftingIcon` (`T002`).
2. Sửa `panel-controls.js` (`T003`) và `delivery.js` (`T004`), tạo `tests/assets-verify.test.cjs` (`T005`).
3. Đạt MVP: loại bỏ toàn bộ đường dẫn 404 trên đơn hàng và bộ chọn hạt giống.

### Incremental Delivery
1. **MVP (`US1`)** → Sửa URL lỗi & chặn 404 crafting.
2. **+ `US2`** → Hiển thị đủ 76 ảnh cá ủ `Aged` & `Prime Aged`.
3. **+ `US3`** → Ưu tiên `game-assets` và kiểm chứng 100% mọi nhóm icon.
4. **+ `US4` & Polish** → Auto-skip khi thiếu `assets/`, build `v1.5.57` và pass 100% unit tests.
