# Implementation Plan: 015-love-island-combo-buttons

**Target Version**: `1.5.63`  
**Modules Affected**: `src/modules/love-island.js`, `tests/love-island.test.cjs`, `src/meta.js`, `src/ui/panel-markup.js`, `sunflower_land_auto_farmer.js`

## Constitution Check (`.specify/memory/constitution.md` v1.0.0)

1. **I. Mục tiêu & Kiến trúc phát hành** — **PASS**: Chỉ sửa trong `src/` và `tests/`, build & verify qua `node scripts/build.js --version 1.5.63 --verify`, giữ nguyên thứ tự `MANIFEST` và mốc slice test.
2. **II. Giao diện Shadow DOM & Preset nhanh** — **PASS**: Không làm biến dạng UI, không đổi control/setting.
3. **III. Tương tác Game & Chuẩn hóa Task** — **PASS**: Đọc trực tiếp từ `LoveIslandScene` / `mmoServer.state.loveButtons`, không phá vỡ vòng đời `loveIslandTask`, giữ `releaseLoveIslandKeys()` sạch sẽ.
4. **IV. Anti-Ban & Session Guard** — **PASS**: Giữ nguyên nhịp đập `300ms`, hysteresis tránh chạy giật cục giữa 19–20/25.
5. **V. Quản lý State, Lưu trữ & Hiệu năng** — **PASS**: Không thêm storage key, tái sử dụng `loveIslandTask` hiện có, dọn cờ `opportunisticButtons` khi đổi phòng/về farm.
6. **VI. Tiêu chuẩn Kiểm thử & Bàn giao** — **PASS**: Bổ sung đầy đủ unit test cho đứng kép Love Boulder, nhảy tranh thủ 20/25 + hysteresis 17/25, bảo vệ cửa sổ `broken`/`caught` và đổi phòng đông `>= 15` người.
