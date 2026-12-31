# Specification Quality Checklist: 015-love-island-combo-buttons

- [x] Xác minh trực tiếp từ `LoveIslandScene.ts`, `loveIsland.ts`, `loveKraken.ts` trước khi thiết kế.
- [x] Bao phủ đủ 4 quyết định đã chốt qua `/grill-me`.
- [x] Giữ nguyên khoảng đập Love Boulder `1 hit / 300ms` và ưu tiên cửa sổ nhận thưởng `round.broken` / `round.caught`.
- [x] Không đứng ra ngoài ô đi được (`isLoveIslandTileWalkable`) khi kẹp điểm đứng trên nút.
- [x] Có hysteresis `>= 20/25` vào và `< 17/25` thoát khi nhảy tranh thủ Love Buttons.
- [x] Tự đứng yên đập tiếp Love Boulder sau khi Love Buttons đã nhận thưởng xong.
- [x] Ưu tiên phòng đông `>= 15` người khi ngày hôm đó có Love Buttons chưa nhận và `buttonsRound` đang hoạt động.
- [x] Giữ tương thích ngược cho `shouldSwitchLoveIslandServer` khi gọi 3 tham số.
- [x] Sửa fallback `mmoServer.state.loveButtons` cho tile index phẳng và `MapSchema`.
- [x] Bảo toàn toàn bộ mốc slice của `tests/love-island.test.cjs`.
- [x] Reset `opportunisticButtons` khi đổi phòng hoặc quay về nông trại.
- [x] Không thay đổi cấu trúc lưu trữ `localStorage` / backup JSON.
- [x] Không sửa đổi CAPTCHA solver.
- [x] Log và tài liệu dùng tiếng Việt có dấu; tên game/event giữ nguyên tiếng Anh.
- [x] Kiểm chứng đầy đủ qua `node scripts/build.js --version 1.5.63 --verify`.
- [x] Trạng thái sau phát hành ghi rõ `Not verified in-game`.
