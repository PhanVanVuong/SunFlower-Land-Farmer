# Recovery Contract: 016-social-visit-error-recovery

| Tình huống lỗi | Event XState gửi ra | Chuyển `socialTask.stage` | Gọi `stop()`? | Đánh dấu `socialDoneToday`? |
| --- | --- | --- | --- | --- |
| `landToVisitNotFound` (HTTP 500 / không tồn tại) | `END_VISIT` + `location.hash = "#/"` | `home` → (`task.index++`) → `next` | Không | Không |
| `visitingFailed` / timeout tải `25s` ở `loaded` | `END_VISIT` + `location.hash = "#/"` | `home` → (`task.index++`) → `next` | Không | Không |
| `helpingFarmFailed` / `cheeringFarmVisitingFailed` | `CONTINUE` → (về `visiting`) → `END_VISIT` | `return` → `home` → `next` | Không | Không |
| Mất mạng / CAPTCHA / tự chuyển trang / timeout `120s` | Không gửi thêm | Giữ nguyên, xóa `task.key` & `socialLastKey` | Có | Không |
