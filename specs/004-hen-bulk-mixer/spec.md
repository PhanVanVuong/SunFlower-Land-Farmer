# Feature Specification: Trộn Thức Ăn Gà Nhanh Bằng Bulk Mixer

**Feature Branch**: `004-hen-bulk-mixer`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "thay đổi chức năng làm đồ ăn cho gà nhanh hơn bằng bulk mixer" (đã thống nhất thiết kế qua /grill-me)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trộn hàng loạt thức ăn cho cả chuồng gà trong một lần mở máy (Priority: P1)

Khi bot tự động vào Hen House và phát hiện có gà cần ăn nhưng kho không đủ thức ăn, thay vì mở máy trộn để làm lẻ cho từng con gà một, bot mở máy trộn, chuyển sang thẻ Bulk Mixer, lọc đúng các loại thức ăn người dùng đang bật trên bảng điều khiển, rồi bấm Bulk Mix để trộn đủ khẩu phần cho toàn bộ đàn gà trong một lượt trước khi đóng máy và cho ăn liên tiếp.

**Why this priority**: Đây là mục tiêu cốt lõi giúp giảm đáng kể số lần đóng/mở máy trộn và số thao tác bấm lặp lại mỗi khi nhiều gà thức dậy cùng lúc, rút ngắn thời gian xử lý mỗi lượt Hen House.

**Independent Test**: Có thể kiểm thử độc lập bằng cách để nhiều con gà đang đói với một hoặc nhiều loại thức ăn đang thiếu trong kho (nguyên liệu đủ cho cả đàn), bật tự động Hen House, và xác nhận bot chỉ mở máy trộn một lần, chuyển sang thẻ Bulk Mixer, trộn đủ lượng thức ăn thiếu cho các món được bật, rồi đóng máy và cho ăn cả đàn.

**Acceptance Scenarios**:

1. **Given** trong Hen House có nhiều gà cần ăn một hoặc nhiều loại thức ăn đang thiếu trong kho và nguyên liệu đủ cho toàn bộ phần thiếu, **When** bot phát hiện con gà đầu tiên thiếu thức ăn, **Then** bot mở máy trộn, chuyển sang thẻ Bulk Mixer, giữ nguyên các món được bật trên bảng điều khiển, bấm Bulk Mix và xác nhận lượng thức ăn trong kho tăng tương ứng trước khi đóng máy trộn.
2. **Given** thẻ Bulk Mixer mặc định chọn sẵn một loại thức ăn hoặc thuốc (chẳng hạn một loại thức ăn bị người dùng bỏ chọn, hoặc Barn Delight khi người dùng tắt chữa gà ốm), **When** bot chuẩn bị bấm Bulk Mix, **Then** bot bỏ chọn các món không được phép trên bảng điều khiển trước khi thực hiện trộn và tuyệt đối không chuyển món sang chế độ trộn bằng Omnifeed.
3. **Given** tổng lượng thức ăn cần trộn của một món vượt giới hạn tối đa cho phép trong một lần bấm Bulk Mix, **When** lần bấm Bulk Mix đầu tiên được game xác nhận hoàn tất và thẻ Bulk Mixer vẫn còn phần thiếu hợp lệ có thể trộn tiếp, **Then** bot bấm tiếp Bulk Mix ngay trong cùng cửa sổ máy trộn cho đến khi trộn đủ rồi mới đóng máy.

---

### User Story 2 - Tự động xử lý thiếu nguyên liệu một phần và xung đột nguyên liệu dùng chung (Priority: P2)

Khi kho nguyên liệu không đủ cho toàn bộ danh sách đề xuất trong thẻ Bulk Mixer (hoặc thiếu do nhiều món cùng chia sẻ một nguyên liệu, hoặc thiếu một phần khiến cả dòng món đó bị khóa trong Bulk Mixer), bot không bị kẹt hay bỏ đói cả đàn mà tự điều chỉnh lựa chọn hoặc chuyển sang trộn lẻ để vẫn nuôi được tối đa số gà đủ nguyên liệu.

