# Feature Specification: Sửa Lỗi Lặp Mở Bulk Mixer Do Tính Sai Khẩu Phần & Sức Chứa Gà

**Feature Branch**: `005-fix-hen-bulk-loop`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "sửa lỗi bot báo thiếu Mixed Grain (cần 4) và mở tab Bulk Mixer khi game báo All requests covered — tính đầy đủ buff NFT, Shrine, Feed Buff và Skill Bumpkin rank 1-3, chống lặp khi Bulk Mixer báo đã đủ, và đồng bộ luật sức chứa gà"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tính đúng khẩu phần thực tế cho từng lần cho gà ăn theo toàn bộ buff và kỹ năng (Priority: P1)

Khi người chơi sở hữu các vật phẩm giảm lượng thức ăn (NFT, Shrine, bùa thức ăn trên gà) hoặc các kỹ năng Bumpkin thay đổi khẩu phần ăn của gà (cả giảm lẫn tăng theo từng cấp bậc), bot phải tính đúng lượng thức ăn thực tế cần cho một lượt cho ăn thay vì áp cố định mức nguyên chưa giảm cho cả chuỗi lên cấp. Nhờ đó, khi kho đã đủ thức ăn cho lượt ăn hiện tại (dù số lượng nhỏ hơn 1, ví dụ `0.68 Mixed Grain`), bot cho gà ăn ngay mà không mở máy trộn thừa.

**Why this priority**: Đây là nguyên nhân trực tiếp khiến bot liên tục báo thiếu thức ăn dù kho đã đủ cho gà ăn, làm gián đoạn vòng lặp Hen House.

**Independent Test**: Có thể kiểm thử độc lập bằng cách thiết lập một con gà đang đói với lượng thức ăn trong kho nhỏ hơn 1 (ví dụ `0.68 Mixed Grain`) kèm các vật phẩm/kỹ năng giảm khẩu phần tương ứng, rồi xác nhận bot cho gà ăn trực tiếp thay vì mở máy trộn.

**Acceptance Scenarios**:

1. **Given** người chơi có các vật phẩm hoặc kỹ năng giảm khẩu phần ăn cho gà (như Fat Chicken, Cluckulator, Bantam Shrine đang hoạt động, Honey Treat trên gà, Efficient Feeding, Clucky Grazing cấp 1–3) và lượng thức ăn trong kho lớn hơn hoặc bằng mức tiêu hao thực tế của một lượt ăn, **When** bot đến lượt cho con gà đó ăn, **Then** bot cho gà ăn trực tiếp mà không mở máy trộn.
2. **Given** người chơi bật các kỹ năng làm tăng khẩu phần ăn của gà (như Chonky Feed, Sheepwise Diet, Cow-Smart Nutrition, Swill Savvy cấp 1–3), **When** bot tính lượng thức ăn cần cho một lượt ăn, **Then** bot nhân đúng hệ số tăng tương ứng với cấp kỹ năng để không gửi lệnh cho ăn khi kho thực sự chưa đủ.
3. **Given** lượng thức ăn trong kho thực sự thấp hơn mức tiêu hao thực tế của một lượt ăn, **When** bot đến lượt con gà đó, **Then** bot mới mở máy trộn để trộn bổ sung bằng Bulk Mixer.

---

### User Story 2 - Thoát vòng lặp an toàn khi Bulk Mixer xác nhận kho đã đủ (Priority: P2)

Trong trường hợp game bổ sung hiệu ứng giảm khẩu phần mới chưa nằm trong công thức ước lượng của bot khiến bot vẫn mở máy trộn, nếu thẻ Bulk Mixer hiển thị trạng thái đã đủ toàn bộ yêu cầu (`All requests covered`) hoặc cho ăn miễn phí (`Free feeding active`), bot phải ghi nhận nguồn chuẩn từ game, đóng máy trộn và chuyển sang cho gà ăn trực tiếp thay vì lặp lại hành động mở/đóng máy trộn vô hạn.

**Why this priority**: Tạo lớp bảo vệ bền vững trước mọi thay đổi cân bằng game trong tương lai, đảm bảo bot không bao giờ rơi vào vòng lặp vô hạn mở/đóng máy trộn.

**Independent Test**: Có thể kiểm thử độc lập bằng cách cho bot mở thẻ Bulk Mixer khi kho có ít thức ăn hơn mức bot ước lượng nhưng thẻ Bulk Mixer hiển thị `All requests covered`, sau đó xác nhận bot đóng máy trộn và ở nhịp kế tiếp cho con gà đó ăn thẳng thay vì mở lại máy trộn.

**Acceptance Scenarios**:

1. **Given** bot mở thẻ Bulk Mixer cho một món thức ăn và game hiển thị trạng thái `All requests covered`, **When** bot đóng máy trộn và quay lại xử lý đàn gà trong cùng lượt Hen House, **Then** bot bỏ qua bước kiểm tra thiếu thức ăn cho món đó và gửi lệnh cho gà ăn trực tiếp.
2. **Given** bot đã gửi lệnh cho gà ăn thành công sau khi nhận trạng thái `All requests covered`, **When** gà chuyển sang trạng thái mới và bot chuyển sang kiểm tra con gà kế tiếp, **Then** cờ tạm "đã đủ" được đặt lại sạch để vẫn mở máy trộn nếu các con gà sau thực sự thiếu thức ăn.

---

### User Story 3 - Đồng bộ đúng luật sức chứa chuồng gà để tránh kích hoạt trộn cho gà bị khóa quá tải (Priority: P3)

Khi chuồng gà có số lượng gà vượt sức chứa hiện tại (ví dụ sau khi cất bớt vật phẩm tăng sức chứa), bot phải xác định đúng sức chứa thực tế (tính đủ thưởng theo cấp chuồng của Chicken Coop trên mọi khu vực đặt đồ) và xác định đúng nhóm gà bị khóa quá tải theo đúng quy tắc của game (khóa những con gà cũ nhất trước, giữ quyền cho ăn cho những con mới nhất), tránh việc bot cố trộn thức ăn cho một con gà bị khóa khiến Bulk Mixer báo `No requests right now.`.

**Why this priority**: Loại bỏ nguyên nhân thứ hai gây lệch giữa bot và Bulk Mixer (bot tưởng gà ăn được nhưng game khóa do quá sức chứa).

**Independent Test**: Có thể kiểm thử độc lập với chuồng có nhiều gà hơn sức chứa (có và không có Chicken Coop ở các cấp chuồng khác nhau), xác nhận bot chỉ cho ăn đúng nhóm gà mới nhất trong hạn mức sức chứa và bỏ qua các con gà cũ nhất bị khóa.

**Acceptance Scenarios**:

1. **Given** chuồng gà cấp 2 trở lên có đặt Chicken Coop trên đảo hoặc trong nhà, **When** bot tính sức chứa tối đa của chuồng, **Then** phần thưởng sức chứa của Chicken Coop được nhân theo cấp chuồng khớp với luật game.
2. **Given** số lượng gà trong chuồng vượt quá sức chứa hiện tại, **When** bot chọn các con gà đủ điều kiện cho ăn, **Then** bot chỉ chọn đúng số lượng con gà mới nhất (theo thời điểm tạo/mua) và không cố trộn thức ăn hay cho ăn đối với các con gà cũ nhất bị khóa.

---

### Edge Cases

- **Nhiều buff và kỹ năng xếp chồng cùng lúc** (ví dụ Fat Chicken + Cluckulator + Clucky Grazing cấp 3 + Chonky Feed cấp 2 + Bantam Shrine): các hệ số được nhân dồn đúng thứ tự chuẩn của game, tránh sai số làm tròn khiến `0.675` bị so sánh lệch với `0.68`.
- **Bantam Shrine đã hết hạn 7 ngày (cộng thời gian gia hạn nếu có) hoặc bị tháo khỏi bản đồ**: không được áp dụng hệ số giảm `×0.95` nữa.
- **Kỹ năng lưu ở dạng cờ bật/tắt cũ hoặc số cấp bậc mới (1, 2, 3)**: cả hai dạng đều được hiểu chính xác (cờ bật tương đương cấp 1).
- **Bulk Mixer báo `All requests covered` nhưng khi cho ăn thẳng lại không được game xác nhận** (ví dụ do điều kiện bất thường khác): cơ chế quá hạn 20 giây sẵn có tự bỏ qua con gà đó để không kẹt lượt Hen House.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI tính mức tiêu hao thức ăn thực tế cho một lượt cho gà ăn bằng cách nhân dồn đầy đủ các yếu tố đang có hiệu lực: vật phẩm đặt trên đảo/trong nhà (`Fat Chicken` ×0.9, `Cluckulator` ×0.75), vật phẩm tạm thời còn hạn (`Bantam Shrine` ×0.95), bùa thức ăn trên con gà (`Honey Treat` ×0.75) và toàn bộ kỹ năng Bumpkin liên quan đến khẩu phần gà theo đúng cấp bậc 1–3 (`Efficient Feeding`: ×0.95 / ×0.94 / ×0.925; `Clucky Grazing`: ×0.75 / ×0.65 / ×0.5; `Sheepwise Diet`, `Cow-Smart Nutrition`, `Swill Savvy`: ×1.5 / ×1.55 / ×1.65; `Chonky Feed`: ×1.5 / ×1.75 / ×2).
- **FR-002**: Khi kiểm tra điều kiện cho gà ăn trên bản đồ Phaser, hệ thống PHẢI so sánh số lượng thức ăn trong kho với mức tiêu hao thực tế của một lượt ăn (có dung sai số thực nhỏ để tránh lỗi làm tròn dấu phẩy động) thay vì bắt buộc kho phải có đủ nguyên khẩu phần chưa giảm của cả chuỗi lên cấp.
- **FR-003**: Khi thẻ Bulk Mixer hiển thị trạng thái `All requests covered` hoặc `Free feeding active`, hệ thống PHẢI ghi nhận món thức ăn kích hoạt là đã được game xác nhận đủ trong lượt hiện tại, đóng máy trộn và cho phép bước kế tiếp gửi lệnh cho gà ăn trực tiếp thay vì mở lại máy trộn.
- **FR-004**: Cờ ghi nhận "đã đủ từ Bulk Mixer" PHẢI được đặt lại ngay sau khi con gà được xác nhận ăn xong (hoặc khi kết thúc lượt Hen House) để không ảnh hưởng đến việc trộn thức ăn cho các con gà kế tiếp.
- **FR-005**: Hệ thống PHẢI tính sức chứa tối đa của Hen House thống nhất theo đúng luật game (bao gồm thưởng của `Chicken Coop` nhân theo cấp chuồng trên mọi khu vực đặt đồ) và xác định danh sách gà được phép ăn bằng cách khóa những con gà cũ nhất trước theo thời điểm tạo, giữ quyền ăn cho những con mới nhất.
- **FR-006**: Mọi thay đổi PHẢI giữ nguyên giao diện bảng điều khiển hiện tại (không thêm tùy chọn mới) và đi kèm bộ kiểm thử tự động bao phủ toàn bộ công thức buff/skill, kịch bản thoát vòng lặp `All requests covered` và kịch bản quá sức chứa.

