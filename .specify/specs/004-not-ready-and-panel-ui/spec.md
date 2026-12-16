# Feature Specification: Sửa lỗi `Not ready` & Nâng cấp Bố cục Chung Panel (`004-not-ready-and-panel-ui`)

**Feature Branch**: `004-not-ready-and-panel-ui`

**Created**: 2026-12-17

**Status**: Draft — Sẵn sàng cho `/speckit-plan`

**Input**: Sửa tận gốc lỗi lặp `Not ready` khi tính thời gian chín cây trồng (chuẩn hóa gộp boost windows, bỏ qua đồ chưa đặt, tính thời tiết `flood`, và đặt cooldown 30s cho ô bị lỗi để không chặn Cào muối & các nhóm ưu tiên dưới), kết hợp nâng cấp bố cục chung bảng điều khiển (Header gọn 1 tầng, thanh Tab 4×2 có icon, chế độ thu gọn Mini-Bar `250px` có nút bật/tắt nhanh và 1 dòng trạng thái), phát hành bản `v1.5.42`.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tính đúng thời gian chín cây trồng khi có nhiều boost chồng lấn hoặc thời tiết `flood` (Priority: P1)

Là người chơi treo Auto Farmer, tôi muốn bot tính thời gian chín cây khớp với quy tắc thực tế của Sunflower Land (không nhân chồng `Super Totem` với `Time Warp Totem`, không tính đồ boost còn cất trong kho chưa đặt trên đảo, và có tính thời tiết lũ lụt `flood` làm chậm tốc độ `0.5×`) để không gửi lệnh thu hoạch sớm gây lỗi `Not ready`.

**Why this priority**: Lỗi tính chín sớm gây spam lỗi `Not ready` liên tục (hàng chục lần/phút trong console) và làm tắc toàn bộ vòng lặp tự động.

**Independent Test**: Chạy các test hàm thuần trên các kịch bản: hai Totem chồng thời gian (`2×` chứ không `4×`), nhiều bản sao cùng loại boost chồng thời gian, boost không có tọa độ đặt trên đảo bị bỏ qua, và sự kiện `flood` không có Guardian/Sandbag làm chậm `0.5×`.

**Acceptance Scenarios**:

1. **Given** người chơi có cả `Super Totem` và `Time Warp Totem` đang hoạt động (hoặc trùng lịch sử boost), **When** hệ thống tính thời gian chín cây, **Then** hai cửa sổ Totem được gộp thành tốc độ `2×` duy nhất (không nhân thành `4×`).
2. **Given** một vật phẩm boost (Totem, Hourglass, Shrine) nằm trong kho chưa đặt lên đảo (không có `coordinates`), **When** hệ thống gom cửa sổ boost, **Then** vật phẩm đó bị bỏ qua và không tăng tốc độ lớn của cây.
3. **Given** thời tiết đang có sự kiện `flood` mà không có Guardian hoặc Sandbag che phủ, **When** hệ thống tính tiến độ chín cây, **Then** giai đoạn `flood` chỉ tính tốc độ `0.5×` nên cây không bị báo chín sớm.

---

### User Story 2 - Tự cô lập ô bị lỗi `Not ready` để không chặn Cào muối và các nhóm dưới (Priority: P1)

Là người chơi bật nhiều nhóm tính năng (Hoa màu, Trái cây, Cào muối...), khi một ô bất kỳ bị game từ chối với lỗi như `Not ready` hoặc `Fruit is still replenishing`, tôi muốn bot tự tạm bỏ qua đúng ô đó trong 30 giây và tiếp tục xử lý các ô/nhóm khác (như Cào muối) thay vì kẹt lặp `(1/4)` mãi mãi.

**Why this priority**: Ngay cả khi có lệch đồng hồ nhỏ giữa máy người dùng và server game, 1 ô lỗi duy nhất không được phép làm tê liệt toàn bộ nông trại.

**Acceptance Scenarios**:

1. **Given** một ô cây gửi lệnh thu hoạch và game ném lỗi `Not ready`, **When** vòng lặp xử lý bắt lỗi đó, **Then** đúng ô đó được đưa vào danh sách tạm hoãn 30 giây, và ở lượt kế tiếp bot bỏ qua ô đó để chạy sang ô hợp lệ khác hoặc nhóm ưu tiên tiếp theo (ví dụ Cào muối).
2. **Given** đã qua 30 giây kể từ lúc ô bị tạm hoãn, **When** ô vẫn sẵn sàng thu hoạch, **Then** bot thử lại bình thường.

