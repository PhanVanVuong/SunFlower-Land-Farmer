# Research: Sửa Lỗi Kẹt Trộn Thức Ăn Trong Hen House

**Feature**: `002-fix-hen-feed-mixer`  
**Date**: 2026-12-23  
**Evidence**: Console log (`sunflower-land.com-1797960189793.log`) + Screenshot thực tế khi kẹt ở Food Mixer (`Kernel Blend`, `0.52`, nút `Mix 1` / `Mix 10` / `Mix in Bulk`, status `"Hen House: đang chờ hộp thoại đóng; xử lý t..."`)

## 1. Nguyên nhân `tickHenMix` không tìm thấy `box` và `recipe` trên Phaser Portal

- **Decision**: Bổ sung helper `henDialogFibers(dialog, nodes)` thu thập React Fiber trực tiếp từ cây `dialog` (tìm key `__reactFiber$` trên `dialog` và con trực tiếp của nó, duyệt tối đa ~4000 node giống `findBodyFiber`) kết hợp với `nodes` truyền vào; đồng thời thêm fallback DOM ở bước `select`: nếu `dialog.textContent` đã chứa đúng tên `mix.item` và đã có nút `Mix 1` khả dụng (`powerButton(dialog, "Mix 1")`) thì gán `mix.dialog = dialog; mix.stage = "mix"` ngay mà không chờ bấm lại ô đã chọn sẵn.
- **Rationale**: Trên bản Phaser mới, `AnimalHouseModal` / HeadlessUI `<Modal>` được render qua `createPortal(..., document.body)` nằm ngoài `#root`. `fibers(reactRoot())` chỉ duyệt `#root`, nên cả `box` ở bước `select` lẫn `recipe` ở bước `mix` đều trả về `undefined`, khiến `tickHenMix` đứng chờ 20s rồi timeout.
- **Alternatives considered**: Chỉ tìm bằng DOM text mà bỏ qua fiber — loại bỏ vì `recipe` (`requirements.resources`, `requirements.coins`) vẫn đọc chính xác nhất từ fiber của `CraftingRequirements` trong `dialog` (tôn trọng Nguyên tắc III: đọc từ nguồn chuẩn của game, chỉ fallback khi cần).

## 2. Nguyên nhân deadlock khi `tickHenMix` timeout & lỗi ghi sai `henBlockedMeals`

- **Decision**:
  - Khi `Date.now() - mix.at > 20000` và `auto-recover` bật:
    1. Đánh dấu `task.skipped.add(mix.id)` (bỏ qua con gà bị lỗi trong lượt hiện tại).
    2. **KHÔNG** ghi `henBlockedMeals.set(mix.item, Date.now() + 60000)` (vì `henBlockedMeals` lưu object `{ item, needed, animal, resources, coins }` theo key `animalId`; ghi số theo `mix.item` vừa vô nghĩa vừa làm hỏng giả định cấu trúc).
    3. Chuyển `mix.stage = "close"`, reset `mix.at = Date.now()`, `mix.closeSent = false`, `mix.timedOut = true` (đóng sạch bằng `workbenchCloseButton(dialog) || powerCloseButton(dialog)` kết hợp `gameBridge(nodes)?.animalHouseModal?.set?.(null)`). Chỉ xóa `task.mix = null` khi `dialog` đã đóng thật sự (hoặc nếu quá thêm 5 giây ở bước đóng thì mới force-clear `task.mix = null` sau khi đã gọi `animalHouseModal?.set?.(null)`).
- **Rationale**: Trước đây khi timeout, code chỉ bấm `powerCloseButton(d)` (không khớp nút `X` của Food Mixer) rồi xóa ngay `task.mix = null` trong khi modal vẫn mở → ngay tick sau `tickHen` chặn ở `if (snapshot.dialogs.length && (!task.mix || snapshot.dialogs.length > 1))` mãi mãi.
- **Alternatives considered**: Xóa `henTask = null` ngay khi timeout — loại bỏ vì bot đang ở bên trong `/hen-house`, nếu bỏ `henTask` khi chưa đóng modal và chưa `Exit` thì không quay về đảo chính được.

## 3. Lớp bảo vệ chống deadlock trong `tickHen` khi tồn đọng hộp thoại

- **Decision**: Trong `tickHen` khi `snapshot.dialogs.length && (!task.mix || snapshot.dialogs.length > 1)` (và `!snapshot.blocked` — chắc chắn không phải CAPTCHA):
  - Ghi mốc `task.dialogStuckAt ??= now` (reset về `0` khi hết dialog).
  - Nếu `uiEl("auto-recover")?.checked` và `now - task.dialogStuckAt > 10000`: thử đóng hộp thoại tồn đọng bằng `workbenchCloseButton(d) || powerCloseButton(d)` kết hợp `gameBridge(nodes)?.animalHouseModal?.set?.(null)`, cập nhật `task.dialogStuckAt = now` và ghi log cảnh báo tiếng Việt.
- **Rationale**: Tạo lớp phòng thủ thứ hai (defense in depth) đảm bảo không bao giờ kẹt vô hạn ở `"Hen House: đang chờ hộp thoại đóng; xử lý thủ công nếu cần."` ngay cả khi có hộp thoại tồn đọng ngoài ý muốn, trong khi vẫn hoàn toàn không đụng tới CAPTCHA (`snapshot.blocked` được kiểm tra trước đó).
- **Alternatives considered**: Để `waitForDialog()` đóng — không chạy được vì `tickHen` nằm trước `waitForDialog()` trong `loop.js` và trả về `true` ngay khi còn `henTask`.
