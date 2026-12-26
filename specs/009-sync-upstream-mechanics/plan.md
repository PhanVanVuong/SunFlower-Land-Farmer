# Implementation Plan: Đồng bộ cơ chế Weather nhiều ngày, Tornado khóa công trình, Pet Food Rebalance & Cooking Boost Windows

**Branch**: `009-sync-upstream-mechanics` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-sync-upstream-mechanics/spec.md`

## Summary

Đồng bộ 3 nhóm cơ chế mới từ repo gốc `sunflower-land/sunflower-land` (tới `v3.2.2-small-fixes`) vào userscript:
1. **Weather Multi-day Threats & Protection Cover (`v3.1.3` / `v3.1.13`)**: Bổ sung bộ helper thời tiết & lớp bảo vệ chuẩn (`Winter`/`Autumn Guardian` tại `event.startAt`, `Thaw Stone`/`Balk` theo `usedUntil`) vào `src/core/game-bridge.js`, cập nhật `phaserPlotWeatherLocked` cho đợt Great Freeze 2–3 ngày và thêm `isBuildingTornadoDisabled` chặn an toàn toàn bộ 12 công trình sản xuất (`Crafting Box`, 6 nhà Cooking, 3 Composter, `Aging Shed`, `Hen House`).
2. **Pet Food Rebalance (`v3.1.2`)**: Bổ sung bảng `PET_REQUEST_FOOD_XP` (đủ 67 món gồm 3 món Hard Truffle mới: `Ember-Roasted Truffle Potatoes`, `Truffle Cake`, `Creamy Truffle Risotto`) vào `src/data/game-data.js` và nâng cấp `petSortFoods` trong `src/modules/pets.js` tie-break theo XP thực tế trong từng nhóm độ khó.
3. **Cooking Queue Boost Windows & Golden Shrine (`v3.1.22` + `v3.1.0`)**: Thêm `cookingQueueReadyAts` (khớp `cookingReadiness.ts` & `boostWindows.ts`, hỗ trợ `Super Totem`/`Time Warp Totem`, `Gourmet Hourglass`, `Legendary Shrine`, `Boar Shrine`/`Golden Shrine` và bình dầu `oilSettledAt`) vào `src/modules/cooking.js` cho 5 nhà bếp, giữ nguyên `job.readyAt` cho `Fish Market`, đồng thời giữ nguyên toàn bộ fallback vô hại cho XState v5 & kiểm thử hiện có.

## Technical Context

**Language/Version**: JavaScript (ES2022) — Browser Userscript (Tampermonkey / Greasemonkey) + Node.js (CommonJS `.cjs` unit tests)

**Primary Dependencies**: Zero runtime npm dependencies; bundler nội bộ `scripts/build.js` ghép 27 module `src/` theo thứ tự `MANIFEST` cố định; test runner `node:test` tích hợp sẵn trong Node.js.

**Storage**: `localStorage` (`sfl-auto-farmer-settings-v1`, `sfl-auto-farmer-panel-position`, `sfl-auto-farmer-running`, `sfl-cooking-v1:*`) và `sessionStorage` (`sfl-auto-farmer-error-refresh-history`) — KHÔNG thay đổi định dạng lưu trữ hay thêm key mới.

**Testing**: `node scripts/build.js --verify` (chạy `node --check sunflower_land_auto_farmer.js` + toàn bộ 33 file `tests/*.test.cjs`, hiện 277 unit tests).

**Target Platform**: Trình duyệt web chạy `https://sunflower-land.com/*` (`@run-at document-end`, `@grant none`, `@noframes`).

**Project Type**: Single-file browser userscript đóng gói từ kiến trúc mô-đun `src/`.

**Performance Goals**: Toàn bộ hàm tính toán thuần (`weatherUnprotectedThreat`, `isBuildingTornadoDisabled`, `petSortFoods`, `cookingQueueReadyAts`) chạy O(n) với n rất nhỏ (< 20 phần tử), < 1ms/tick, không phát sinh truy vấn DOM/Fiber bổ sung.

**Constraints**:
- Bảo toàn tuyệt đối thứ tự `MANIFEST` trong `scripts/build.js` và các mốc slice của toàn bộ `tests/*.test.cjs` (chi tiết trong [contracts/sync-upstream-mechanics.md](contracts/sync-upstream-mechanics.md)).
- Mọi trạng thái tiếng Việt có dấu; giữ nguyên tên vật phẩm/công trình/sự kiện tiếng Anh gốc.
- Không thêm tùy chọn UI dư thừa.

**Scale/Scope**: Chỉnh sửa có mục tiêu trên 6 file nguồn trong `src/` (`game-bridge.js`, `game-data.js`, `pets.js`, `cooking.js`, `crafting-box.js`, `salt-and-compost.js`, `hen-house.js` — tổng 7 file nguồn) và bổ sung unit tests hồi quy trong 6 file test tương ứng.

## Constitution Check

*GATE: Checked pre-design (Phase 0) and re-checked post-design (Phase 1).*

| Nguyên tắc | Pre-Design | Post-Design | Ghi chú tuân thủ |
|---|---|---|---|
| **I. Mục tiêu & Kiến trúc phát hành** | PASS | PASS | Chỉ sửa trong `src/`, không thêm file ngoài `MANIFEST`, build & kiểm chứng bằng `node scripts/build.js --verify`, trạng thái tiếng Việt có dấu & tên game tiếng Anh gốc. |
| **II. Giao diện Shadow DOM & Preset nhanh** | PASS | PASS | Không thêm control dư thừa; 3 món Truffle mới tự nạp vào danh sách món Pet hiện có với `PET_FOOD_ID` chuẩn và giữ nguyên 3 chế độ panel & sao lưu JSON. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | PASS | Đọc hoàn toàn từ snapshot `gameService` (`game.weather`, `collectibles`, `boostHistory`, `buildings`), không mở modal hay gửi dispatch khi công trình bị Tornado khóa. |
| **IV. Chống Phát Hiện & Bảo Vệ Phiên** | PASS | PASS | Bỏ qua công trình bị Tornado khóa kèm defer 15s, không tạo vòng lặp click/dispatch lỗi. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | PASS | PASS | Giữ nguyên 100% storage keys & tương thích ngược `parseSettingsBackup`; không thêm quét DOM/Fiber mới; không tạo task/timer rò rỉ mới. |
| **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code** | PASS | PASS | Mọi hằng số & công thức đều đối chiếu trực tiếp từ mã nguồn upstream `sunflower-land` (zero `UNVERIFIED`), bổ sung unit test thuần Node cho toàn bộ hàm mới/sửa. |

## Project Structure

### Documentation (this feature)

```text
specs/009-sync-upstream-mechanics/
├── spec.md                                 # Đặc tả chức năng (/speckit-specify)
├── checklists/
│   └── requirements.md                     # Checklist chất lượng đặc tả (16/16 PASS)
├── plan.md                                 # File này (/speckit-plan)
├── research.md                             # Quyết định kỹ thuật & đối chiếu upstream
├── data-model.md                           # Lược đồ thực thể, bảng XP 67 món & quy tắc
├── contracts/
│   └── sync-upstream-mechanics.md          # Hợp đồng hàm & ràng buộc slice boundary
├── quickstart.md                           # Hướng dẫn chạy kiểm chứng end-to-end
└── tasks.md                                # Sinh ở bước tiếp theo (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── core/
│   └── game-bridge.js          # Weather cover helpers, phaserPlotWeatherLocked, isBuildingTornadoDisabled, weatherFloodWindows
├── data/
│   └── game-data.js            # PET_REQUEST_FOOD_XP (67 món), PET_REQUESTS, PET_FOOD_XP
└── modules/
    ├── pets.js                 # petSortFoods tie-break theo PET_FOOD_XP
    ├── cooking.js              # COOKING_OIL_RATE/CLOCK_RATE, cookingQueueReadyAts, cookingHasReady/WaitingUntil/QueueFull, Tornado guard
    ├── crafting-box.js         # isCraftingBoxDisabled ủy quyền cho isBuildingTornadoDisabled
    ├── salt-and-compost.js     # Tornado guard cho Aging Shed (tickSalt) và 3 Composter (tickComposter)
    └── hen-house.js            # Tornado guard cho Hen House (henSchedule + tickHen)

tests/
├── boost-windows.test.cjs      # Test Great Freeze 2–3 ngày, Guardian/Thaw Stone, Tornado helper, Flood cover
├── crafting-box.test.cjs       # Test Tornado 2–3 ngày + Autumn Guardian / Balk
├── cooking.test.cjs            # Test cookingQueueReadyAts (Golden Shrine, Boar, Gourmet, Legendary, Totem, Oil, Fish Market) + Tornado guard
├── pet-house.test.cjs          # Test 3 món Hard Truffle + petSortFoods XP tie-break
├── hen-cure.test.cjs           # Test Tornado guard trên henSchedule & tickHen
└── salt-work.test.cjs          # Test Tornado guard trên Aging Shed & Composter
```

**Structure Decision**: Giữ nguyên kiến trúc mô-đun hiện hành của dự án (`src/` → `scripts/build.js` → `sunflower_land_auto_farmer.js`), không tạo thêm file module mới nên không làm thay đổi mảng `MANIFEST`.

## Complexity Tracking

Không có vi phạm Hiến pháp nào cần giải trình.
