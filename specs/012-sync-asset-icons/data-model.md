# Data Model: Chuẩn Hóa & Đồng Bộ Biểu Tượng Vật Phẩm Theo Kho Tài Nguyên Game (`012-sync-asset-icons`)

**Date**: 2026-12-30  
**Spec**: [spec.md](file:///e:/sunflower-land-famer/specs/012-sync-asset-icons/spec.md)  
**Research**: [research.md](file:///e:/sunflower-land-famer/specs/012-sync-asset-icons/research.md)

---

## 1. `AssetSourceTier`
Phân cấp 2 nguồn phân phối ảnh hợp lệ:
- `"game-assets"` (`https://sunflower-land.com/game-assets/...`): Nguồn ưu tiên số 1 cho mọi đường dẫn có mặt trong `assets/sunnyside.ts` (hoặc CDN vòng đời cây trồng `crops/{slug}/{seed|crop}.png`).
- `"raw-assets"` (`https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/...`): Nguồn chính cho mọi ảnh chỉ tồn tại trong thư mục `assets/` (không nằm trong `sunnyside.ts`), và là nguồn dự phòng thứ 2 cho các mục có ở cả 2 nguồn (`coins`, `Fish Oil`, `Giant Isopod`).

## 2. `IconResolutionEntry`
Cấu trúc ánh xạ từ tên vật phẩm game sang danh sách URL có thứ tự:
- `itemName: string` — Tên vật phẩm tiếng Anh gốc của game (không rỗng).
- `category: "delivery" | "crafting" | "cooking" | "fermentation" | "fish" | "crop" | "fruit" | "flower"` — Nhóm phân hệ phát sinh biểu tượng.
- `primaryUrl: string` — URL ưu tiên đầu tiên (phải bắt đầu bằng `https://`, không chứa khoảng trắng thô).
- `fallbackUrls: string[]` — Danh sách URL dự phòng (không trùng lặp `primaryUrl`).
- `mustExistIn: "sunnyside" | "local-assets" | "crop-cdn"` — Quy tắc xác thực nguồn tồn tại của `primaryUrl`.

## 3. `AgedFishIconRule`
Ánh xạ riêng cho 76 biến thể cá ủ (`38 × 2`):
- `prefix: "Aged " | "Prime Aged "`
- `fishName: string` — Thuộc 38 loài `SALT_FISH_NAMES`.
- `kebabSlug: string` — `fishName.toLowerCase().replace(/\s+/g, "-")`.
- `primaryPath: string` — `fish/aged/generated/${prefix === "Prime Aged " ? "prime-aged" : "aged"}-${kebabSlug}.webp` (bắt buộc tồn tại trong `assets/fish/aged/generated/`).
- `fallbackPath: string` — Đường dẫn cá tươi tương ứng (`fish/${specialFish[fishName] || fSlug + ".png"}`).

## 4. `CropSeedSlugRule`
Quy tắc chuẩn hóa tên cây trồng/hạt giống thành đường dẫn CDN:
- `cropName: string` — Tên cây sau khi bỏ hậu tố `" Seed"` (nếu có).
- `slug: string` — `cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase().replace(/\s+/g, "_")`.
- **Constraint**: Không chứa khoảng trắng (`!/\s/.test(slug)`): `"Broccoli"` → `"brocolli"`, `"Saltwort"` → `"saltwort"`, `"Crystal Leaf"` → `"crystal_leaf"`.

## 5. `CraftingIconMode`
Tham số kiểm soát độ chặt của `craftingIcon(name, strict = false)`:
- `strict: boolean` (mặc định `false`).
- Khi `strict === true`: chỉ trả về mảng URL khác rỗng khi `name` khớp nhóm chế tạo thực sự (`materialSlugs`, `specialIcons`, `"Doll"`, `/ Doll$/`, `/ Bed$/`, `/ Bear$/`, `/ Plush$/`); trả về `[]` cho mọi tên khác.
- Khi `strict === false`: giữ nguyên fallback `[gameAssets/crafting/${snake}.webp, rawAssets/sfts/${snake}.webp]`.

## 6. `LocalAssetsMirrorPolicy`
Quy tắc quản lý thư mục tham chiếu cục bộ:
- `ignorePattern: "assets/"` — Ghi trong `.gitignore` ở gốc repository để loại trừ toàn bộ 3,201 tệp cục bộ khỏi Git.
- `testSkipPolicy`: Trong `tests/assets-verify.test.cjs`, nếu `!fs.existsSync("assets")` hoặc `!fs.existsSync("assets/sunnyside.ts")` → gọi `t.skip(...)` và trả 0 lỗi.