---

### User Story 3 - Bố cục chung Panel gọn, trực quan và chế độ thu gọn Mini-Bar `250px` (Priority: P2)

Là người chơi muốn bảng điều khiển ít che màn hình game hơn mà vẫn dễ chuyển tab và theo dõi trạng thái, tôi muốn:
- Header gọn 1 tầng (`28×28px` logo, bỏ phụ đề `SUNFLOWER LAND`, hiển thị gọn `Auto Farmer`, badge phiên bản và trạng thái chạy).
- Thanh tab 4×2 có icon rõ ràng phía trên và nhãn ngắn phía dưới (`🌱 Trồng`, `⛏ Khai thác`, `🐾 Chăm sóc`, `🍳 Bếp`, `🔨 Craft`, `📦 Đơn`, `🤝 Bạn bè`, `⚙ Cài đặt`).
- Khi thu gọn, bảng thu thành Mini-Bar rộng `250px`, ẩn nút đổi rộng `↔`, hiện nút bật/tắt nhanh ngay cạnh `+` (vẫn giữ xác nhận 2 chạm khi tắt) và giữ lại 1 dòng trạng thái rút gọn (`ellipsis`) bên dưới header.

**Why this priority**: Cải thiện trực tiếp trải nghiệm dùng hằng ngày ở cả 3 chế độ `320px`, `400px` và thu gọn, tuân thủ Hiến pháp Mục II.

**Independent Test**: Kiểm tra cấu trúc HTML/CSS và hành vi tương tác: header không còn phụ đề `SUNFLOWER LAND`, đủ 8 nút tab với icon + nhãn chuẩn, chế độ thu gọn hiện nút bật/tắt nhanh + 1 dòng trạng thái rút gọn và giữ nguyên hệ màu chuẩn cùng cơ chế chặn rò rỉ sự kiện.

**Acceptance Scenarios**:

1. **Given** bảng đang mở ở chế độ `320px` hoặc `400px`, **When** người dùng quan sát phần đầu bảng, **Then** header hiển thị 1 tầng gọn không bị vỡ dòng, 2 nút `▶ Bật` / `■ Tắt` vẫn hiển thị rõ, và thanh tab hiển thị lưới 4×2 có icon + nhãn ngắn với tab đang chọn nổi bật và chấm xanh báo nhóm đang bật.
2. **Given** người dùng bấm nút thu gọn `−`, **When** bảng chuyển sang trạng thái thu gọn, **Then** chiều rộng bảng thu về `250px`, nút đổi cỡ `↔` và danh sách tab/nội dung ẩn đi, nút bật/tắt nhanh hiện ngay cạnh `+`, và 1 dòng trạng thái ngắn hiển thị bên dưới header.
3. **Given** bot đang chạy ở chế độ thu gọn, **When** người dùng bấm nút bật/tắt nhanh 1 lần, **Then** hệ thống yêu cầu xác nhận lần 2 trong 2 giây giống nút `■ Tắt` để tránh bấm nhầm dừng bot; bấm lần 2 trong 2 giây sẽ dừng bot an toàn.

---

### Edge Cases

