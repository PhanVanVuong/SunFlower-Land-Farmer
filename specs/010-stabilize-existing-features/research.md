# Research & Design Decisions: Sửa lỗi & Ổn định chức năng hiện có (`010-stabilize-existing-features`)

**Created**: 2026-12-27 | **Baseline**: `v1.5.54` (`sunflower-land/sunflower-land` `main` up to `v3.2.2`)

---

## R1 — Power Skills DOM IDs & Anti-Waste Guards (`FR-001`..`FR-003`)

- **Decision**:
  - `Salt Surge` trong `src/modules/power-skills.js`: đổi `uiEl("salt-nodes")?.checked` sang `Boolean((typeof enabled !== "undefined" && enabled.saltNode) || uiEl("auto-salt-node")?.checked)`, đồng thời kiểm tra `(hasBuilt("Ascended Idol") || Number(game.inventory?.["Salt Rake"] || 0) >= 1)` để đồng bộ với `tickSaltNode`.
  - `Barnyard Rouse`: đổi `uiEl("hen-house")?.checked` sang `Boolean((typeof enabled !== "undefined" && enabled.hen) || uiEl("auto-hen")?.checked)`, và giới hạn kiểm tra thú đang thức cho điều kiện chờ theo `Object.values(game.henHouse?.animals || {})` (không chặn theo `game.barn?.animals` vì bot chỉ tự chăm sóc `Hen House`).
  - `Petal Blessed`: đổi `uiEl("flower-plant")?.checked` sang `Boolean(((typeof enabled !== "undefined" && enabled.flower) || uiEl("auto-flower")?.checked) && (uiEl("auto-plant-flower")?.checked || uiEl("auto-harvest-flower")?.checked))`.
  - Cập nhật unit test cũ trong `tests/power-skills.test.cjs` đang truyền toggle lỗi `"salt-nodes": true` sang `"auto-salt-node": true`, đồng thời bổ sung test cho `Barnyard Rouse` (kể cả kịch bản có thú thức ở `Barn`) và `Petal Blessed`.
- **Rationale**: Xác nhận trực tiếp trong `src/ui/panel-markup.js` và `src/modules/power-skills.js` rằng 3 ID cũ (`salt-nodes`, `hen-house`, `flower-plant`) không tồn tại nên luôn trả `null`, làm mất tác dụng chống lãng phí hồi chiêu.
- **Alternatives considered**: Giữ check `animals` gộp cả `Barn` cho `Barnyard Rouse` — bị loại vì người chơi có bò/cừu đang thức ở `Barn` và bật `auto-hen` sẽ bị treo chờ vô hạn không bao giờ bắn kỹ năng.

---

## R2 — Tôn trọng `RUN_STATE_KEY` khi tải trang (`FR-004`)

- **Decision**:
  - Trong khối auto-start cuối `src/core/loop.js`, đọc `let savedRunState = null; try { savedRunState = localStorage.getItem(RUN_STATE_KEY); } catch {}`.
  - Nếu `savedRunState === "0"`: không gán `autoStartPending = true`, không gọi `startWhenReady()`, và gọi `log("Đang tắt.");` để đồng bộ badge `#run-state` và nút mini-toggle.
  - Giữ nguyên `preserveResume = true` trong `checkAutoReload()` (`src/core/runtime.js`), `stopForUnload()` (`src/core/loop.js`) và `rememberRunning(true)` trong Watchdog để làm mới 07:00 (UTC+7) hoặc tự phục hồi treo vẫn tự chạy lại.
- **Rationale**: `rememberRunning(false)` đã được gọi đầy đủ trong `stop()` và nút Reset cấu hình nhưng chưa bao giờ được đọc lại lúc khởi tạo, gây bất tiện khi người dùng đã chủ động tắt bot.
- **Alternatives considered**: Đọc `RUN_STATE_KEY` nhưng không gọi `log("Đang tắt.")` — bị loại vì trạng thái chữ ban đầu đang là `"Sẵn sàng..."` thay vì `"Đang tắt."` đúng theo spec.

---

## R3 — Cho phép xóa trắng `gift-target-farm` trong `saveSettings()` (`FR-005`)

- **Decision**:
  - Trong `saveSettings()` của `src/ui/panel-controls.js`, thêm nhánh xử lý riêng cho `input.id === "gift-target-farm"` đặt **trước** nhánh fallback số chung:
    - `const raw = input.value.trim();`
    - Nếu `raw === ""` → `controls[input.id] = "";`
    - Nếu `/^\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw))` → `controls[input.id] = raw;`
    - Ngược lại → `controls[input.id] = savedSettings.controls?.[input.id] ?? "";`
  - Trên listener `change` của `#gift-target-farm`, đồng bộ lại `input.value` về giá trị hợp lệ đã lưu nếu người dùng nhập chuỗi sai định dạng để UI không lệch khỏi `localStorage`.