**Why this priority**: Trong thực tế chơi game, kho nông sản thường vừa đủ cho một phần đàn gà hoặc bị chia sẻ giữa nhiều công thức; nếu không có bước hạ cấp thông minh, đàn gà sẽ bị bỏ qua toàn bộ dù kho vẫn đủ trộn cho vài con.

**Independent Test**: Có thể kiểm thử độc lập với hai tình huống: (a) hai món trong Bulk Mixer đều đủ nguyên liệu riêng lẻ nhưng dùng chung một nông sản khiến nút Bulk Mix bị khóa; (b) cả đàn cần 4 phần của một món nhưng kho chỉ đủ nguyên liệu làm 2 phần khiến ô chọn món đó trong Bulk Mixer bị khóa. Xác nhận bot vẫn trộn được phần khả dụng mà không báo lỗi hay đứng kẹt.

**Acceptance Scenarios**:

1. **Given** trong thẻ Bulk Mixer có nhiều món được phép trộn nhưng việc chọn đồng thời tất cả khiến nguyên liệu dùng chung không đủ và nút Bulk Mix bị vô hiệu hóa, **When** bot kiểm tra trước khi bấm trộn, **Then** bot ưu tiên giữ món con gà hiện tại đang cần và bỏ bớt các món còn lại cho đến khi nút Bulk Mix khả dụng rồi tiến hành trộn.
2. **Given** cả đàn gà cần nhiều phần thức ăn nhưng nguyên liệu trong kho chỉ đủ làm một phần (khiến món đó bị khóa chọn trong thẻ Bulk Mixer), **When** bot không thể trộn món cần thiết bằng Bulk Mixer, **Then** bot tự chuyển sang thẻ trộn thông thường (Food) để trộn lẻ phần đủ nguyên liệu cho từng con gà có thể ăn được.
3. **Given** kho không đủ nguyên liệu cho cả một khẩu phần tối thiểu của con gà hiện tại, **When** bot kiểm tra sau khi chuyển sang thẻ trộn thông thường, **Then** bot đóng máy trộn gọn gàng, ghi nhận tạm bỏ qua con gà đó để không lặp vô ích và tiếp tục xử lý các con gà khác.

---

### User Story 3 - Tương thích ngược, phục hồi an toàn và giữ nguyên giao diện bảng điều khiển (Priority: P3)

Bot sử dụng Bulk Mixer như hành vi mặc định mà không thêm tùy chọn bật/tắt mới làm rối bảng điều khiển; đồng thời đảm bảo an toàn khi gặp hộp thoại xác minh người thật (CAPTCHA), quá hạn phản hồi, hoặc bản giao diện game chưa hiển thị thẻ Bulk Mixer.

**Why this priority**: Giữ trải nghiệm cấu hình gọn nhẹ, không phá vỡ cấu hình sao lưu của người dùng và đảm bảo bot luôn tự phục hồi sạch sẽ trong mọi điều kiện treo máy dài hạn.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng (a) máy trộn không có thẻ Bulk Mixer, (b) CAPTCHA xen ngang giữa lúc chờ xác nhận Bulk Mix, và (c) quá thời gian chờ 20 giây không nhận phản hồi từ game; xác nhận bot fallback trơn tru, tạm dừng bộ đếm khi có CAPTCHA và tự đóng máy trộn sạch khi quá hạn.

**Acceptance Scenarios**:

1. **Given** cửa sổ máy trộn mở ra nhưng không hiển thị thẻ Bulk Mixer (hoặc không thể chuyển sang thẻ này), **When** bot bắt đầu quy trình trộn, **Then** bot tự động quay về quy trình trộn từng món (Mix 1 / Mix 10) trên thẻ Food mà không dừng bot.
2. **Given** bot đang chờ game xác nhận kết quả bấm Bulk Mix thì hộp thoại xác minh người thật (CAPTCHA) xuất hiện, **When** người dùng giải xong CAPTCHA, **Then** bộ đếm thời gian chờ được đóng băng trong suốt thời gian CAPTCHA hiển thị và bot tiếp tục kiểm tra/trộn bình thường sau khi CAPTCHA đóng.
3. **Given** thao tác Bulk Mix quá thời gian chờ an toàn (20 giây) mà game không phản hồi và chế độ tự phục hồi đang bật, **When** hết thời gian chờ, **Then** bot ghi nhật ký cảnh báo bằng tiếng Việt, đóng sạch cửa sổ máy trộn, tạm bỏ qua gà hiện tại và không để chuồng rơi vào trạng thái chờ hộp thoại vô hạn.

