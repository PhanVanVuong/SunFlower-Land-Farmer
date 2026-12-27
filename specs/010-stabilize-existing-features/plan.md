# Implementation Plan: Sửa lỗi & Ổn định chức năng hiện có

**Branch**: `010-stabilize-existing-features` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/010-stabilize-existing-features/spec.md`

## Summary

Khắc phục 10 nhóm lỗi logic, đồng bộ trạng thái và độ ổn định trên các chức năng hiện có của `v1.5.54` mà không thêm module trò chơi mới và không động tới CAPTCHA:
1. **Vòng đời phiên chạy, cấu hình & bảo vệ reload (`US1`)**: Đọc `RUN_STATE_KEY` trước khi auto-start; thêm nhánh xóa trắng & kiểm tra hợp lệ cho `gift-target-farm` trong `saveSettings()`; mở rộng điều kiện nút `#start` (9 tùy chọn mới) và đồng bộ chấm trạng thái tab `social` + `settings`; thêm `hasActiveBlockingTask()` chặn `checkAutoReload()` lúc 07:00 cắt ngang tác vụ đang chạy; khóa `tickPetWake()` khi Pet House / `pet-wake` tắt; reset `tick._errCount` & `giftClaimFailCount` trong `stop()`; dọn định kỳ `rewardBoxSkippedIds`.
2. **Power Skills & nhận diện Collectible thống nhất (`US2`)**: Sửa 3 DOM ID sai trong `tickPower` (`auto-salt-node` + `Ascended Idol`, `auto-hen` chỉ chờ `Hen House`, `auto-flower` + `auto-plant-flower`/`auto-harvest-flower`); bổ sung helper chung `hasBuiltCollectible(game, name, now)` duyệt mọi `collectibleSurfaces(game)` với lọc `coordinates && readyAt <= now && !used` và đồng nhất hóa toàn bộ điểm kiểm tra vật phẩm trong `src/`.
3. **Aging Rack & Spice Rack Direct Dispatch (`US3`)**: Ưu tiên gửi trực tiếp các sự kiện đã xác minh (`agingRack.started`, `agingRack.collected`, `spiceRack.started`, `spiceRack.collected`) kèm công thức tính `Salt` thực tế (`AGING_FISH_BASE_XP` 38 loài cá + `agingSaltCost` có `Ager` và `Surfer Hair`), bọc `try/catch` tạm hoãn tức thời khi bị từ chối, trừ đúng hạn mức sau xác nhận state, và giữ luồng mở hộp thoại DOM làm dự phòng.
4. **Cây sự kiện `Saltwort` & `Crystal Leaf` (`US4`)**: Bổ sung `CROP_GROW_SECONDS` (`43200` / `86400`), `DELIVERY_BETTY_SELL_PRICES["Crystal Leaf"] = 50`, `SEED_BUY_RULES` (`baseStock = 0`, `price = 10`, `"Crop Plot"` để không auto-buy hạt retired), và cập nhật `seasonalCropSeeds(season, game)` hiển thị/chọn trồng khi người chơi có hạt trong kho.
5. **Hỗ trợ kiểm thử cục bộ (`US5`)**: Thêm cờ `--dev` vào `scripts/build.js` để xuất thêm `@match http://localhost:3000/*` khi test cục bộ mà vẫn giữ bản phát hành tiêu chuẩn tuân thủ Hiến pháp (`https://sunflower-land.com/*`).

## Technical Context

**Language/Version**: JavaScript (ES2022) — Browser Userscript (Tampermonkey / Greasemonkey) + Node.js CommonJS (`.cjs`) unit tests

**Primary Dependencies**: Zero runtime npm dependencies; bundler nội bộ `scripts/build.js` ghép 27 module `src/` theo thứ tự `MANIFEST` cố định; test runner `node:test` tích hợp sẵn trong Node.js.

**Storage**: `localStorage` (`sfl-auto-farmer-settings-v1`, `sfl-auto-farmer-panel-position`, `sfl-auto-farmer-running`) và `sessionStorage` (`sfl-auto-farmer-error-refresh-history`) — giữ nguyên 100% khóa lưu trữ và tương thích ngược `parseSettingsBackup`.

**Testing**: `node scripts/build.js --verify` (chạy `node --check sunflower_land_auto_farmer.js` + toàn bộ 33 file `tests/*.test.cjs`, hiện 284 unit tests).

