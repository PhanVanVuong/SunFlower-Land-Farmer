# Research: Đồng Bộ Tính Toán Thời Gian Hồi Tài Nguyên, Thú & Power Skills

**Feature**: `006-sync-boost-timers` | **Date**: 2026-12-26

## 1. Thời hạn hiệu lực của vật phẩm tăng tốc tạm thời (`EXPIRY_COOLDOWNS`)

- **Decision**: Đồng bộ bảng `BOOST_EXPIRY_MS` trong `src/core/game-bridge.js` khớp tuyệt đối với `EXPIRY_COOLDOWNS` trong `sunflower-land/sunflower-land` (`main`: `src/features/game/lib/collectibleBuilt.ts`):
  - `Time Warp Totem`: `4 * 3600000` (4h, sửa từ 2h)
  - `Super Totem`: `7 * 86400000` (7d)
  - `Harvest Hourglass`: `9 * 3600000` (9h, sửa từ 6h)
  - `Orchard Hourglass`: `8 * 3600000` (8h, sửa từ 6h)
  - `Timber Hourglass`: `4 * 3600000` (4h)
  - `Ore Hourglass`: `5 * 3600000` (5h, sửa từ 3h)
  - `Blossom Hourglass`: `12 * 3600000` (12h, sửa từ 4h)
  - `Gourmet Hourglass`: `6 * 3600000` (6h)
  - `Fisher's Hourglass`: `4 * 3600000` (4h)
  - `Legendary Shrine`: `24 * 3600000` (24h)
  - `Obsidian Shrine`: `14 * 86400000` (14d)
  - `Trading Shrine`: `30 * 86400000` (30d)
  - Pet Shrines (7d = `7 * 86400000`): `Sparrow Shrine`, `Toucan Shrine`, `Badger Shrine`, `Mole Shrine`, `Moth Shrine`, `Bantam Shrine`, `Fox Shrine`, `Stag Shrine`, `Collie Shrine`, `Tortoise Shrine`, `Boar Shrine`.
- **Rationale**: Đo trực tiếp từ mã nguồn gốc `collectibleBuilt.ts` của game; 5 mốc cũ trong bot bị thiếu từ 2 đến 8 giờ, và các Shrine mới (`Stag`, `Collie`, `Tortoise`, `Boar`, `Legendary`, `Obsidian`) bị bỏ qua hoàn toàn do `if (!dur) continue;`.
- **Alternatives considered**: Giữ nguyên bảng cũ và chỉ vá lẻ từng Shrine — bị loại vì `Time Warp Totem` và 4/5 loại Hourglass vẫn lệch thời hạn.

## 2. Cơ chế đại diện của `Golden Shrine`

- **Decision**: Thêm danh sách `GOLDEN_SHRINE_EXCLUDED = new Set(["Legendary Shrine", "Trading Shrine"])` và tập `GOLDEN_SHRINE_BUFFS` (gồm `Obsidian Shrine` và mọi Pet Shrine ngoại trừ `Legendary Shrine` & `Trading Shrine`), cùng helper `goldenShrinePeriods(game)` đọc cả vật phẩm đang đặt (`coordinates !== undefined && Number.isFinite(placedAt)` → `{ from: placedAt, to: Number.MAX_SAFE_INTEGER }`) và `game.boostHistory?.["Golden Shrine"]`. Trong `collectBoostWindows`, với mỗi `name` thuộc `GOLDEN_SHRINE_BUFFS`, đẩy các khoảng của `goldenShrinePeriods(game)` vào chung `bucket` của `name` trước khi gọi `mergeBoostWindows(bucket)`. Đồng thời cập nhật `henHasActiveBantamShrine` nhận diện `Golden Shrine` đang đặt (`placedAt <= now`).
- **Rationale**: Khớp 100% với `getGoldenShrinePlacedPeriods` và `getBoostWindows` trong `collectibleBuilt.ts` / `boostWindows.ts`: Golden Shrine đứng thay cho từng Shrine được hỗ trợ và **merge** (không nhân đôi) khi đặt cùng Shrine gốc.
- **Alternatives considered**: Đọc `createdAt` của `Golden Shrine` thay vì `placedAt` — bị loại vì `collectibleBuilt.ts` ghi rõ `placement.coordinates && placement.placedAt !== undefined` (bản sao chưa đóng dấu `placedAt` không được tính từ t=0). Có thể fallback nhẹ `placedAt ?? createdAt`? Không, tuân thủ đúng game: chỉ tính `Number.isFinite(item?.placedAt)` cho đặt trực tiếp (và luôn đọc `boostHistory["Golden Shrine"]`).

## 3. Thời tiết `Weather Flood` (`0.5×`) & `Sun Shower` (1-day vs multi-day)