---

### Edge Cases

- **Tất cả món cần ăn đã đủ trong kho ngay khi vừa mở thẻ Bulk Mixer** (chẳng hạn do kho vừa cập nhật): thẻ Bulk Mixer hiển thị trạng thái đã đủ khẩu phần thay vì danh sách chọn; bot nhận diện trạng thái này, đóng máy trộn ngay và quay ra cho gà ăn.
- **Chuồng có hiệu ứng cho ăn miễn phí đang hoạt động**: thẻ Bulk Mixer hiển thị thông báo cho ăn miễn phí và không có nút Bulk Mix; bot đóng máy trộn ngay mà không chờ quá hạn.
- **Tất cả các món trong Bulk Mixer đều bị người dùng tắt trên bảng điều khiển**: sau khi bỏ chọn hết các món không được phép, không còn món nào được chọn và nút Bulk Mix bị khóa; bot đóng máy trộn và bỏ qua con gà đó thay vì chờ timeout.
- **Bấm Bulk Mix xong nhưng một món đã trộn đủ còn món khác bị tắt/khóa**: bot chỉ bấm tiếp khi vẫn còn ít nhất một món được phép có thể trộn, tránh vòng lặp vô hạn.
- **Người dùng tắt tùy chọn tự động Hen House hoặc tắt loại thức ăn ngay khi máy trộn đang mở**: bot dừng việc trộn tiếp và đóng máy trộn ngay ở bước kiểm tra kế tiếp.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI sử dụng thẻ Bulk Mixer làm cơ chế trộn mặc định khi phát hiện gà trong Hen House thiếu thức ăn, không thêm tùy chọn bật/tắt mới vào giao diện bảng điều khiển.
- **FR-002**: Sau khi mở cửa sổ máy trộn thức ăn trong Hen House, hệ thống PHẢI tự động chuyển sang thẻ Bulk Mixer trước khi thực hiện chọn và trộn.
- **FR-003**: Trước khi bấm nút Bulk Mix, hệ thống PHẢI đối chiếu danh sách món đang được chọn sẵn trong thẻ Bulk Mixer với các tùy chọn lọc hiện hành trên bảng điều khiển (4 loại thức ăn gà và tùy chọn chữa gà ốm Barn Delight), đồng thời chủ động bỏ chọn mọi món đang bị người dùng tắt.
- **FR-004**: Hệ thống TUYỆT ĐỐI KHÔNG được chuyển bất kỳ món thức ăn nào sang tùy chọn thay thế bằng Omnifeed trong thẻ Bulk Mixer.
- **FR-005**: Sau khi bấm nút Bulk Mix, hệ thống PHẢI chờ và xác nhận số lượng thực tế của ít nhất một món đã chọn trong kho tăng lên so với trước khi bấm, tránh bấm lặp khi game chưa kịp xử lý.
- **FR-006**: Khi số lượng cần trộn vượt giới hạn một lần trộn của game (hoặc vẫn còn món hợp lệ chưa trộn xong sau lượt bấm trước), hệ thống PHẢI tiếp tục bấm Bulk Mix trong cùng phiên mở máy cho đến khi hoàn tất toàn bộ món hợp lệ rồi mới đóng cửa sổ máy trộn.
- **FR-007**: Khi nhiều món hợp lệ cùng được chọn trong Bulk Mixer nhưng việc chọn đồng thời gây thiếu nguyên liệu dùng chung (nút Bulk Mix bị vô hiệu hóa), hệ thống PHẢI giữ ưu tiên món con gà đang chờ ăn và lần lượt bỏ chọn các món còn lại cho đến khi nút Bulk Mix khả dụng để trộn.
- **FR-008**: Khi thẻ Bulk Mixer không tồn tại, không chuyển được sang thẻ Bulk Mixer, hoặc món con gà hiện tại đang cần bị khóa chọn do thiếu nguyên liệu cho trọn cả đàn (nhưng vẫn có thể đủ nguyên liệu trộn lẻ), hệ thống PHẢI tự động chuyển về quy trình trộn lẻ trên thẻ Food (Mix 1 / Mix 10).
- **FR-009**: Khi thẻ Bulk Mixer báo toàn bộ yêu cầu đã được kho đáp ứng hoặc chuồng đang ở trạng thái cho ăn miễn phí, hệ thống PHẢI đóng cửa sổ máy trộn ngay lập tức mà không chờ quá hạn.
- **FR-010**: Hệ thống PHẢI giữ nguyên cơ chế đóng băng bộ đếm thời gian chờ khi gặp CAPTCHA, giới hạn quá hạn 20 giây cho mỗi bước trộn, đóng sạch cửa sổ máy trộn khi quá hạn ở chế độ tự phục hồi, và ghi nhật ký trạng thái bằng tiếng Việt có dấu (giữ nguyên tên món và nút bấm tiếng Anh gốc của game).