- **Nhiều cửa sổ boost liền kề hoặc lồng nhau**: Hai khoảng `[100, 300]` và `[200, 400]` (hoặc chạm đầu `[100, 200]` và `[200, 300]`) của cùng loại boost hoặc giữa `Super Totem` và `Time Warp Totem` phải gộp thành 1 khoảng duy nhất `[100, 400]` / `[100, 300]`.
- **Collectible boost đã gỡ khỏi đảo (`removedAt` có giá trị)**: Cửa sổ lịch sử từ `boostHistory` vẫn được tính trong khoảng `[from, to]` đã qua, nhưng bản sao trong kho không có `coordinates` và không có `removedAt` thì không được tính.
- **Thời tiết `flood` có Guardian hoặc Sandbag bảo vệ**: Nếu có Season Guardian tương ứng hoặc Sandbag đang đặt trên đảo, tốc độ không bị giảm xuống `0.5×`.
- **Lỗi xảy ra ngoài thao tác bấm 1 ô cụ thể**: Nếu lỗi không gắn với ô mục tiêu nào (`lastAttemptedKey === null`), cơ chế phục hồi lỗi chung vẫn hoạt động bình thường không ghi khóa `null` vào danh sách tạm hoãn.
- **Tương thích ngược giao diện & sao lưu**: Giữ nguyên toàn bộ ID control hiện có, bảng màu tối đặc trưng (`--bg: #101b1b`, `--card: #172625`, `--accent: #b4e181`, `--line: #344a44`), tương thích `parseSettingsBackup`, và không phát sinh vòng lặp cập nhật DOM nặng khi thu gọn.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI gộp các cửa sổ thời gian chồng lấn của cùng một loại boost và gộp chung `Super Totem` với `Time Warp Totem` thành một lớp `2×` duy nhất.
- **FR-002**: Hệ thống PHẢI bỏ qua vật phẩm boost đang ở trong kho chưa đặt trên đảo (không có `coordinates`) khi thu thập cửa sổ boost hiện hành.
- **FR-003**: Hệ thống PHẢI tính cửa sổ thời tiết `flood` (`0.5×`) cho tiến độ lớn của cây khi không có Guardian hoặc Sandbag bảo vệ.
- **FR-004**: Khi thao tác trên một ô mục tiêu cụ thể ném lỗi runtime (ví dụ `Not ready`, `Fruit is still replenishing`), hệ thống PHẢI tự động đặt tạm hoãn 30 giây cho đúng ô đó để chuyển sang ô/nhóm hợp lệ tiếp theo.
- **FR-005**: Giao diện phần đầu bảng PHẢI được thu gọn thành header 1 tầng (logo `28×28px`, bỏ phụ đề `SUNFLOWER LAND`, hiển thị tên, badge phiên bản và trạng thái chạy) và thanh tab 4×2 có icon phía trên + nhãn ngắn phía dưới cho đủ 8 tab.
- **FR-006**: Chế độ thu gọn (`data-collapsed`) PHẢI hiển thị dạng Mini-Bar rộng `250px`, ẩn nút đổi rộng `↔`, hiện nút bật/tắt nhanh cạnh `+` (giữ nguyên xác nhận 2 chạm khi dừng) và giữ 1 dòng trạng thái rút gọn (`ellipsis`) bên dưới header.
- **FR-007**: Toàn bộ thay đổi PHẢI đi kèm unit test kiểm chứng các quy tắc mới, đồng bộ phiên bản phát hành lên `1.5.42` và vượt qua đầy đủ bước kiểm tra cú pháp + toàn bộ bộ test tự động.

### Key Entities

- **Boost Window**: Khoảng thời gian `[from, to]` kèm hệ số tốc độ `speed` ảnh hưởng đến thời gian chín/hồi của tài nguyên trên đảo.
- **Target Cooldown Entry**: Cặp `(targetKey, retryAfterTimestamp)` dùng để tạm bỏ qua một ô bị từ chối thao tác trong 30 giây.
- **Panel Shell Layout**: Ba trạng thái hiển thị của bảng điều khiển (`320px`, `400px`, và Mini-Bar thu gọn `250px`).

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Không còn tình trạng tính chồng `4×` khi có cả `Super Totem` và `Time Warp Totem`, và không còn tính nhầm boost chưa đặt trên đảo (100% kịch bản kiểm thử boost đạt kết quả chính xác).
- **SC-002**: Khi 1 ô bất kỳ bị lỗi `Not ready`, bot bỏ qua ô đó trong 30 giây và chuyển sang xử lý ô/nhóm ưu tiên khác trong vòng 1 chu kỳ quét kế tiếp (0 vòng lặp kẹt vô hạn).
- **SC-003**: Bảng điều khiển hiển thị gọn ở cả 3 chế độ (`320px`, `400px`, Mini-Bar `250px`), người dùng có thể xem trạng thái chạy và bật/tắt bot ngay ở trạng thái thu gọn mà không cần mở rộng bảng.
- **SC-004**: Bản phát hành `v1.5.42` vượt qua 100% kiểm tra cú pháp và toàn bộ unit test tự động (0 lỗi, không phá vỡ các tính năng hiện có).

---

## Assumptions

- Hằng số tốc độ làm chậm khi ngập lụt `flood` của game là `0.5×` (đã xác minh từ `FLOOD_SPEED = 0.5` trong mã nguồn SFL `boostWindows.ts`).
- Cào muối (`Salt Nodes`) không thay đổi quy tắc chọn lượt (`≥ 1` lượt như hiện tại); việc khắc phục vòng lặp `Not ready` sẽ gỡ bỏ nguyên nhân chặn Cào muối.
- Không thay đổi thứ tự `MANIFEST` hay phá vỡ các khóa lưu trữ hiện tại trong `localStorage` / `sessionStorage`.
