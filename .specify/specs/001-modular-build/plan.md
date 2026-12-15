# Implementation Plan: Tách mô-đun mã nguồn & Pipeline Build Node.js thuần (`001-modular-build`)

**Branch**: `001-modular-build` | **Date**: 2026-12-15 | **Spec**: [spec.md](file:///e:/sunflower-land-famer/.specify/specs/001-modular-build/spec.md)

**Input**: Đặc tả từ [.specify/specs/001-modular-build/spec.md](file:///e:/sunflower-land-famer/.specify/specs/001-modular-build/spec.md) và Hiến pháp dự án [.specify/memory/constitution.md](file:///e:/sunflower-land-famer/.specify/memory/constitution.md).

---

## Summary

Tách file nguyên khối [sunflower_land_auto_farmer.js](file:///e:/sunflower-land-famer/sunflower_land_auto_farmer.js) (10.565 dòng, bản `v1.5.39`) thành **24 file mô-đun** theo đúng cấu trúc `src/` (`meta.js`, `core/`, `data/`, `ui/`, `captcha/`, `modules/`), và xây dựng script đóng gói thuần Node.js [scripts/build.js](file:///e:/sunflower-land-famer/scripts/build.js) nối lại theo đúng thứ tự phụ thuộc để tái tạo 100% logic gốc, đồng bộ `@version` và tự động chạy `node --check`.

---

## Technical Context

- **Language/Version**: JavaScript (ES2022+, Userscript IIFE) & Node.js thuần (`v24.20.0`)
- **Primary Dependencies**: Không có (0 runtime dependencies, 0 build dependencies — chỉ dùng `node:fs`, `node:path`, `node:child_process`)
- **Storage**: Giữ nguyên 100% keys trong `localStorage` & `sessionStorage`
- **Testing**: `node --check` + `node --test tests/*.test.cjs` (203 unit tests hiện có)
- **Target Platform**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`
- **Project Type**: Single-file Userscript build từ thư mục mô-đun `src/`
- **Performance Goals**: Thời gian build `< 2s`, zero overhead runtime so với bản gốc
- **Constraints**: Bảo toàn tuyệt đối thứ tự TDZ và toàn bộ ranh giới `source.indexOf(...)` của 203 unit tests
- **Scale/Scope**: 10.565 dòng mã nguồn chia thành 24 mô-đun nhỏ gọn

---

## Constitution Check

*Đối chiếu trực tiếp với [.specify/memory/constitution.md](file:///e:/sunflower-land-famer/.specify/memory/constitution.md) (`v1.0.0`):*

| Mục Hiến pháp | Trạng thái | Ghi chú tuân thủ |
|---|---|---|
| **I. Single-file Userscript + Zero Runtime Deps** | PASS | Đầu ra là 1 file duy nhất bọc trong 1 IIFE `(() => { "use strict"; ... })()`, không nhúng thư viện ngoài |
| **I. Thư mục `src/` (`core/`, `modules/`, `ui/`, `data/`, `captcha/`)** | PASS | Đủ đúng 5 thư mục con quy định + `src/meta.js` cho Userscript header |
| **I. Build script thuần Node.js + đồng bộ `@version` + `node --check`** | PASS | `scripts/build.js` chỉ dùng module chuẩn Node, tự đồng bộ `@version` và chạy `node --check` |
| **I. `@grant none`** | **NGOẠI LỆ TẠM THỜI** | Ghi nhận trong bảng Complexity Tracking bên dưới: giữ `@grant GM_xmlhttpRequest` + `@grant unsafeWindow` để bảo đảm 100% logic gốc không gãy Delivery P2P |
| **II. Shadow DOM UI & Event Isolation** | PASS | Không thay đổi DOM/CSS/event isolation, tách nguyên vẹn vào `src/ui/` |
| **III. Tương tác Game & Task Runner** | PASS | Giữ nguyên 100% logic XState/Phaser/DOM và các máy trạng thái công trình |
| **IV. Anti-Ban & Session Guard** | PASS | Không thay đổi hành vi ở pha tách file; tạo nền tảng sạch để triển khai ở spec sau |
| **V. Storage keys, `_tickId` cache, `stop()`** | PASS | Bảo toàn 100% storage keys, cache và quy trình dọn dẹp |
| **VI. Pure functions, Unit Tests, không rút gọn code** | PASS | 203/203 unit test PASS trên file build; toàn bộ mã nguồn được tách đầy đủ không rút gọn |

---

## Project Structure

### Documentation (this feature)

```text
.specify/specs/001-modular-build/
├── spec.md              # Đặc tả yêu cầu (đã tạo)
├── plan.md              # Kế hoạch chia file & build pipeline (file này)
└── tasks.md             # Danh sách task triển khai (sẽ tạo sau khi duyệt)
```

### Source Code (repository root)

```text
scripts/
└── build.js                          # Script Node thuần: nối manifest -> đồng bộ @version -> node --check

src/
├── meta.js                           # Dòng 1–19      (19 dòng)   : Userscript header, IIFE open, guard #sfl-auto-farmer
├── core/
│   ├── helpers.js                    # Dòng 20–93     (74 dòng)   : Hằng số chung, formatLogTime, pushStatusLog, parseSettingsBackup, pruneExpiredMaps
│   ├── state.js                      # Dòng 295–354   (60 dòng)   : CAPTCHA_SELECTOR, enabled, runtime flags, CROP/FRUIT_SEASONS, uiEl, log
│   ├── runtime.js                    # Dòng 2639–2935 (297 dòng)  : miningSpeed, autoReload, visible, keepAlive, stop(), danger(), simClick, disaster, errorDialogSnapshot
│   ├── dialogs.js                    # Dòng 3640–3926 (287 dòng)  : handleWaitingDialog, rewardBox, ERROR_REFRESH_KEY, tryConnectionAgain, tryErrorRefresh, tryCloseDialog
│   ├── game-bridge.js                # Dòng 3927–4340 (414 dòng)  : reactRoot, fibers, applyMapView, gameContext, gameBridge, phaserScene, boost/readyAt calculators
│   ├── actions.js                    # Dòng 5464–5602 (139 dòng)  : hitPoint, click(), findSaveButtons, tickSave, beginWoodRow
│   └── loop.js                       # Dòng 10092–10565 (474 dòng): Hàm tick() chính, nút Start/Stop, unload handler, auto-resume, đóng IIFE })();
├── data/
│   └── game-data.js                  # Dòng 94–294    (201 dòng)  : SUPPORTED_POWER_SKILLS, COOKING_BUILDINGS, SALT_FISH_*, FERMENTATION_*, COOKING_FOODS, PET_*, FLOWER_*
├── ui/
│   ├── panel-markup.js               # Dòng 355–974   (620 dòng)  : Shadow DOM #sfl-auto-farmer, CSS (320px/400px/collapsed), HTML template, mountPanel()
│   ├── panel-controls.js             # Dòng 975–2582  (1608 dòng) : Priority drag-drop, seasonal presets, saveSettings, social rows, ITEM_ICONS/pickers, tabs, backup JSON, panel drag
│   └── status-log.js                 # Dòng 2583–2638 (56 dòng)   : Status log drawer (renderStatusLog, toggleStatusLog, copy/clear)
├── captcha/
│   └── solver.js                     # Dòng 2936–3639 (704 dòng)  : CAPTCHA_SOLVER_CONFIG, rotate/jigsaw/drag-crop solver, trySolveCaptcha, tryContinueCaptchaSuccess
└── modules/
    ├── scan.js                       # Dòng 4341–4821 (481 dòng)  : powerStatus, renderPowerSkills, clickableElement, seedControls, selectAvailableSeed, scan()
    ├── power-skills.js               # Dòng 4822–5463 (642 dòng)  : Power Skills DOM helpers, allTreesChopped, treeBlitzRecoveryStats, powerReadyAt, tickPower()
    ├── salt-and-compost.js           # Dòng 5603–6281 (679 dòng)  : Salt Nodes (tickSaltNode), Aging Shed (tickSalt), Honey (tickHoney), Composter (tickComposter)
    ├── tools-and-seeds.js            # Dòng 6282–6900 (619 dòng)  : Workbench Axe/Pickaxe/Salt Rake & Daily Shipment (tickAxeRestock), Seed Buy (tickSeedBuy)
    ├── hen-house.js                  # Dòng 6901–7444 (544 dòng)  : Hen House schedule, XP/bounty, feed mixing, tickHen()
    ├── cooking.js                    # Dòng 7445–7873 (429 dòng)  : Cooking buildings queue/capacity/plan persistence, tickCooking()
    ├── social-and-giant-fruit.js     # Dòng 7874–8305 (432 dòng)  : Giant Fruit (tickGiantFruit) & Help Farm / Cheers (tickSocial)
    ├── flowers.js                    # Dòng 8306–8473 (168 dòng)  : Flower harvest, crossbreed recipe step, tickFlowerPlant()
    ├── pets.js                       # Dòng 8474–8870 (397 dòng)  : Pet feeding, requests UI, tickPet(), findSleepingPetCandidate(), tickPetWake()
    ├── delivery.js                   # Dòng 8871–9711 (841 dòng)  : P2P prices & Coin Converter, Delivery economics/boosts/sorting/auto-cook/auto-skip/UI, tickDelivery()
    └── crafting-box.js               # Dòng 9712–10091 (380 dòng) : Crafting Box recipes, recursive sub-recipe resolution, tickCraftingBox()

sunflower_land_auto_farmer.js         # File phát hành đầu ra (được sinh bởi scripts/build.js — giữ nguyên tên hiện tại)
tests/*.test.cjs                      # Bộ 203 unit test hiện có (chạy PASS không cần sửa)
```

### Thứ tự ghép (Manifest Order) trong `scripts/build.js`

Để bảo toàn **100% thứ tự khai báo TDZ** và **100% ranh giới slice của `tests/*.test.cjs`**, `scripts/build.js` nối đúng 24 file theo thứ tự tuyến tính sau (không chèn banner/comment chen ngang làm lệch slice):

1. `src/meta.js`
2. `src/core/helpers.js`
3. `src/data/game-data.js`
4. `src/core/state.js`
5. `src/ui/panel-markup.js`
6. `src/ui/panel-controls.js`
7. `src/ui/status-log.js`
8. `src/core/runtime.js`
9. `src/captcha/solver.js`
10. `src/core/dialogs.js`
11. `src/core/game-bridge.js`
12. `src/modules/scan.js`
13. `src/modules/power-skills.js`
14. `src/core/actions.js`
15. `src/modules/salt-and-compost.js`
16. `src/modules/tools-and-seeds.js`
17. `src/modules/hen-house.js`
18. `src/modules/cooking.js`
19. `src/modules/social-and-giant-fruit.js`
20. `src/modules/flowers.js`
21. `src/modules/pets.js`
22. `src/modules/delivery.js`
23. `src/modules/crafting-box.js`
24. `src/core/loop.js`

### Cơ chế hoạt động của `scripts/build.js`

1. Đọc danh sách 24 file trong `MANIFEST`, kiểm tra đủ file (thiếu file → báo lỗi tiếng Việt + `process.exit(1)`).
2. Đọc phiên bản từ `src/meta.js` (hoặc truyền `--version X.Y.Z` để cập nhật đồng bộ cả `// @version` trong `src/meta.js` và chuỗi fallback `brand-ver` trong `src/ui/panel-markup.js`).
3. Nối nội dung theo đúng thứ tự, ghi ra file đầu ra (`sunflower_land_auto_farmer.js`).
4. Tự động chạy `node --check <output-file>` qua `execFileSync(process.execPath, ["--check", outFile])`.
5. Nếu truyền cờ `--verify`, tự động chạy tiếp `node --test tests/*.test.cjs`.
6. In báo cáo gọn: số mô-đun, phiên bản `@version`, kích thước file, trạng thái `node --check`.

---

## Complexity Tracking

| Ngoại lệ / Điểm cần xác nhận | Lý do cần thiết | Phương án đơn giản hơn bị từ chối vì |
|---|---|---|
| Giữ tạm `@grant GM_xmlhttpRequest` & `@grant unsafeWindow` thay vì `@grant none` | Tính năng Delivery P2P đang dùng `GM_xmlhttpRequest` để gọi `https://sfl.world/api/v1/prices` (vượt CORS) và `unsafeWindow` để truy cập DOM gốc; mục tiêu pha `001-modular-build` là **100% giống hệt logic cũ** | Đổi ngay sang `@grant none` sẽ làm gãy tải giá P2P Delivery ngay trong pha tách file — nên tách thành spec riêng nếu muốn loại bỏ `GM_xmlhttpRequest` |
| Giữ tên file đầu ra `sunflower_land_auto_farmer.js` thay vì đổi thành `sunflower-auto-farmer.user.js` | `@updateURL`/`@downloadURL` trên GitHub `main`, `constitution.md` Mục I và 100% `tests/*.test.cjs` đang trỏ tới `sunflower_land_auto_farmer.js` | Đổi tên file sẽ làm đứt tự động cập nhật Tampermonkey của các máy đang cài và phải sửa toàn bộ bộ test |