### Key Entities *(include if feature involves data)*

- **Phiên trộn thức ăn (Hen Mix Session)**: Trạng thái làm việc của một lần mở máy trộn trong Hen House, gồm con gà kích hoạt, loại thức ăn đang cần, chế độ trộn hiện tại (Bulk Mixer hoặc trộn lẻ dự phòng), bước hiện tại (mở máy, chuyển thẻ, lọc chọn, bấm trộn, xác nhận kho, đóng máy), ảnh chụp số lượng kho trước khi trộn và dấu thời gian kiểm soát quá hạn.
- **Mục món trộn hàng loạt (Bulk Mix Row)**: Từng dòng món hiển thị trong thẻ Bulk Mixer, gồm tên món (thức ăn gà hoặc Barn Delight), trạng thái được phép theo cấu hình người dùng, trạng thái có thể chọn (đủ hay thiếu nguyên liệu cho cả nhóm) và trạng thái đang được tick chọn.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Khi từ 2 con gà trở lên trong cùng Hen House thiếu thức ăn và kho đủ nguyên liệu, số lần mở/đóng cửa sổ máy trộn trong một lượt Hen House giảm xuống còn tối đa 1 lần (giảm từ 50% đến trên 90% số lần mở máy so với cách trộn lẻ từng con gà).
- **SC-002**: 100% các món bị người dùng tắt trên bảng điều khiển không bao giờ bị trộn nhầm trong thẻ Bulk Mixer, và 0% trường hợp bot tự ý dùng Omnifeed.
- **SC-003**: Trong tình huống kho chỉ đủ nguyên liệu cho một phần đàn gà hoặc xảy ra xung đột nguyên liệu dùng chung giữa nhiều món, 100% các con gà có đủ nguyên liệu lẻ vẫn được trộn thức ăn và cho ăn thành công trong cùng lượt Hen House mà không bị kẹt hộp thoại.
- **SC-004**: 100% kịch bản lỗi (thiếu thẻ Bulk Mixer, CAPTCHA xen ngang, quá hạn 20 giây) được xử lý hoặc phục hồi an toàn mà không làm treo vòng lặp Hen House, và toàn bộ bộ kiểm thử tự động đạt tỷ lệ vượt qua 100%.

## Assumptions

- Giao diện máy trộn trong Hen House của game tiếp tục duy trì 3 thẻ chính (`Food`, `Care`, `Bulk Mixer`), trong đó thẻ `Bulk Mixer` mặc định tick sẵn mọi món đủ nguyên liệu cho cả chuồng và cung cấp nút `Bulk Mix`.
- Nếu bản cập nhật game trong tương lai đổi bố cục hoặc gỡ thẻ `Bulk Mixer`, cơ chế fallback về thẻ `Food` (`Mix 1` / `Mix 10`) bảo đảm tính năng cho gà ăn không bị gián đoạn.
- Phạm vi tính năng chỉ áp dụng cho quy trình trộn thức ăn trong Hen House; không thay đổi định dạng lưu trữ cấu hình người dùng và không thêm điều khiển mới trên bảng điều khiển.
- Người dùng vẫn chủ động kiểm soát loại thức ăn được phép trộn thông qua các ô chọn sẵn có của Hen House (4 loại thức ăn gà và tùy chọn chữa gà ốm).
