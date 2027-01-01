# Implementation Plan: 016-social-visit-error-recovery

**Target Version**: `1.5.64`  
**Modules Affected**: `src/modules/social-and-giant-fruit.js`, `tests/social.test.cjs`, `src/meta.js`, `src/ui/panel-markup.js`, `sunflower_land_auto_farmer.js`

## Constitution Check (`.specify/memory/constitution.md` v1.0.0)

1. **I. Mục tiêu & Kiến trúc phát hành** — **PASS**: Chỉ sửa trong `src/` và `tests/`, build & verify qua `node scripts/build.js --version 1.5.64 --verify`, giữ nguyên thứ tự `MANIFEST` và mốc slice test.
2. **II. Giao diện Shadow DOM & Preset nhanh** — **PASS**: Không thay đổi layout hay control UI.
3. **III. Tương tác Game & Chuẩn hóa Task** — **PASS**: Sử dụng đúng event XState đã xác minh (`END_VISIT`, `CONTINUE`), chờ xác nhận về đúng farm nhà (`playing`) ở `stage === "home"` trước khi sang farm tiếp theo.
4. **IV. Anti-Ban & Session Guard** — **PASS**: Vẫn dừng an toàn khi mất mạng, gặp CAPTCHA hoặc người dùng chuyển trang thủ công.
5. **V. Quản lý State, Lưu trữ & Hiệu năng** — **PASS**: Dọn khóa `task.key` khi dừng giữa chừng, giữ nguyên định dạng lưu trữ.
6. **VI. Tiêu chuẩn Kiểm thử & Bàn giao** — **PASS**: Bổ sung unit test hồi quy đầy đủ trong `tests/social.test.cjs`.