- **Rationale**: Nhánh restore đã hỗ trợ `gift-target-farm` riêng, nhưng nhánh `saveSettings()` rơi vào điều kiện `!input.value.trim() || !Number.isFinite(Number(input.value))` nên ghi đè lại giá trị cũ mỗi lần người dùng xóa trắng.
- **Alternatives considered**: Cho phép lưu mọi chuỗi thô vào `gift-target-farm` — bị loại vì dễ lưu nhầm chữ cái hoặc số `0`/số âm.

---

## R4 — Điều kiện kích hoạt nút `#start` & đồng bộ `syncPanelTabDots()` (`FR-006`, `FR-007`)

- **Decision**:
  - Trong handler `#start` của `src/core/loop.js`, mở rộng điều kiện kiểm tra thêm 9 tùy chọn: `auto-buy-axe`, `auto-buy-pickaxe`, `auto-daily-shipment`, `auto-axe-restock`, `auto-daily-reward`, `auto-reward-box`, `auto-gift-claim`, `auto-gift-send`, `auto-giant-fruit` (dùng optional chaining `uiEl(...)?.checked`).
  - Trong `syncPanelTabDots()` của `src/ui/panel-controls.js`:
    - `activeTabs.social`: thêm `uiEl("auto-gift-claim")?.checked`.
    - `activeTabs.settings`: thêm `uiEl("auto-daily-reward")?.checked || uiEl("auto-reward-box")?.checked || uiEl("auto-giant-fruit")?.checked`.
- **Rationale**: Các tính năng mới thêm từ `v1.5.44`–`v1.5.54` chưa được đăng ký trong check `#start` và đèn báo tab, khiến người dùng bật riêng chúng bị từ chối khởi động hoặc không thấy chấm xanh trên tab.
- **Alternatives considered**: Chỉ thêm 5 tính năng độc lập vào `#start` mà bỏ qua `auto-buy-axe`/`auto-buy-pickaxe`/`auto-daily-shipment`/`auto-axe-restock` — bị loại để tuân thủ đúng danh sách FR-4 và AC của người dùng, đồng thời giữ nguyên logic thực thi phụ thuộc nhóm tài nguyên trong `tickAxeRestock`.

---

## R5 — Bổ sung `Saltwort` & `Crystal Leaf` & Bảo vệ hạt sự kiện hết đợt (`FR-015`..`FR-017`)

- **Decision**:
  - Đối chiếu trực tiếp upstream `types/crops.ts`, `lib/constants.ts`, `types/chapterCropWeek.ts`:
    - `src/core/game-bridge.js` (`CROP_GROW_SECONDS`): thêm `Saltwort: 43200, "Crystal Leaf": 86400`.
    - `src/modules/delivery.js` (`DELIVERY_BETTY_SELL_PRICES`): thêm `"Crystal Leaf": 50` (`Saltwort: 50` đã có sẵn).
    - `src/modules/tools-and-seeds.js` (`SEED_BUY_RULES`): thêm `"Saltwort Seed": [0, 10.0, 0, "Crop Plot", 2.5]` và `"Crystal Leaf Seed": [0, 10.0, 0, "Crop Plot", 2.5]` (`baseStock = 0` giống `Celestine Seed` / `Lunara Seed` / `Duskberry Seed`, đảm bảo `seedBuyCapacity = 0` → `canBuySeed = false` nên không bao giờ mở Market mua lặp hạt sự kiện đã retired).
    - `src/core/state.js` (`seasonalCropSeeds(season, game)`): bổ sung trả thêm `["Saltwort Seed", "Crystal Leaf Seed"].filter(seed => Number(game?.inventory?.[seed] ?? 0) >= 1)` giống hệt mẫu `seasonalFruitSeeds(game)`.
  - Cập nhật test cũ `v1.5.8` trong `tests/seed-buy-queue.test.cjs` để kiểm chứng đồng thời cả 2 mặt: `canBuySeed` luôn `false` (chống mua lặp hạt retired), `seasonalCropSeeds` ẩn khi `inventory === 0` và hiện khi `inventory >= 1`.
