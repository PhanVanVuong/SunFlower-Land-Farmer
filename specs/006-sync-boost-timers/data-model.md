# Data Model: Đồng Bộ Tính Toán Thời Gian Hồi Tài Nguyên, Thú & Power Skills

**Feature**: `006-sync-boost-timers` | **Date**: 2026-12-26

## 1. Bảng Thời Hạn Hiệu Lực (`BOOST_EXPIRY_MS`)

| Tên vật phẩm | Thời hạn (ms) | Quy đổi | Thuộc `GOLDEN_SHRINE_BUFFS` |
|---|---|---|---|
| `Super Totem` | `7 * 86400000` | 7 ngày | Không |
| `Time Warp Totem` | `4 * 3600000` | 4 giờ | Không |
| `Harvest Hourglass` | `9 * 3600000` | 9 giờ | Không |
| `Orchard Hourglass` | `8 * 3600000` | 8 giờ | Không |
| `Timber Hourglass` | `4 * 3600000` | 4 giờ | Không |
| `Ore Hourglass` | `5 * 3600000` | 5 giờ | Không |
| `Blossom Hourglass` | `12 * 3600000` | 12 giờ | Không |
| `Gourmet Hourglass` | `6 * 3600000` | 6 giờ | Không |
| `Fisher's Hourglass` | `4 * 3600000` | 4 giờ | Không |
| `Legendary Shrine` | `24 * 3600000` | 24 giờ | Không |
| `Obsidian Shrine` | `14 * 86400000` | 14 ngày | **Có** |
| `Trading Shrine` | `30 * 86400000` | 30 ngày | Không |
| `Sparrow Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Toucan Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Badger Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Mole Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Moth Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Bantam Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Fox Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Stag Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Collie Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Tortoise Shrine` | `7 * 86400000` | 7 ngày | **Có** |
| `Boar Shrine` | `7 * 86400000` | 7 ngày | **Có** |

## 2. Cấu Trúc Cửa Sổ Tăng Tốc (`BoostWindow`)

- `from: number` — mốc bắt đầu hiệu lực (Unix ms, hữu hạn).
- `to: number` — mốc kết thúc hiệu lực (Unix ms, hữu hạn, `to > from`; có thể là `Number.MAX_SAFE_INTEGER` cho buff mở không hết hạn như `Golden Shrine` đang đặt, `Rapid Root`, `Turbofruit Mix`, `Greenhouse Glow`).
- `speed: number` — hệ số tốc độ (`> 1` tăng tốc, `0.5` cho `Flood`).

**Quy tắc gộp (`mergeBoostWindows`)**:
- Các khoảng cùng loại vật phẩm (hoặc cùng nhóm `TOTEM_BOOST_NAMES`, hoặc cùng Shrine gốc + `Golden Shrine`) được gộp union trước khi đẩy vào mảng tổng.
- Các cửa sổ khác loại trong mảng tổng được nhân chồng (`acc * w.speed`) trên từng phân đoạn thời gian.

## 3. Ánh Xạ Cửa Sổ Theo Hoạt Động

| Hoạt động | Totem (2× merged) | Hourglass | Shrine (gồm Golden Shrine) | Phân bón / Khác | Flood (0.5×) |
|---|---|---|---|---|---|
| **Crop** (`phaserCropWindows`) | Có | `Harvest Hourglass` (1.35×) | `Sparrow Shrine` (1.35×) | `Rapid Root` / `Sproutroot Surprise` (2×), `Power hour` (2×), `Sun Shower` (1-day: 2/3/4×; multi-day: 1.3/1.6/2×) | Có |
| **Fruit** (`phaserFruitStage`) | Có | `Orchard Hourglass` (1.35×) | `Toucan Shrine` (1.35×) | `Turbofruit Mix` (1.25×) | Có |
| **Tree** (`phaserTreeReadyAt`) | Có | `Timber Hourglass` (1.35×) | `Badger Shrine` (1.35×) | — | Có |
| **Stone** (`phaserStoneReadyAt`) | Có | `Ore Hourglass` (2×) | `Badger Shrine` (1.35×) | — | Có |
| **Flower** (`flowerHarvestChoice`, `Petal Blessed`) | **Không** | `Blossom Hourglass` (1.35×) | `Moth Shrine` (1.35×) | — | Có |
| **Oil** (`Grease Lightning`) | **Không** | — | `Stag Shrine` (1.35×) | — | Có |
| **Greenhouse** (`Greenhouse Guru`) | Có | Rice/Olive: `Harvest Hourglass` (1.35×); Grape: `Orchard Hourglass` (1.35×) | `Tortoise Shrine` (1.5×) | `Greenhouse Glow` (1.25× per-pot) | Không |
| **Animal** (`henAwakeAt`, `Barnyard Rouse`) | **Không** | — | `Chicken`: `Bantam Shrine` (1.35×); `Cow`/`Sheep`: `Collie Shrine` (1.35×); `Pig`: không | — | Không |

## 4. Bản Đồ Cooldown Power Skills (`powerReadyAt`)

- `Instant Growth`: `[72, 60, 48]` giờ
- `Tree Blitz`: `[24, 18, 12]` giờ
- `Salt Surge`: `[72, 60, 48]` giờ
- `Barnyard Rouse`: `[120, 96, 84]` giờ
- `Petal Blessed`: `[96, 84, 72]` giờ
- `Instant Gratification`: `[96, 84, 72]` giờ
- `Greenhouse Guru`: `[96, 84, 72]` giờ
- `Grease Lightning`: `[96, 84, 72]` giờ
- Hệ số trang bị đang mặc trên Bumpkin hoặc Farm Hand: `Luna's Crescent` (`×0.5`), `Ascension Staff` (`×0.9`).
