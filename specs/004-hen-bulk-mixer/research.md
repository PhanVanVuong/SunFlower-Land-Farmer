# Research: Trộn Thức Ăn Gà Nhanh Bằng Bulk Mixer

**Feature**: `004-hen-bulk-mixer`
**Date**: 2026-12-26

## 1. Cấu trúc DOM & Logic của Bulk Mixer trong Sunflower Land

- **Decision**: Dựa trên mã nguồn thực tế nhánh `main` của `sunflower-land/sunflower-land` (`src/features/feederMachine/FeederMachineModal.tsx`, `src/components/ui/Checkbox.tsx`, `src/components/ui/Tab.tsx`, `src/lib/i18n/dictionaries/en.json`), tương tác hoàn toàn qua DOM trên thẻ `Bulk Mixer` và giữ sẵn nhánh fallback về thẻ `Food` (`Mix 1` / `Mix 10`).
- **Rationale**:
  - `FeederMachineModal.tsx` dùng `CloseButtonPanel` với 3 thẻ (`Food`, `Care`, `Bulk Mixer`). Component `Tab.tsx` render `<div class="flex items-center cursor-pointer ...">` chứa tên thẻ; helper `powerButton(dialog, "Bulk Mixer")` và `powerButton(dialog, "Food")` hiện có trong repo đã hỗ trợ tìm cả `<button>` lẫn clickable `<div>` chứa đúng nhãn văn bản.
  - Thẻ `Bulk Mixer` (`tab === "automaticMixer"`) tự động tính tổng khẩu phần thiếu cho toàn bộ động vật đang chờ trong công trình (`getBulkMixRequirements`) và hiển thị từng dòng `mixableFeeds` kèm `<Checkbox>` (`<div role="checkbox" aria-checked="true|false" aria-disabled="true" aria-label="<Tên món>">`).
  - Mọi món đủ nguyên liệu riêng lẻ đều được tick sẵn (`aria-checked="true"`). Món thiếu nguyên liệu cho trọn cả nhóm bị vô hiệu hóa (`aria-disabled="true"`, `aria-checked="false"`).
  - Nút hành động chính là `<Button disabled={blocked}>Bulk Mix</Button>`, khi bấm sẽ gửi sự kiện `{ type: "feeds.bulkMixed", feeds: entries }` để trộn toàn bộ các món đang chọn trong một lần bấm.
  - Nếu tổng số lượng của một món vượt `MAX_BULK_MIX_AMOUNT`, game giới hạn số lượng mỗi lần bấm và giữ phần thiếu còn lại trong danh sách sau khi trộn xong để người chơi bấm `Bulk Mix` tiếp.
- **Alternatives considered**:
  - *Gửi thẳng `bridge.dispatch({ type: "feeds.bulkMixed", feeds })`*: Nhanh hơn nhưng bỏ qua giao diện DOM; người dùng đã chọn phương án DOM-first để mô phỏng thao tác thật và tương thích đồng bộ với logic tính khẩu phần (kể cả boost Fat Chicken / Medic Apron / Bantam Shrine) của game.
  - *Giữ nguyên `Mix 1`/`Mix 10` và chỉ tăng số lượng*: Vẫn phải mở/đóng máy nhiều lần khi chuồng có nhiều loại thức ăn khác nhau (vd: gà lv thấp ăn `Kernel Blend`, gà lv cao ăn `Hay`/`NutriBarley`/`Mixed Grain`), không giải quyết triệt để tốc độ như `Bulk Mixer`.

## 2. Xử lý bộ lọc món & xung đột nguyên liệu dùng chung

- **Decision**: Thêm hàm thuần `henBulkItemAllowed(item)` ánh xạ 4 món thức ăn gà qua `henFoodControls` (`#hen-food-kernel`, `#hen-food-hay`, `#hen-food-barley`, `#hen-food-mixed`) và `Barn Delight` qua `#hen-cure`; mọi món lạ khác mặc định `false` (bỏ chọn). Khi nút `Bulk Mix` bị vô hiệu hóa dù vẫn còn từ 2 món hợp lệ đang được tick (do dùng chung nguyên liệu gây `hasShortfall`), ưu tiên giữ món `mix.item` (món gà kích hoạt đang cần) và lần lượt bỏ tick các món còn lại từ cuối danh sách cho đến khi nút `Bulk Mix` bật lên.
- **Rationale**:
  - `FeederMachineModal.tsx` kiểm tra affordability từng dòng riêng lẻ (`canMixFeed`), nên hai món dùng chung Corn/Wheat có thể đều được tick sẵn nhưng tổng cộng lại thiếu (`hasShortfall === true`), làm nút `Bulk Mix` bị `disabled`.
  - Bỏ chọn từng món không phải `mix.item` giúp giải phóng nguyên liệu cho món ưu tiên mà vẫn tận dụng được `Bulk Mix` thay vì phải bỏ cuộc ngay.
  - Nếu ngay cả khi chỉ giữ mỗi `mix.item` mà món đó vẫn bị `aria-disabled="true"` (thiếu nguyên liệu cho trọn nhóm gà cần món đó, vd cần 4 nhưng kho chỉ đủ làm 2), chuyển về thẻ `Food` (`stage = "food-tab"`) để fallback trộn lẻ (`Mix 1`/`Mix 10`) giúp nuôi được các con gà đủ nguyên liệu.