- **Rationale**: Ngăn fallback 60 giây gây thu hoạch sớm lỗi khi plot thiếu `baseDurationMs`, đảm bảo người chơi còn hạt tồn kho vẫn chọn trồng được mà không phá bỏ lớp bảo vệ chống mua hạt đã hết đợt.
- **Alternatives considered**: Đặt `baseStock = 36` cho `Crystal Leaf Seed` — bị loại vì sự kiện Crystal Leaf (19–26/10/2026) đã kết thúc và đặt `baseStock > 0` sẽ làm `canBuySeed` trả `true` gây mở Market vô ích.

---

## R6 — Thống nhất `hasBuiltCollectible(game, name, now = Date.now())` (`FR-008`)

- **Decision**:
  - Đối chiếu trực tiếp `lib/collectibleBuilt.ts` của game: `isReady = (placed.readyAt ?? 0) <= now && !!placed.coordinates && !placed.used` trên 4 bề mặt `collectibleSurfaces(game)`.
  - Khai báo `function hasBuiltCollectible(game, name, now = Date.now())` trong `src/core/game-bridge.js` ngay sau `collectibleSurfaces(game)` (bắt buộc nằm **trước** `function phaserPlotWeatherLocked(` để bảo toàn slice của `boost-windows.test.cjs`, `crafting-box.test.cjs`, `cooking.test.cjs`).
  - Thay thế các đoạn check rời rạc bằng `hasBuiltCollectible` (kèm fallback inline qua `typeof hasBuiltCollectible === "function"` tại các module có test slice độc lập):
    - `src/modules/salt-and-compost.js` (`tickSaltNode` → `Ascended Idol`)
    - `src/modules/tools-and-seeds.js` (`minToolRequired` → `Foreman Beaver`, `seedBuyPrice` → `Kuebiko` / `Hungry Caterpillar`)
    - `src/modules/power-skills.js` (`treeRecoveryFullSeconds` → `Apprentice Beaver`, `Foreman Beaver`; `tickPower` `Salt Surge` → `Ascended Idol`)
    - `src/modules/social-and-giant-fruit.js` (`tickGiantFruit` → `Big Orange`, `Big Apple`, `Big Banana`)
    - `src/modules/scan.js` (`hasBuilt` cục bộ) và `src/modules/hen-house.js` (`henHasCollectible`) để thống nhất toàn bộ codebase.
- **Rationale**: Khớp 100% logic game thực tế, loại bỏ tình trạng bỏ sót vật phẩm đặt trong nhà/nội thất hoặc tính nhầm vật phẩm đang xây (`readyAt > now`) / đã tiêu hao (`used: true`).
- **Alternatives considered**: Chỉ sửa 4 điểm nêu trong FR-6 mà để lại `scan.js` / `hen-house.js` / `seedBuyPrice` — bị loại vì dễ gây lệch kết quả giữa `scan()` và `minToolRequired()`.

---

## R7 — Chặn `checkAutoReload()`, khóa `tickPetWake` & dọn dẹp state (`FR-009`..`FR-012`)

- **Decision**:
  - Thêm `function hasActiveBlockingTask()` ngay trên `checkAutoReload()` trong `src/core/runtime.js`, kiểm tra toàn bộ 23 biến task/trạng thái đang hoạt động bằng guard `typeof ... !== "undefined"`: `socialTask`, `flowerPlantTask`, `cookingTask`, `henTask`, `petTask`, `saltTask`, `saltNodeTask`, `craftingTask`, `deliveryTask`, `axeRestockTask`, `seedBuyTask`, `giantFruitTask`, `dailyRewardTask`, `giftTask`, `rewardBoxTask`, `compostTask`, `honeyTask`, `power`, `saving`, `pending`, `woodRow`, `preparedTarget`, `itemSelection`.
  - Đầu `tickPetWake()` trong `src/modules/pets.js`: nếu `(typeof enabled !== "undefined" && !enabled.pet) || !uiEl("pet-wake")?.checked` thì `petWakePending = null; return false;`.
  - Trong `stop()` của `src/core/runtime.js`: reset `if (typeof tick === "function") tick._errCount = 0;` và `if (typeof giftClaimFailCount !== "undefined") giftClaimFailCount = 0;`.
  - Trong `tick()` của `src/core/loop.js`: bổ sung `typeof rewardBoxSkippedIds !== "undefined" ? rewardBoxSkippedIds : null` vào mảng `maps` của `pruneExpiredMaps`.
- **Rationale**: Khóa hoàn toàn nguy cơ reload lúc 07:00 cắt ngang tác vụ dở, chặn đánh thức pet ngoài ý muốn trên chế độ DOM cũ và ngăn rò rỉ/sót bộ đếm lỗi sau `stop()`.
- **Alternatives considered**: Không reset `petWakePending` khi tắt `pet-wake` — bị loại vì nếu user tắt đúng lúc đang chờ xác nhận thì lần bật lại có thể mang theo trạng thái cũ.

