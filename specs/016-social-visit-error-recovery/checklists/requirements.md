# Specification Quality Checklist: 016-social-visit-error-recovery

- [x] Xác minh trực tiếp từ log thực tế (`api.sunflower-land.com/visit/6197905977381646 -> 500`) và `gameMachine.ts`.
- [x] Bao phủ đủ 3 quyết định đã chốt qua `/grill-me`.
- [x] Dùng đúng event XState `END_VISIT` để thoát `landToVisitNotFound` về `playing`.
- [x] Dùng đúng event XState `CONTINUE` → `visiting` → `END_VISIT` để thoát `helpingFarmFailed` / `cheeringFarmVisitingFailed`.
- [x] Không tăng kép `task.index` (để duy nhất nhánh `stage === "home"` tăng `task.index++`).
- [x] Không ghi `rememberSocialDone` cho farm lỗi 500 để lần chạy lại vẫn thử lại được.
- [x] Dọn `localStorage.removeItem(task.key)` và `socialLastKey = ""` khi dừng giữa chừng.
- [x] Vẫn dừng an toàn khi mất mạng, có CAPTCHA hoặc người dùng tự chuyển sang trang khác.
- [x] Guard `if (typeof log === "function") log(...)` an toàn trong môi trường test tối giản.
- [x] Bảo toàn mốc slice `  let socialTask =` của `tests/social.test.cjs`.
- [x] Không thay đổi cấu trúc lưu trữ `localStorage` / backup JSON.
- [x] Không sửa đổi CAPTCHA solver.
- [x] Log và tài liệu dùng tiếng Việt có dấu; tên event XState giữ nguyên tiếng Anh.
- [x] Kiểm chứng đầy đủ qua `node scripts/build.js --version 1.5.64 --verify`.
- [x] Commit bằng tiếng Việt và push lên `origin main`.
- [x] Trạng thái sau phát hành ghi rõ `Not verified in-game`.