- **Alternatives considered**:
  - *Bỏ qua lượt trộn khi `Bulk Mix` bị disable*: Sẽ bỏ đói cả đàn trong trường hợp kho chỉ đủ nguyên liệu cho một phần đàn gà.
  - *Tự tính toán lại bảng công thức dùng chung ở client*: Phức tạp và dễ lệch với các boost giảm nguyên liệu của game; tận dụng chính trạng thái `disabled` của nút `Bulk Mix` trên DOM vừa đơn giản vừa chính xác 100%.

## 3. Chiến lược xác nhận kho & chia đợt (Multi-batch Bulk Mix)

- **Decision**: Trước khi bấm `Bulk Mix`, chụp snapshot số lượng kho của toàn bộ các món đang được tick (`mix.bulkBefore = { [item]: owned }`) và chuyển sang `stage = "bulk-verify"`. Khi ít nhất một món trong `mix.bulkBefore` có `Number(game.inventory[item] || 0) > before`, xác nhận thành công, ghi log tiếng Việt (liệt kê các món và số lượng vừa tăng), reset `mix.bulkBefore`, rồi quay lại `stage = "bulk-prepare"` để kiểm tra xem còn món hợp lệ nào cần bấm `Bulk Mix` tiếp (do capped hoặc nhiều đợt) hay đã đủ (`All requests covered` / không còn món hợp lệ) để đóng modal.
- **Rationale**:
  - Một lần bấm `Bulk Mix` có thể tạo cùng lúc nhiều loại thức ăn (vd `Kernel Blend +4`, `Hay +3`), nên theo dõi map `bulkBefore` chính xác hơn chỉ theo dõi một `mix.item` duy nhất.
  - Quay lại `bulk-prepare` sau mỗi lần `bulk-verify` tự nhiên hỗ trợ trường hợp vượt `MAX_BULK_MIX_AMOUNT` mà không cần trạng thái thừa, đồng thời giới hạn số lần bấm tối đa mỗi phiên mở máy (`mix.bulkBatches <= 10`) để chống lặp vô hạn nếu state game bất thường.
- **Alternatives considered**:
  - *Đóng modal ngay sau 1 lần bấm `Bulk Mix`*: Nếu số lượng vượt trần 1 lần bấm sẽ phải mở lại modal thêm lượt nữa; người dùng đã chọn bấm tiếp ngay trong cùng modal.

## 4. Tương thích ngược với cấu trúc build & bộ test hiện có

- **Decision**: Giữ nguyên toàn bộ thay đổi trong `src/modules/hen-house.js` (không thêm file mới vào `MANIFEST`, không thêm control UI mới) và giữ nguyên các stage cũ (`select`, `mix`, `verify`, `close`) của `tickHenMix` để nhánh fallback và toàn bộ 7 unit test hiện có trong `tests/hen-feed-mix.test.cjs` tiếp tục chạy PASS nguyên vẹn.
- **Rationale**:
  - `tests/hen-feed-mix.test.cjs` slice mã nguồn từ `  function henFeedShortfall(` đến `  function tickHen(startGame`, đồng thời gọi trực tiếp `tickHenMix` với `stage: 'select'` và `stage: 'mix'`.
  - Cho `stage: "open"` chuyển sang `stage: "bulk-tab"` (thay vì `"select"`) giữ nguyên hoàn toàn chữ ký và hành vi của `"select"` / `"mix"` / `"verify"` / `"close"`.
- **Alternatives considered**:
  - *Tách file mới `src/modules/hen-bulk-mixer.js`*: Không cần thiết vì logic thuộc trực tiếp máy trạng thái `tickHenMix` trong `hen-house.js`, tách file sẽ làm phức tạp ranh giới slice test và `MANIFEST`.