- **Decision**:
  - Tách helper dùng chung `weatherFloodWindows(game)` ngay trong khối boost của `src/core/game-bridge.js` (nằm trong slice của `tests/boost-windows.test.cjs`), trả về cửa sổ `speed: 0.5` đã gộp khi có event `flood` trong `game.weather?.forecast` không được Guardian hoặc Sandbag bảo vệ.
  - Gắn `weatherFloodWindows(game)` vào cả 6 luồng chịu ảnh hưởng theo `boostWindows.ts`: `phaserCropWindows`, `phaserFruitStage`, `phaserTreeReadyAt`, `phaserStoneReadyAt`, `flowerHarvestChoice` (`src/modules/flowers.js`), `Petal Blessed` và `Grease Lightning` (`src/modules/power-skills.js`).
  - Trong `phaserCropWindows`, phân biệt Sun Shower 1-day (`2 / 3 / 4`) vs multi-day cũ (`1.3 / 1.6 / 2`): sự kiện là 1-day khi `ev.startAt >= ONE_DAY_WEATHER_FROM` (`Date.UTC(2026, 11, 28)`) hoặc `(ev.endAt - ev.startAt) <= 86400000` (tự động bao phủ tài khoản Early Access từ `2026-12-21`).
- **Rationale**: Khớp `getWeatherFloodWindows` và `getSunShowerSpeeds` (`SUN_SHOWER_SPEED = { base: 2, boosted: 3, both: 4 }`, `MULTI_DAY_SUN_SHOWER_SPEED = { base: 1.3, boosted: 1.6, both: 2 }`) trong `boostWindows.ts` và `weather.ts`.
- **Alternatives considered**: Chỉ kiểm tra cờ feature `ONE_DAY_WEATHER_EARLY_ACCESS` — kiểm tra thêm `(ev.endAt - ev.startAt) <= 86400000` không phụ thuộc vào cấu trúc cờ beta và chính xác với cả farm thường lẫn Early Access.

## 4. Thời điểm thức dậy của thú (`henAwakeAt`) và tính tương thích slice của `tests/wait-timers.test.cjs`

- **Decision**:
  - Ánh xạ Shrine theo loài thú chuẩn `ANIMAL_SLEEP_SHRINE`: `Chicken → "Bantam Shrine"`, `Cow → "Collie Shrine"`, `Sheep → "Collie Shrine"`, còn lại (`Pig`, ...) → `null` (không có Shrine, không có Totem).
  - Trong `henAwakeAt(animal, game)`: nếu `animal.baseDurationMs === undefined` trả về `Number(animal.awakeAt || 0)`. Ngược lại, xác định loài qua `animal.type || "Chicken"` (giữ mặc định `"Chicken"` cho dữ liệu mock cũ trong test không truyền `type`!). Nếu `typeof collectBoostWindows === "function" && typeof computeReadyAt === "function"`, tái sử dụng trực tiếp; nếu chạy cô lập trong `tests/wait-timers.test.cjs` (chỉ slice `henAwakeAt..henFeedShortfall`), giữ nhánh tính nội tuyến đã hỗ trợ đúng `shrineName` + `Golden Shrine`.
- **Rationale**: Bảo toàn 100% tương thích với `tests/wait-timers.test.cjs` (không phá slice boundary) đồng thời khớp chính xác `getAnimalBoostWindows` trong `boostWindows.ts` và `getAnimalReadyAt` trong `animals.ts`.
- **Alternatives considered**: Gọi trực tiếp `collectBoostWindows` không có fallback — sẽ gây `ReferenceError` trong `tests/wait-timers.test.cjs`.

## 5. Đồng bộ điều kiện & cooldown của Power Skills (`src/modules/power-skills.js`)

- **Decision**:
  - `Petal Blessed`: sửa speedMap về `{ "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 }` + `weatherFloodWindows(game)` (xóa `Super Totem`, `Time Warp Totem`, `Hummingbird Shrine`).
  - `Greenhouse Guru`: tính `computeReadyAt(Number(pl.plantedAt || 0), baseMs, windows)` với `Super Totem: 2`, `Time Warp Totem: 2`, `Tortoise Shrine: 1.5`, cộng thêm `Harvest Hourglass: 1.35` (cho `Rice`/`Olive`) hoặc `Orchard Hourglass: 1.35` (cho `Grape`), và `Greenhouse Glow: 1.25` (nếu `pot.fertiliser?.name === "Greenhouse Glow"` và `Number.isFinite(pot.fertiliser.fertilisedAt)`).
  - `Grease Lightning`: truyền `{ "Stag Shrine": 1.35 }` + `weatherFloodWindows(game)` vào `collectBoostWindows`.
  - `powerReadyAt`: đã xác nhận khớp 100% với `skillUsed.ts` và `bumpkinSkills.ts` (8 skill × 3 rank + `Luna's Crescent` ×0.5 + `Ascension Staff` ×0.9). Giữ nguyên logic và bổ sung unit test hồi quy đầy đủ.
- **Rationale**: Loại bỏ toàn bộ sai lệch giữa `flowers.js` và `power-skills.js`, và đảm bảo `Greenhouse Guru` / `Grease Lightning` không kích hoạt nhầm khi cây/mỏ dầu đã hồi xong nhờ Totem/Hourglass/Shrine/Golden Shrine.
- **Alternatives considered**: Tách thêm file module mới cho boost — không cần thiết và sẽ làm phức tạp `MANIFEST` + test slices; giữ tập trung trong `game-bridge.js`, `hen-house.js`, `flowers.js`, `power-skills.js` là tối ưu nhất.
