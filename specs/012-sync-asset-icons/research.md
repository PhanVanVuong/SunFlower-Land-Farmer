# Research: Chuẩn Hóa & Đồng Bộ Biểu Tượng Vật Phẩm Theo Kho Tài Nguyên Game (`012-sync-asset-icons`)

**Date**: 2026-12-30  
**Sources verified**:
- Kho tài nguyên cục bộ `e:\sunflower-land-famer\assets\` (`3,201` tệp ảnh, gồm `76` ảnh `fish/aged/generated/`, `25` ảnh `sfts/dolls/`, `33` ảnh `sfts/bears/`, `9` ảnh `sfts/treasure/`, `98` ảnh `food/`, `8` ảnh `processedFoods/`, `26` ảnh `fruit/`, `66` ảnh `flowers/`, `74` ảnh `resources/`).
- Danh mục CDN `e:\sunflower-land-famer\assets\sunnyside.ts` (`2,477` đường dẫn `${CONFIG.PROTECTED_IMAGE_URL}/...`).
- Upstream `sunflower-land/sunflower-land` (`main`): `src/features/island/plots/lib/plant.ts` (`IMAGES`), `src/features/game/types/images.ts`.
- Codebase cục bộ: `src/data/game-data.js`, `src/modules/crafting-box.js`, `src/modules/delivery.js`, `src/ui/panel-controls.js`, `.gitignore`, `tests/crafting-box.test.cjs`, `tests/delivery.test.cjs`.

---

## R1 — Quy tắc ưu tiên 2 nguồn URL (`game-assets` trước, `raw` sau)

- **Decision**:
  - Ưu tiên `ga = "https://sunflower-land.com/game-assets"` làm nguồn chính cho mọi tài nguyên có mặt trong `assets/sunnyside.ts` (`ui/coins.png`, `animals/foods/fish_oil.webp`, `crustaceans/*`, `resources/treasures/*`, `resources/*`, `crafting/*`, `decorations/bed.png`, `crops/*`).
  - Dùng `raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets"` làm nguồn chính cho ảnh chỉ có trong `assets/` (`fruit/{celestine,lunara,duskberry}/*.webp`, `sfts/treasure/{seaweed.webp,old_bottle.png,pearl.webp,pipi.webp}`, `resources/camel_bone.webp`, `fish/aged/generated/*.webp`, `food/*`, `pickled_crops/*`, `flowers/*`, `sfts/dolls/*`, `sfts/bears/*`, `bumpkins/*`) và làm nguồn fallback thứ 2 cho các mục có ở cả 2 nơi (`coins`, `Fish Oil`, `Giant Isopod`).
- **Rationale**: Tải cùng tên miền `sunflower-land.com` nhanh hơn, ổn định hơn và giảm phụ thuộc giới hạn tốc độ từ `raw.githubusercontent.com`, đồng thời không tạo request 404 vô ích cho những ảnh chỉ tồn tại ở kho `src/assets`.
- **Alternatives considered**:
  - Trỏ toàn bộ sang `raw.githubusercontent.com`: chậm hơn và không tận dụng được CDN chính thức của game.
  - Commit `assets/` lên repo cá nhân và trỏ sang repo cá nhân: làm phình repo thêm 3,201 tệp nhị phân.

---

## R2 — Chống 404 dây chuyền trong `deliveryItemIcons` bằng `craftingIcon(name, strict = false)`

- **Decision**:
  - Mở rộng `craftingIcon(name, strict = false)` trong `src/modules/crafting-box.js` (giữ hoàn toàn tự chứa trong lát `  function craftingIcon(` .. `  function formatCraftDuration(` để bảo toàn test TDZ `standaloneIcon` trong `tests/crafting-box.test.cjs`).
  - Khi `strict === true` (được gọi từ `deliveryItemIcons`): chỉ trả về URL nếu `name` nằm trong `materialSlugs`, `specialIcons`, hoặc khớp `name === "Doll" || / Doll$/.test(name) || / Bed$/.test(name) || / Bear$/.test(name) || / Plush$/.test(name)`; trả về `[]` cho mọi vật phẩm khác.
  - Khi `strict === false` (mặc định từ UI Crafting Box): giữ nguyên fallback `[gameAssets/crafting/${snake}.webp, rawAssets/sfts/${snake}.webp]` cho các công thức chế tạo tương lai.
  - Bổ sung 5 giường chỉ nằm trong `assets/sfts/` (`Double Bed`, `Messy Bed`, `Pearl Bed`, `Pet Bed`, `Salt Crystal Bed`) vào `specialIcons` trỏ thẳng `${rawAssets}/sfts/${snake}.webp` để tránh 1 lần 404 ở `bumpkins/`.
- **Rationale**: Hiện tại `deliveryItemIcons` gọi `craftingIcon(name)` không điều kiện trước nhánh crops/resources nên mọi cây trồng/kho báu như `Sunflower`, `Crab`, `Old Bottle`, `Saltwort`, `Crystal Leaf` đều bắn 2 request 404 trước khi tới ảnh thật.
- **Alternatives considered**:
  - Đẩy `craftingIcon(name)` xuống cuối cùng của `deliveryItemIcons`: vẫn bắn 404 ở các mục chưa có trong `special`, đồng thời khiến các vật phẩm chế tạo phải thử `crops/` + `flowers/` + `fish/` + `food/` trước. Thêm chế độ `strict = true` giải quyết triệt để cả hai phía.

---

## R3 — Sửa đường dẫn sai & bổ sung kho báu/tài nguyên trong `src/modules/delivery.js` và `src/data/game-data.js`

- **Decision**:
  - Sửa sai đường dẫn trong `deliveryItemIcons`:
    - `Seaweed`: `${raw}/fish/seaweed.png` → `${raw}/sfts/treasure/seaweed.webp`
    - `Celestine`: `${ga}/fruit/celestine/celestine.webp` → `${raw}/fruit/celestine/celestine.webp`
    - `Lunara`: `${ga}/fruit/lunara/lunara.webp` → `${raw}/fruit/lunara/lunara.webp`
    - `Duskberry`: `${ga}/fruit/duskberry/duskberry.webp` → `${raw}/fruit/duskberry/duskberry.webp`
  - Nâng cấp ưu tiên `game-assets` kèm fallback `raw`:
    - `coins`: `[${ga}/ui/coins.png, ${raw}/icons/coins.webp]`
    - `Fish Oil`: `[${ga}/animals/foods/fish_oil.webp, ${raw}/processedFoods/fish_oil.webp]` (và trong `src/data/game-data.js`, `cookingIcon("Fish Oil")` trả `https://sunflower-land.com/game-assets/animals/foods/fish_oil.webp`)
    - `Giant Isopod`: `[${ga}/crustaceans/isopod.webp, ${raw}/fish/isopod.webp]`
  - Bổ sung đầy đủ kho báu & tài nguyên đã xác minh trong `assets/sunnyside.ts` (`ga`) và `assets/` (`raw`):
    - `ga`: `Crab`, `Starfish`, `Coral`, `Sea Cucumber`, `Clam Shell`, `Sand`, `Pirate Bounty`, `Acorn`, `Ruffroot`, `Moonfur`, `Chewed Bone`, `Ribbon`, `Frost Pebble`, `Fossil Shell`, `Wild Grass`.
    - `raw`: `Old Bottle` (`sfts/treasure/old_bottle.png`), `Camel Bone` (`resources/camel_bone.webp`), `Pearl` (`sfts/treasure/pearl.webp`), `Pipi` (`sfts/treasure/pipi.webp`).
  - Trong chuỗi fallback cuối của `deliveryItemIcons`: ưu tiên `${ga}/crops/...`, `${ga}/crustaceans/...`, `${ga}/resources/...` trước các nhánh `${raw}/...`.
- **Rationale**: Loại bỏ 100% các đường dẫn 404 đã phát hiện khi đối chiếu trực tiếp với `assets/` và `assets/sunnyside.ts`.
- **Alternatives considered**:
  - Để rơi vào chuỗi fallback cuối: sẽ bắn nhiều 404 trung gian (ví dụ `Old Bottle` ở `sfts/treasure/` không có trong chuỗi fallback). Map tường minh giúp nạp ảnh đúng ngay ở request đầu tiên.

---

## R4 — 76 biểu tượng cá ủ `Aged` & `Prime Aged`

- **Decision**:
  - Khi `name.startsWith("Prime Aged ")` hoặc `name.startsWith("Aged ")` trong `deliveryItemIcons`:
    - Tính `kebab = fishName.toLowerCase().replace(/\s+/g, "-")`.
    - Thêm `${raw}/fish/aged/generated/${isPrime ? "prime-aged" : "aged"}-${kebab}.webp` làm URL đầu tiên.
    - Thêm ảnh cá tươi tương ứng (`specialFish[fishName]` hoặc `SALT_FISH_ICONS[fishName]` / `snake`) làm fallback kế tiếp.
- **Rationale**: Đã chạy script kiểm chứng tự động trên toàn bộ `38 × 2 = 76` tổ hợp với `assets/fish/aged/generated/` → **76/76 khớp 100%**, không có bất kỳ ngoại lệ tên tệp nào.
- **Alternatives considered**:
  - Giữ ảnh cá tươi chung cho cả 3 trạng thái: người dùng chọn hiển thị ảnh cá ủ riêng để phân biệt trực quan ngay trên đơn hàng.

---

## R5 — Chuẩn hóa slug hạt giống cây trồng trong `src/ui/panel-controls.js`

- **Decision**:
  - Tại `src/ui/panel-controls.js` dòng 735: đổi `cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase()` thành `cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase().replace(/\s+/g, "_")`.
- **Rationale**: Xác minh trực tiếp từ upstream `src/features/island/plots/lib/plant.ts` (`IMAGES`): `Broccoli: "brocolli"`, `Saltwort: "saltwort"`, `"Crystal Leaf": "crystal_leaf"`. Sửa lỗi URL chứa khoảng trắng `crops/crystal leaf/seed.png`.
- **Alternatives considered**:
  - Hardcode riêng `Crystal Leaf`: kém tổng quát hơn `.replace(/\s+/g, "_")`, dễ lỗi lại khi game thêm cây trồng 2 từ mới.

---

## R6 — `.gitignore` cho `assets/` & Kiểm thử tự động `tests/assets-verify.test.cjs`

- **Decision**:
  - Thêm `assets/` vào `.gitignore` tại root repository.
  - Tạo `tests/assets-verify.test.cjs`:
    - Nếu `!fs.existsSync(path.join(__dirname, "..", "assets"))` hoặc thiếu `assets/sunnyside.ts`, gọi `t.skip("local assets/ folder not present")` để luôn PASS sạch trên CI/máy không có folder `assets/`.
    - Khi có `assets/`, nạp trực tiếp các lát từ `sunflower_land_auto_farmer.js` và kiểm chứng 100% URL chính + fallback của `cookingIcon`, `fermentationIcon`, `SALT_FISH_ICONS`, `craftingIcon` (kể cả chế độ `strict = true`), `deliveryItemIcons` (kể cả 76 cá ủ & kho báu/tài nguyên), slug hạt giống `panel-controls.js`, và ưu tiên `game-assets` đối chiếu với `assets/` và `assets/sunnyside.ts`.
- **Rationale**: Bảo vệ lâu dài chống sai đường dẫn/đuôi ảnh trong mọi lần chỉnh sửa sau mà không tăng dung lượng kho Git.
- **Alternatives considered**:
  - Chỉ chạy script kiểm tra 1 lần rồi bỏ: không ngăn được hồi quy khi thêm vật phẩm mới.
