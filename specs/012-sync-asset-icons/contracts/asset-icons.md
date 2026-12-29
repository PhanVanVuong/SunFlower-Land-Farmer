# Contracts: Chuẩn Hóa & Đồng Bộ Biểu Tượng Vật Phẩm (`012-sync-asset-icons`)

**Date**: 2026-12-30  
**Target files**: `src/data/game-data.js`, `src/modules/crafting-box.js`, `src/modules/delivery.js`, `src/ui/panel-controls.js`, `.gitignore`, `tests/assets-verify.test.cjs`

---

## 1. `craftingIcon(name, strict = false)` (`src/modules/crafting-box.js`)
- **Ranh giới TDZ bắt buộc**: Hàm PHẢI tự chứa hoàn toàn trong khoảng `  function craftingIcon(` .. `  function formatCraftDuration(` (không đọc biến module ngoài) để giữ PASS bài kiểm thử `standaloneIcon` trong `tests/crafting-box.test.cjs`.
- **Bổ sung `specialIcons` cho 5 giường nằm riêng trong `assets/sfts/`**:
  - `"Double Bed"`: `${rawAssets}/sfts/double_bed.webp`
  - `"Messy Bed"`: `${rawAssets}/sfts/messy_bed.webp`
  - `"Pearl Bed"`: `${rawAssets}/sfts/pearl_bed.webp`
  - `"Pet Bed"`: `${rawAssets}/sfts/pet_bed.webp`
  - `"Salt Crystal Bed"`: `${rawAssets}/sfts/salt_crystal_bed.webp`
- **Chế độ `strict`**:
  - Khớp `materialSlugs[name]` → `[${gameAssets}/crafting/${materialSlugs[name]}.webp]`
  - Khớp `specialIcons[name]` → `[specialIcons[name]]`
  - Khớp `name === "Doll" || / Doll$/.test(name)` → `[${rawAssets}/sfts/dolls/${snake}.webp, ${rawAssets}/sfts/${snake}.webp]`
  - Khớp `/ Bed$/.test(name)` → `[${rawAssets}/bumpkins/${snake}.webp, ${rawAssets}/sfts/${snake}.webp]`
  - Khớp `/ Bear$/.test(name)` → `[${rawAssets}/sfts/bears/${snake}.webp, ${rawAssets}/sfts/bears/${snake}.png]`
  - Khớp `/ Plush$/.test(name)` → `[${rawAssets}/sfts/${snake}.webp]`
  - Nếu không khớp: `strict ? [] : [${gameAssets}/crafting/${snake}.webp, ${rawAssets}/sfts/${snake}.webp]`.

---

## 2. `deliveryItemIcons(name)` (`src/modules/delivery.js`)
- **`coins` & `sfl`**:
  - `name === "coins"` → `[${ga}/ui/coins.png, ${raw}/icons/coins.webp]`
  - `name === "sfl"` → `[${raw}/icons/flower_token.webp]`
- **Cá ủ (`Aged ` / `Prime Aged `) & cá thường**:
  - Nếu `isPrime = name.startsWith("Prime Aged ")` hoặc `isAged = name.startsWith("Aged ")`:
    - `fishName = isPrime ? name.slice(11) : name.slice(5)`
    - `kebab = fishName.toLowerCase().replace(/\s+/g, "-")`
    - `add(${raw}/fish/aged/generated/${isPrime ? "prime-aged" : "aged"}-${kebab}.webp)` (URL đầu tiên!)
  - Sau đó thêm ảnh cá tươi tương ứng (`specialFish[fishName]` hoặc `SALT_FISH_ICONS[fishName]` / `snake`) làm fallback.
  - Riêng `"Giant Isopod"` ưu tiên `${ga}/crustaceans/isopod.webp` rồi mới fallback `${raw}/fish/isopod.webp`.
- **Các mục sửa sai & bổ sung trong `special` (ưu tiên `ga` trước khi có trong `assets/sunnyside.ts`)**:

| Vật phẩm | URL ưu tiên 1 | Nguồn xác minh |
|---|---|---|
| `Seaweed` | `${raw}/sfts/treasure/seaweed.webp` | `assets/sfts/treasure/seaweed.webp` |
| `Celestine` | `${raw}/fruit/celestine/celestine.webp` | `assets/fruit/celestine/celestine.webp` |
| `Lunara` | `${raw}/fruit/lunara/lunara.webp` | `assets/fruit/lunara/lunara.webp` |
| `Duskberry` | `${raw}/fruit/duskberry/duskberry.webp` | `assets/fruit/duskberry/duskberry.webp` |
| `Fish Oil` | `${ga}/animals/foods/fish_oil.webp` (fallback `${raw}/processedFoods/fish_oil.webp`) | `assets/sunnyside.ts` |
| `Giant Isopod` | `${ga}/crustaceans/isopod.webp` (fallback `${raw}/fish/isopod.webp`) | `assets/sunnyside.ts` |
| `Crab` | `${ga}/resources/treasures/crab.png` | `assets/sunnyside.ts` |
| `Starfish` | `${ga}/resources/treasures/starfish.png` | `assets/sunnyside.ts` |
| `Coral` | `${ga}/resources/treasures/coral.png` | `assets/sunnyside.ts` |
| `Sea Cucumber` | `${ga}/resources/treasures/sea_cucumber.png` | `assets/sunnyside.ts` |
| `Clam Shell` | `${ga}/resources/treasures/clam_shell.webp` | `assets/sunnyside.ts` |
| `Sand` | `${ga}/resources/treasures/sand.webp` | `assets/sunnyside.ts` |
| `Pirate Bounty` | `${ga}/resources/treasures/pirate_bounty.webp` | `assets/sunnyside.ts` |
| `Acorn` | `${ga}/resources/acorn.webp` | `assets/sunnyside.ts` |
| `Ruffroot` | `${ga}/resources/ruffroot.webp` | `assets/sunnyside.ts` |
| `Moonfur` | `${ga}/resources/moonfur.webp` | `assets/sunnyside.ts` |
| `Chewed Bone` | `${ga}/resources/chewed_bone.webp` | `assets/sunnyside.ts` |
| `Ribbon` | `${ga}/resources/ribbon.webp` | `assets/sunnyside.ts` |
| `Frost Pebble` | `${ga}/resources/frost_pebble.webp` | `assets/sunnyside.ts` |
| `Fossil Shell` | `${ga}/resources/fossil_shell.webp` | `assets/sunnyside.ts` |
| `Wild Grass` | `${ga}/resources/wild_grass.webp` | `assets/sunnyside.ts` |
| `Old Bottle` | `${raw}/sfts/treasure/old_bottle.png` | `assets/sfts/treasure/old_bottle.png` |
| `Camel Bone` | `${raw}/resources/camel_bone.webp` | `assets/resources/camel_bone.webp` |
| `Pearl` | `${raw}/sfts/treasure/pearl.webp` | `assets/sfts/treasure/pearl.webp` |
| `Pipi` | `${raw}/sfts/treasure/pipi.webp` | `assets/sfts/treasure/pipi.webp` |

- **Gọi `craftingIcon(name, true)`**: Chỉ thêm URL crafting khi vật phẩm thực sự thuộc nhóm chế tạo.
- **Chuỗi fallback đuôi**: Ưu tiên `${ga}/crops/${cropSlug}/crop.png`, `${ga}/crustaceans/${slug}.webp`, `${ga}/resources/${slug}.webp`, `${ga}/resources/${slug}.png`, sau đó mới tới các nhánh `${raw}/...`.

---

## 3. `cookingIcon(food)` (`src/data/game-data.js`)
- Nếu `food === "Fish Oil"` → trả về `"https://sunflower-land.com/game-assets/animals/foods/fish_oil.webp"` (ưu tiên `game-assets` theo `assets/sunnyside.ts`).
- Giữ nguyên toàn bộ các món còn lại (đã xác minh 100% khớp `assets/food/`, `assets/food/cakes/`, `assets/processedFoods/`).

---

## 4. Chuẩn hóa hạt giống cây trồng (`src/ui/panel-controls.js`)
- Dòng dựng `cropIcon` trong `createItemPicker`:
  `${cropBase}/${cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase().replace(/\s+/g, "_")}/seed.png`
- Đảm bảo `"Crystal Leaf Seed"` → `${cropBase}/crystal_leaf/seed.png`, `"Saltwort Seed"` → `${cropBase}/saltwort/seed.png`, `"Broccoli Seed"` → `${cropBase}/brocolli/seed.png`.

---

## 5. Hợp đồng Kiểm thử Tự động (`tests/assets-verify.test.cjs`) & Ranh giới Slice
- Nếu không tồn tại `assets/` hoặc `assets/sunnyside.ts` → `t.skip("local assets/ folder not present")` (0 lỗi).
- Khi tồn tại `assets/`:
  1. Kiểm chứng 100% URL từ `cookingIcon` (mọi `COOKING_FOODS` + `PET_ALL_FOODS`), `fermentationIcon`, `SALT_FISH_ICONS` (38 cá).
  2. Kiểm chứng `craftingIcon` (11 vật liệu, toàn bộ `specialIcons`, 25 dolls, 15 beds, 33 bears) và `craftingIcon(nonCraft, true)` trả `[]`.
  3. Kiểm chứng `deliveryItemIcons` cho toàn bộ vật phẩm đặc biệt, kho báu, tài nguyên, trái cây, giáp xác, `coins`, `Fish Oil`, `Giant Isopod`, và toàn bộ **76** cá ủ (`38 Aged` + `38 Prime Aged`), đồng thời xác nhận không có request 404 crafting đứng trước cây trồng/kho báu và mọi mục có trong `sunnyside.ts` đều dùng `game-assets` làm URL đầu tiên.
  4. Kiểm chứng `panel-controls.js` không còn sinh khoảng trắng cho `Crystal Leaf Seed`.
- **Ranh giới slice bảo toàn 100%**: Không thêm/đổi anchor của `tests/crafting-box.test.cjs`, `tests/delivery.test.cjs`, `tests/ui-settings.test.cjs`.