**Target Platform**: Trình duyệt chạy `https://sunflower-land.com/*` (bản tiêu chuẩn) và tùy chọn thêm `http://localhost:3000/*` qua `node scripts/build.js --dev`.

**Project Type**: Single-file browser userscript đóng gói từ kiến trúc mô-đun `src/`.

**Performance Goals**: Toàn bộ hàm thuần mới (`hasBuiltCollectible`, `hasActiveBlockingTask`, `agingSaltCost`) chạy `O(n)` với `n < 25`, `< 1ms/tick`, không phát sinh quét DOM/Fiber bổ sung; Direct Dispatch cho `Aging Rack` / `Spice Rack` loại bỏ hoàn toàn độ trễ mở/đóng hộp thoại.

**Constraints**:
- Tuyệt đối không chỉnh sửa `src/captcha/solver.js` hay bất kỳ hành vi CAPTCHA nào.
- Tuyệt đối không thêm module trò chơi mới ngoài phạm vi spec.
- Bảo toàn tuyệt đối thứ tự `MANIFEST` và toàn bộ ranh giới slice của `tests/*.test.cjs` (chi tiết tại [contracts/stabilize-existing-features.md](contracts/stabilize-existing-features.md)).
- Toàn bộ văn bản UI/log dùng tiếng Việt có dấu; tên vật phẩm, công trình, kỹ năng, sự kiện game giữ nguyên tiếng Anh gốc.

**Scale/Scope**: Chỉnh sửa có mục tiêu trên 12 file nguồn trong `src/`, 1 script build (`scripts/build.js`), và cập nhật/bổ sung unit test hồi quy trong 10 file `tests/*.test.cjs`.

## Constitution Check

*GATE: Checked pre-design (Phase 0) and re-checked post-design (Phase 1).*

| Nguyên tắc | Pre-Design | Post-Design | Ghi chú tuân thủ |
|---|---|---|---|
| **I. Mục tiêu & Kiến trúc phát hành** | PASS | PASS | Chỉ sửa trong `src/` và `scripts/build.js` (không sửa tay `sunflower_land_auto_farmer.js`), không đổi `MANIFEST`, build chuẩn chỉ match `https://sunflower-land.com/*` (`localhost:3000` tách qua cờ `--dev`), kiểm chứng bằng `node scripts/build.js --verify`. |
| **II. Giao diện Shadow DOM & Preset nhanh** | PASS | PASS | Không thêm control dư thừa; sửa đồng bộ `saveSettings()` cho `gift-target-farm` và đèn báo tab `syncPanelTabDots()` mà không phá vỡ Shadow DOM hay sao lưu JSON. |
| **III. Tương tác Game & Chuẩn hóa Task** | PASS | PASS | `hasBuiltCollectible` đọc trực tiếp từ snapshot `gameService`; `Aging Rack` / `Spice Rack` ưu tiên direct dispatch (đã xác minh payload upstream) có xác nhận thay đổi state, timeout 15s, `taskGuardCaptcha` và DOM fallback. |
| **IV. Chống Phát Hiện & Bảo Vệ Phiên** | PASS | PASS | Không đụng CAPTCHA; `hasActiveBlockingTask()` chặn reload cắt ngang; `try/catch` + `saltDeferUntil` ngăn vòng lặp dispatch lỗi. |
| **V. Quản lý State, Lưu trữ & Hiệu năng** | PASS | PASS | Giữ nguyên 100% storage keys & `parseSettingsBackup`; tôn trọng `RUN_STATE_KEY`; dọn sạch `tick._errCount`, `giftClaimFailCount` trong `stop()` và `rewardBoxSkippedIds` trong `pruneExpiredMaps`. |
| **VI. Tiêu chuẩn Kiểm thử & Bàn giao Code** | PASS | PASS | Mọi hằng số & payload sự kiện đều xác minh trực tiếp từ `sunflower-land/sunflower-land` `main` (zero `UNVERIFIED`); bổ sung đầy đủ unit test hồi quy thuần Node. |

## Project Structure

### Documentation (this feature)

