# Data Model: 016-social-visit-error-recovery

- **`socialTask.stage`**:
  - `save -> saved -> next -> loaded -> help -> helpAction -> helpConfirm -> cheer -> cheerConfirm -> return -> home -> next`.
  - Nhánh lỗi tải (`landToVisitNotFound` / `visitingFailed` / timeout `25s`): gửi `END_VISIT` + `#/` → chuyển thẳng sang `home` (tăng `task.index++` khi về tới `playing` ở farm nhà).
  - Nhánh lỗi effect (`helpingFarmFailed` / `cheeringFarmVisitingFailed`): gửi `CONTINUE` → chuyển sang `return` (gửi `END_VISIT` khi về `visiting`) → `home` → `task.index++`.
- **Khóa phiên `localStorage`**:
  - `task.key` được ghi `"started"` khi khởi tạo batch, `"done"` khi chạy xong toàn bộ batch, và bị xóa (`removeItem`) + `socialLastKey = ""` nếu bị dừng giữa chừng.
