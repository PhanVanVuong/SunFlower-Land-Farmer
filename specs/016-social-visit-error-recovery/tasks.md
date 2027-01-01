# Tasks: 016-social-visit-error-recovery

- [X] T001 Cập nhật `.specify/feature.json` và tạo bộ tài liệu Spec-Kit trong `specs/016-social-visit-error-recovery/`
- [X] T002 [US1] [US2] [US3] Sửa `tickSocial` trong `src/modules/social-and-giant-fruit.js` để tự thoát `END_VISIT` / `CONTINUE -> END_VISIT`, bỏ qua farm lỗi, dọn `task.key` khi abort và chuẩn hóa kiểm tra URL
- [X] T003 [US4] Bổ sung unit test hồi quy cho `landToVisitNotFound`, `helpingFarmFailed`, `cheeringFarmVisitingFailed` và dọn `task.key` trong `tests/social.test.cjs`
- [X] T004 Chạy `node scripts/build.js --version 1.5.64 --verify`, đánh dấu hoàn thành `tasks.md`, commit bằng tiếng Việt và push lên `origin main`