---

## R8 — Direct Dispatch cho `Aging Rack` & `Spice Rack` kèm công thức Salt chuẩn (`FR-013`, `FR-014`)

- **Decision**:
  - Đối chiếu trực tiếp upstream `startAging.ts`, `collectAgedFish.ts`, `startSpiceRack.ts`, `collectSpiceRack.ts`, `agingBase.ts`, `agingFormulas.ts`, `consumables.ts`:
    - Payload sự kiện xác minh 100%:
      - `{ type: "agingRack.started", fish, slotId }`
      - `{ type: "agingRack.collected" }` (thu toàn bộ khe chín)
      - `{ type: "spiceRack.started", recipe: task.recipe || "Refined Salt", jobId }`
      - `{ type: "spiceRack.collected" }` (thu toàn bộ job chín)
    - Khai báo `AGING_FISH_BASE_XP` (đủ 38 loài cá từ `consumables.ts`) và `agingSaltCost(fish, game)` ngay trước `saltCanStartJob` trong `src/modules/salt-and-compost.js` (nằm gọn trong cửa sổ slice `saltWork`..`tickSalt` để mọi unit test độc lập tự có sẵn mà không cần include `game-data.js`).
    - Cập nhật `saltCanStartJob` cho nhánh `aging` kiểm tra `Number(game.inventory?.Salt || 0) >= agingSaltCost(recipe, game)` (và cập nhật test cũ trong `tests/salt-aging.test.cjs` nơi trước đây giả định Tuna Ager-2 chỉ tốn 3 Salt thay vì 36 Salt, đồng thời thêm test `Surfer Hair` giảm 50%).
    - Trong `tickSalt`: khi có `dispatch` (`bridge?.dispatch` hoặc `service?.send`), chạy nhánh `stage: "direct"` với `try/catch` quanh `dispatch(evt)`:
      - Nếu `dispatch` ném lỗi: ghi `saltDeferUntil` ngay lập tức (kèm `deliveryCookBlocked` nếu có `deliveryItem`, cập nhật `agingRackCap = rackJobs.length` nếu lỗi khớp `/slot/i`), giải phóng `saltTask` và trả về `false` không chờ timeout.
      - Khi xác nhận state thay đổi: trừ hạn mức `salt-fish-amount-${rank}` hoặc `refined-salt-amount` (khi `!task.deliveryItem`) + gọi `saveSettings()`, nối tiếp ngay mẻ `saltWork(game)` kế tiếp nếu còn; xong hết mới kích `saving` và xóa `deliverySaltRequest`.
      - Khi không có `dispatch`: giữ nguyên luồng mở modal DOM (`stage: "open"`) để tương thích 100% các test DOM hiện có.
- **Rationale**: Khắc phục triệt để lỗi treo modal `Aging Rack` / `Spice Rack` đồng thời tránh lỗi XState `Insufficient Salt` khi dispatch trực tiếp.
- **Alternatives considered**: Bỏ qua tính `agingSaltCost` và chỉ dựa vào `try/catch` — bị loại vì nếu thiếu Salt bot vẫn bắn event lỗi vào `gameService` mỗi chu kỳ trước khi defer, không sạch bằng kiểm tra trước + `try/catch` bảo vệ kép.

---

## R9 — Cờ `--dev` tùy chọn trong `scripts/build.js` cho `http://localhost:3000/*` (`FR-018`)

- **Decision**:
  - Giữ `src/meta.js` chuẩn sản xuất chỉ có `// @match        https://sunflower-land.com/*` (tuân thủ nguyên tắc I của Hiến pháp).
  - Thêm cờ CLI `--dev` vào `scripts/build.js`: khi chạy `node scripts/build.js --dev` (hoặc kết hợp `--verify`), tự động chèn dòng `// @match        http://localhost:3000/*` ngay sau dòng `@match https://sunflower-land.com/*` trong file xuất `sunflower_land_auto_farmer.js`.
  - Bản build mặc định (`node scripts/build.js` / `node scripts/build.js --verify`) không chứa `localhost:3000`.
- **Rationale**: Đáp ứng nhu cầu test cục bộ nhanh bằng 1 lệnh mà không chèn nhầm panel vào các web app `localhost:3000` khác trên máy người dùng cuối và giữ 6/6 PASS Hiến pháp.
- **Alternatives considered**: Hardcode `http://localhost:3000/*` trực tiếp trong `src/meta.js` — bị loại vì ảnh hưởng người dùng cuối và trái với Hiến pháp Mục I.