### Key Entities *(include if feature involves data)*

- **Khẩu phần đơn vị của gà (Chicken Feed Unit Cost)**: Lượng thức ăn thực tế cần cho một lần bấm cho ăn của một con gà cụ thể tại thời điểm hiện tại, được tính từ mức cơ sở `1` nhân với toàn bộ hệ số từ NFT, Shrine còn hạn, Feed Buff và Skill Bumpkin.
- **Cờ xác nhận đủ từ Bulk Mixer (Bulk Covered Flag)**: Trạng thái tạm gắn với phiên Hen House hiện hành, lưu các món thức ăn vừa được thẻ Bulk Mixer của game xác nhận `All requests covered` / `Free feeding active` để thoát vòng lặp mở máy trộn.
- **Danh sách gà trong hạn mức sức chứa (Feedable Chicken Set)**: Tập hợp các con gà mới nhất nằm trong sức chứa thực tế của Hen House (loại trừ các con gà cũ nhất bị khóa khi vượt sức chứa).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% trường hợp kho đã có đủ thức ăn sau khi trừ buff NFT/Shrine/Feed Buff/Skill (kể cả lượng lẻ `< 1` như `0.68 Mixed Grain`) sẽ cho gà ăn trực tiếp ngay lượt đầu với **0 lần** mở máy trộn thừa.
- **SC-002**: 0% trường hợp xảy ra vòng lặp mở/đóng Bulk Mixer khi thẻ Bulk Mixer hiển thị `All requests covered` hoặc `Free feeding active`; bot thoát ngay sau tối đa 1 lần mở và tiến hành cho gà ăn.
- **SC-003**: 100% trường hợp chuồng gà vượt sức chứa hoặc có `Chicken Coop` ở cấp chuồng > 1 xác định đúng tập gà được phép cho ăn khớp với quy tắc của game.
- **SC-004**: 100% bộ kiểm thử tự động (bao gồm các bài test mới cho công thức buff/skill, chống lặp Bulk Mixer và sức chứa) đạt kết quả PASS sau khi đóng gói userscript.

## Assumptions

- Hệ số của 6 kỹ năng Bumpkin (`Efficient Feeding`, `Clucky Grazing`, `Sheepwise Diet`, `Cow-Smart Nutrition`, `Swill Savvy`, `Chonky Feed`) và các vật phẩm (`Fat Chicken`, `Cluckulator`, `Bantam Shrine`, `Honey Treat`) được đối chiếu trực tiếp từ mã nguồn game hiện hành (`sunflower-land/sunflower-land` nhánh `main`).
- Nếu game thay đổi hệ số hoặc thêm buff giảm khẩu phần mới trong tương lai, lớp bảo vệ `All requests covered` bảo đảm bot vẫn không bị kẹt vòng lặp.
- Phạm vi sửa lỗi tập trung vào chuồng gà (Hen House); không thay đổi giao diện người dùng hay định dạng lưu trữ cấu hình.