```text
specs/010-stabilize-existing-features/
├── spec.md                                     # Đặc tả chức năng (/speckit-specify)
├── checklists/
│   └── requirements.md                         # Checklist chất lượng đặc tả (16/16 PASS)
├── plan.md                                     # File này (/speckit-plan)
├── research.md                                 # 9 quyết định kỹ thuật & đối chiếu upstream
├── data-model.md                               # Thực thể, quy tắc validate & bảng 38 cá Aging
├── contracts/
│   └── stabilize-existing-features.md          # Hợp đồng hàm, payload XState, CLI --dev & slice matrix
├── quickstart.md                               # Hướng dẫn build & kiểm chứng end-to-end
└── tasks.md                                    # Sinh ở bước tiếp theo (/speckit-tasks)
```

### Source Code (repository root)

```text
scripts/
└── build.js                            # Thêm cờ CLI --dev chèn @match http://localhost:3000/* vào output

src/
├── core/
│   ├── state.js                        # seasonalCropSeeds(season, game) hỗ trợ hạt sự kiện có trong kho
│   ├── game-bridge.js                  # CROP_GROW_SECONDS (+Saltwort, Crystal Leaf), hasBuiltCollectible()
│   ├── runtime.js                      # hasActiveBlockingTask(), checkAutoReload(), stop() reset counters
│   └── loop.js                         # Đọc RUN_STATE_KEY, mở rộng #start, prune rewardBoxSkippedIds
├── ui/
│   └── panel-controls.js               # saveSettings() nhánh gift-target-farm, syncPanelTabDots() (social + settings)
└── modules/
    ├── power-skills.js                 # Sửa 3 DOM ID trong tickPower, dùng hasBuiltCollectible ở treeRecoveryFullSeconds & Salt Surge
    ├── salt-and-compost.js             # hasBuiltCollectible (Ascended Idol), AGING_FISH_BASE_XP + agingSaltCost, Direct Dispatch Aging/Spice Rack
    ├── tools-and-seeds.js              # SEED_BUY_RULES (+Saltwort/Crystal Leaf Seed), hasBuiltCollectible (minToolRequired, seedBuyPrice)
    ├── social-and-giant-fruit.js       # hasBuiltCollectible cho Big Orange / Big Apple / Big Banana
    ├── pets.js                         # Guard enabled.pet & pet-wake đầu tickPetWake()
    ├── delivery.js                     # DELIVERY_BETTY_SELL_PRICES (+Crystal Leaf: 50)
    ├── scan.js                         # Thống nhất hasBuilt cục bộ với hasBuiltCollectible
    └── hen-house.js                    # Thống nhất henHasCollectible với hasBuiltCollectible

tests/
├── power-skills.test.cjs               # Cập nhật "salt-nodes" -> "auto-salt-node"; thêm test Barnyard Rouse & Petal Blessed
├── boost-windows.test.cjs              # Test hasBuiltCollectible (home/interior, readyAt, used) & Saltwort/Crystal Leaf 12h/24h
├── seed-buy-queue.test.cjs             # Cập nhật test v1.5.8: canBuySeed=false cho hạt retired, seasonalCropSeeds hiện khi có trong kho
├── salt-aging.test.cjs                 # Cập nhật Tuna Ager-2 Salt=36, thêm test Surfer Hair & Direct Dispatch + error defer
├── salt-work.test.cjs                  # Test Direct Dispatch agingRack/spiceRack + trừ quota + giữ DOM fallback
├── ui-settings.test.cjs                # Test gift-target-farm xóa trắng, syncPanelTabDots, stop() reset, RUN_STATE_KEY, #start, checkAutoReload
├── tool-buy.test.cjs                   # Test Foreman Beaver đặt trong home/interior & bỏ qua readyAt > now / used
├── pet-house.test.cjs                  # Test tickPetWake tắt khi enabled.pet=false hoặc pet-wake=false
├── social.test.cjs                     # Test Giant Fruit dùng hasBuiltCollectible (bỏ qua readyAt > now / used)
└── delivery.test.cjs                   # Test DELIVERY_BETTY_SELL_PRICES["Crystal Leaf"] === 50
```

**Structure Decision**: Giữ nguyên kiến trúc 27 module trong `src/` và `MANIFEST` cố định của `scripts/build.js`, không tạo thêm file nguồn mới, chỉ cập nhật có mục tiêu trên các module hiện có và bổ sung cờ `--dev` vào `scripts/build.js`.

## Complexity Tracking

Không có vi phạm Hiến pháp nào cần giải trình.
