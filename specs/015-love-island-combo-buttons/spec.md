# Feature Specification: Đứng kép Crowd Game + Love Buttons trên Love Island

**Feature Branch**: `015-love-island-combo-buttons`  
**Created**: 2026-12-31  
**Status**: Approved  
**Target Version**: `v1.5.63`

## User Scenarios & Testing

### User Story 1 — Đứng kép trên Love Button trong tầm đập Love Boulder (Priority: P1)
Khi đang chơi **Love Boulder** vào ngày có **Love Buttons** chưa nhận thưởng, nhân vật tự tìm nút Love Button nằm trong tầm đập đá (`<= 46px` quanh `(620, 362)`) để vừa nhấn nút vừa đập Love Boulder `1 hit / 300ms` cùng lúc.

**Acceptance Scenarios**:
1. Có nút trống nằm trong tầm đập (`<= 46px`): đi tới và đứng trên nút trống gần nhất, rồi đập Love Boulder liên tục.
2. Đang đứng chung nút với người khác trong khi có nút trống khác nằm trong tầm đập: tự nhích sang nút trống ngay cạnh để đẩy tiến độ `X/25` nhanh hơn.
3. Mọi nút trong tầm đập đều đã có người đứng: vẫn đứng chung nút gần nhất trong tầm đập (game vẫn thưởng khi `25/25` nổ miễn `myButton !== -1`).
4. Sau khi `love_buttons` đã nhận thưởng trong ngày: dừng tìm nút; nếu nhân vật đang đứng sẵn trong tầm đập Love Boulder thì đứng yên đập tiếp.

### User Story 2 — Nhảy tranh thủ khi Love Buttons gần đầy `>= 20/25` (Priority: P1)
Khi đang chơi **Love Boulder** mà không có nút nào nằm trong tầm đập, hoặc đang chơi **Love Kraken** (game tự kéo nhân vật lên cầu gỗ nên không đi tự do khi đang câu), nếu số nút đang nhấn đạt **`>= 20/25`** và Crowd game không đang ở cửa sổ nhận thưởng (`round.broken` / `round.caught`), bot tạm ngưng Crowd game chạy sang đứng nút trống gần nhất hốt giải Love Buttons rồi quay lại làm tiếp Crowd game (thoát sớm về Crowd game nếu phòng tụt xuống **`< 17/25`** để tránh chạy đi chạy lại).

### User Story 3 — Ưu tiên vào phòng đông (`>= 15` người) ngay từ đầu vào ngày có Love Buttons (Priority: P1)
Vào ngày còn nhiệm vụ `love_buttons` chưa nhận thưởng và `buttonsRound` đang mở, bot áp dụng ngưỡng phòng đông `>= 15` người (dưới `125` chỗ) ngay cả khi đang ở nhiệm vụ Crowd game (`love_boulder` / `love_kraken`) để dễ nổ `25/25` đồng thời.

### User Story 4 — Chuẩn hóa fallback `mmoServer.state.loveButtons` & kiểm thử tự động (Priority: P2)
Fallback đọc `remoteButtons` chuyển đúng mảng tile index phẳng sang `{ x, y }` và đọc `MapSchema` `standing` + `heldUntil`; toàn bộ hành vi được khóa bằng unit test trong `tests/love-island.test.cjs` và xác minh qua `node scripts/build.js --version 1.5.63 --verify`.

## Functional Requirements

- **FR-001**: Cung cấp `countLoveButtonsPressed(round, now)` đếm chính xác số nút duy nhất đang được nhấn (từ `standing` hoặc `heldUntil > now`).
- **FR-002**: Cung cấp `pickLoveBoulderButtonTarget(buttonsRound, playerPos, myFarmId)` tìm điểm đứng hợp lệ vừa thuộc vùng nút (`±7px` an toàn trong `±10px`) vừa nằm trong tầm đập Love Boulder (`<= 46px` quanh `(620, 362)`) và thuộc ô đi được.
- **FR-003**: Ưu tiên chọn nút trống trong tầm đập; tự chuyển sang nút trống khác trong tầm đập nếu đang bị đứng chung; fallback sang đứng chung nút gần nhất trong tầm đập nếu tất cả đều có người.
- **FR-004**: Hỗ trợ nhảy tranh thủ sang Love Buttons khi không có nút trong tầm đập (hoặc đang câu Love Kraken) và `pressed >= 20`, thoát về Crowd game khi `pressed < 17` hoặc khi đã nhận thưởng; tuyệt đối không ngắt khi `boulderRound.broken` hoặc `krakenRound.caught`.
- **FR-005**: Mở rộng `shouldSwitchLoveIslandServer(gameName, playerCount, stalledMs, needButtonsCrowd)` hỗ trợ ngưỡng `>= 15` người khi `needButtonsCrowd === true`.
- **FR-006**: Chuẩn hóa fallback `remoteButtons` trong `resolveLoveIslandSceneApi` cho tile index phẳng, `MapSchema` `standing`, `heldUntil` và `solvedAt`.

## Success Criteria

- `node scripts/build.js --version 1.5.63 --verify` thoát mã `0`, `node --check` PASS, 100% unit test PASS.
