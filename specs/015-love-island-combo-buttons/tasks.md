# Tasks: 015-love-island-combo-buttons

- [X] T001 Cập nhật `.specify/feature.json` và tạo bộ tài liệu Spec-Kit trong `specs/015-love-island-combo-buttons/`
- [X] T002 [US1] [US3] [US4] Bổ sung hằng số đứng kép, `countLoveButtonsPressed`, `pickLoveBoulderButtonTarget`, mở rộng `shouldSwitchLoveIslandServer` và sửa fallback `remoteButtons` trong `src/modules/love-island.js`
- [X] T003 [US1] [US2] Tích hợp đứng kép Love Boulder + nhảy tranh thủ Love Buttons (`20/25` vào, `17/25` thoát, bảo vệ cửa sổ `broken`/`caught`) vào `tickLoveIsland` trong `src/modules/love-island.js`
- [X] T004 [US4] Bổ sung unit test cho đứng kép Love Boulder, nhảy tranh thủ 20/25 + hysteresis 17/25 và đổi phòng đông `>= 15` người trong `tests/love-island.test.cjs`
- [X] T005 Chạy `node scripts/build.js --version 1.5.63 --verify`, đánh dấu hoàn thành `tasks.md`, commit bằng tiếng Việt và push lên `origin main`
