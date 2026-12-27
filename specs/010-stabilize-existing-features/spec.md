# Feature Specification: Sửa lỗi & Ổn định chức năng hiện có

**Feature Branch**: `010-stabilize-existing-features`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "Sửa lỗi logic, đồng bộ trạng thái và ổn định các chức năng hiện có trên nền v1.5.54 (FR-1..FR-10): sửa điều kiện chờ Power Skills (Salt Surge, Barnyard Rouse, Petal Blessed), tôn trọng trạng thái Tắt khi tải lại trang, sửa xóa trắng Farm ID nhận quà, bổ sung điều kiện nút Bật & chấm trạng thái tab, bổ sung Saltwort & Crystal Leaf, thống nhất kiểm tra Collectible trên mọi bề mặt đặt, chặn tự làm mới 07:00 cắt ngang tác vụ đang chạy, ràng buộc đánh thức thú cưng & dọn dẹp trạng thái khi dừng, nâng cấp Aging Rack & Spice Rack ưu tiên gửi thao tác trực tiếp có kiểm tra nguyên liệu và dự phòng hộp thoại, hỗ trợ kiểm thử cục bộ; không thêm module game mới và không đụng mã CAPTCHA."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Vận hành phiên chạy, lưu thiết lập và tự làm mới trang an toàn (Priority: P1)

Người chơi cần phiên chạy của bot phản ánh đúng ý muốn bật/tắt của mình qua các lần tải lại trang, cho phép xóa trắng `Farm ID nhận quà` khi không muốn cố định người nhận, bấm `Bật` thành công với bất kỳ tính năng tự động nào đã chọn (kèm đèn báo trạng thái tab chính xác), không bị cơ chế tự làm mới lúc 07:00 (UTC+7) cắt ngang khi đang xử lý dở tác vụ, không tự đánh thức thú cưng khi đã tắt Pet House và luôn dọn sạch bộ đếm lỗi/bộ nhớ tạm khi dừng hoặc chạy dài.

**Why this priority**: Đây là các lỗi ảnh hưởng trực tiếp đến trải nghiệm điều khiển hằng ngày: người chơi chủ động tắt bot nhưng tải lại trang vẫn tự chạy, không thể xóa Farm ID nhận quà cũ, bị chặn không cho bấm Bật dù đã tích tính năng tự động, hoặc bị tải lại trang giữa chừng làm đứt chuỗi thao tác.

**Independent Test**: Có thể kiểm thử độc lập từng kịch bản điều khiển: tắt bot rồi tải lại trang; xóa trắng Farm ID nhận quà rồi lưu và nạp lại; bật riêng một tính năng tự động rồi bấm Bật và kiểm tra chấm trạng thái tab; kích hoạt mốc 07:00 khi đang có tác vụ mở; tắt đánh thức thú cưng và kiểm tra dọn sạch trạng thái khi dừng.

**Acceptance Scenarios**:

1. **Given** người chơi đã chủ động tắt bot bằng nút Tắt hoặc phím Esc, **When** trang trò chơi được tải lại, **Then** bot giữ nguyên trạng thái `Đang tắt.` và không tự khởi động; ngược lại, nếu trước đó bot đang chạy (hoặc ở lần đầu sử dụng, hoặc được hệ thống tự làm mới lúc 07:00 / tự phục hồi khi treo), bot vẫn tự khởi động lại bình thường.
2. **Given** người chơi đã lưu một `Farm ID nhận quà` trước đó, **When** người chơi xóa trắng ô này rồi lưu thiết lập và tải lại trang, **Then** giá trị lưu giữ là rỗng và không bị tự khôi phục lại ID cũ; nếu người chơi nhập số nguyên dương hợp lệ thì lưu giá trị đã bỏ khoảng trắng hai đầu, còn nếu nhập chuỗi sai định dạng thì giữ nguyên giá trị hợp lệ trước đó.
3. **Given** người chơi tắt toàn bộ nhóm tài nguyên chính và chỉ bật riêng một trong các tùy chọn tự động (`Auto Daily Reward`, tự nhận hộp quà/Airdrop, tự nhận quà chờ, tự gửi quà, tự nhận & làm mới `Big Orange / Big Apple / Big Banana`, tự mua rìu/cuốc, Daily Shipment hoặc tự bổ sung rìu), **When** người chơi bấm nút `Bật`, **Then** bot khởi động thành công thay vì báo thiếu tính năng; đồng thời chấm báo trạng thái hoạt động của tab `Bạn bè` bật sáng khi `Tự nhận quà chờ` được tích và tab `Cài đặt` bật sáng khi các tính năng tự động nằm trong tab đó được tích.
4. **Given** đồng hồ đã tới mốc tự làm mới trang 07:00 (UTC+7) nhưng bot đang thực hiện bất kỳ tác vụ nào (công trình, mua công cụ/hạt giống, giao đơn, nhận thưởng ngày, hộp quà, quà bạn bè, trái cây khổng lồ, Power Skills, lưu trò chơi, hàng chặt gỗ đang dở hoặc thao tác chờ xác nhận), **When** hệ thống kiểm tra điều kiện tự làm mới, **Then** việc làm mới trang được hoãn sang chu kỳ kiểm tra kế tiếp cho tới khi mọi tác vụ hoàn tất.
5. **Given** người chơi tắt Pet House hoặc tắt tùy chọn đánh thức thú cưng, **When** bot chạy chu kỳ quét trên giao diện cũ, **Then** bot không thực hiện đánh thức thú cưng và hủy bỏ trạng thái chờ đánh thức nếu có; ngoài ra, khi người chơi dừng bot, mọi bộ đếm lỗi liên tiếp và bộ đếm thất bại nhận quà được đặt lại về `0`, còn danh sách hộp quà tạm bỏ qua được dọn dẹp định kỳ khi hết hạn.

---

### User Story 2 - Kích hoạt Power Skills đúng điều kiện & nhận diện vật phẩm bổ trợ trên mọi khu vực (Priority: P1)

Người chơi bật các kỹ năng `Salt Surge`, `Barnyard Rouse`, `Petal Blessed` cần bot chờ hoàn tất đúng công việc tương ứng trước khi kích hoạt kỹ năng để không lãng phí hồi chiêu. Đồng thời, mọi vật phẩm bổ trợ đặt trên đảo chính, trong nhà hoặc các tầng nội thất (như `Ascended Idol`, `Foreman Beaver`, `Apprentice Beaver`, `Big Orange`, `Big Apple`, `Big Banana`) phải được nhận diện thống nhất khi đã hoàn tất xây dựng và chưa bị tiêu hao.

**Why this priority**: Hiện 3 kỹ năng Power Skills đang đọc sai trạng thái bật/tắt nên không chờ thu hoạch/cào muối/chăm gà trước khi kích hoạt, gây lãng phí kỹ năng có thời gian hồi chiêu dài; đồng thời việc chỉ kiểm tra vật phẩm ngoài đảo khiến người chơi đặt vật phẩm bổ trợ trong nhà bị mất quyền lợi tính toán.

**Independent Test**: Có thể kiểm thử độc lập bằng trạng thái trang trại có tài nguyên sẵn sàng cùng vật phẩm bổ trợ đặt trong nhà/nội thất (cả trường hợp đã sẵn sàng, chưa xây xong và đã tiêu hao), rồi xác nhận quyết định chờ/kích hoạt của từng kỹ năng và từng bộ kiểm tra vật phẩm.

**Acceptance Scenarios**:

1. **Given** người chơi bật tự cào muối và có `Salt Rake` hoặc đã đặt `Ascended Idol` hợp lệ trong khi vẫn còn điểm muối sẵn sàng, **When** bot đánh giá điều kiện bắn `Salt Surge`, **Then** bot trì hoãn kích hoạt cho đến khi các điểm muối sẵn sàng được cào hết.
2. **Given** người chơi bật tự chăm gà và trong `Hen House` vẫn còn gà đang thức chưa bị ốm, **When** bot đánh giá điều kiện bắn `Barnyard Rouse`, **Then** bot chờ chăm xong gà đang thức rồi mới kích hoạt; nếu toàn bộ gà trong `Hen House` đều đang ngủ (kể cả khi `Barn` có vật nuôi đang thức), bot không bị kẹt chờ vô hạn.
3. **Given** người chơi bật tự chăm hoa kèm ít nhất một tùy chọn trồng hoa hoặc thu hoạch hoa trong khi vẫn còn luống trống hoặc hoa đã nở, **When** bot đánh giá điều kiện bắn `Petal Blessed`, **Then** bot chờ thu hoạch và trồng kín các luống hoa trước khi kích hoạt.
4. **Given** trang trại đặt `Ascended Idol`, `Foreman Beaver` hoặc `Apprentice Beaver` trong nhà hoặc các tầng nội thất với trạng thái đã hoàn tất xây dựng và chưa bị tiêu hao, **When** bot kiểm tra điều kiện cào muối, số lượng `Axe` tối thiểu, thời gian hồi cây hoặc điều kiện vật phẩm tương đương, **Then** vật phẩm đó được nhận diện hợp lệ như khi đặt ngoài đảo; ngược lại, nếu vật phẩm chưa hoàn thiện xây dựng hoặc đã bị tiêu hao thì bị bỏ qua.

---

### User Story 3 - Xử lý Aging Rack & Spice Rack nhanh, ổn định và không kẹt hộp thoại (Priority: P1)

Người chơi tự động vận hành `Aging Shed` cần `Aging Rack` (ủ cá) và `Spice Rack` (tinh chế `Refined Salt` hoặc công thức phục vụ đơn giao hàng) được xử lý trực tiếp, nhanh gọn và ổn định giống `Fermentation`, tránh việc mở hộp thoại rồi bấm từng nút dễ bị quá hạn hoặc kẹt giao diện, đồng thời vẫn trừ đúng hạn mức và có đường dự phòng khi không thể gửi thao tác trực tiếp.

**Why this priority**: Mở hộp thoại nhiều bước cho `Aging Rack` và `Spice Rack` là nguyên nhân phổ biến gây kẹt tác vụ và gián đoạn chu kỳ treo máy, trong khi thao tác trực tiếp đã chứng minh độ ổn định cao ở `Fermentation`.

**Independent Test**: Có thể kiểm thử độc lập bằng trạng thái `Aging Shed` có cá/muối sẵn sàng và các khe đang chín ở cả hai chế độ: môi trường hỗ trợ gửi thao tác trực tiếp (kể cả tình huống thiếu muối theo loài cá hoặc đầy khe) và môi trường không có kênh trực tiếp (tự lùi về hộp thoại).

**Acceptance Scenarios**:

1. **Given** `Aging Shed` đang hoạt động bình thường trên môi trường hỗ trợ gửi thao tác trực tiếp và có khe `Aging Rack` hoặc `Spice Rack` đã chín, **When** đến lượt xử lý `Aging Shed`, **Then** bot gửi yêu cầu thu thành phẩm trực tiếp mà không mở hộp thoại, chờ xác nhận các khe chín đã được thu trong trạng thái trò chơi rồi tiếp tục lượt kế tiếp.
2. **Given** người chơi cấu hình hạn mức ủ cá hoặc `Refined Salt` (hoặc có yêu cầu từ đơn giao hàng) và đủ nguyên liệu thực tế cho loài cá/công thức đó (đã tính hệ số kỹ năng `Ager` và giảm tiêu hao muối từ trang bị như `Surfer Hair`), **When** đến lượt bắt đầu mẻ mới trên môi trường hỗ trợ gửi trực tiếp, **Then** bot gửi yêu cầu bắt đầu trực tiếp, xác nhận khe mới xuất hiện trong trạng thái trò chơi, và trừ đúng `1` đơn vị khỏi hạn mức tương ứng đã cấu hình (không trừ hạn mức người dùng nếu là mẻ phục vụ đơn giao hàng).
3. **Given** thao tác gửi trực tiếp tới `Aging Rack` hoặc `Spice Rack` bị trò chơi từ chối (ví dụ thiếu `Salt` thực tế hoặc không còn khe trống), **When** lỗi xảy ra, **Then** bot lập tức ghi nhận tạm hoãn đúng mục đó (và cập nhật giới hạn khe khả dụng nếu đầy khe) rồi giải phóng tác vụ để tránh kẹt chờ hết giờ hoặc gửi lặp.
4. **Given** phiên trò chơi không cung cấp kênh gửi thao tác trực tiếp, **When** đến lượt xử lý `Aging Rack` hoặc `Spice Rack`, **Then** bot tự động chuyển sang luồng mở hộp thoại truyền thống và hoàn tất chu trình bình thường.

---

### User Story 4 - Hỗ trợ chính xác cây sự kiện Saltwort & Crystal Leaf (Priority: P2)

Người chơi trồng hoặc quản lý cây sự kiện `Saltwort` và `Crystal Leaf` cần bot tính đúng thời gian sinh trưởng (12 giờ và 24 giờ), nhận diện đúng giá bán cho đơn giao hàng và cho phép hiển thị/chọn trồng khi người chơi đang sở hữu hạt trong kho mà không báo chín nhầm sau 60 giây.

**Why this priority**: Khi ô đất thiếu thời lượng sinh trưởng gốc, bot rơi về mặc định 60 giây khiến liên tục gửi lệnh thu hoạch sớm bị từ chối; đồng thời thiếu thông tin giá bán và danh sách hạt khiến việc tính lợi nhuận đơn hàng và chọn trồng bị thiếu sót.

**Independent Test**: Có thể kiểm thử độc lập bằng trạng thái ô đất trồng `Saltwort` và `Crystal Leaf` không có thời lượng gốc ở các mốc thời gian khác nhau (60 giây, 12 giờ, 24 giờ), kiểm tra tỷ lệ quy đổi xu của `Crystal Leaf` và kiểm tra danh sách hạt trồng khi kho có/không có hạt sự kiện.

**Acceptance Scenarios**:

1. **Given** ô đất đang trồng `Saltwort` hoặc `Crystal Leaf` và dữ liệu ô đất không đính kèm thời lượng sinh trưởng gốc, **When** bot kiểm tra trạng thái chín sau 60 giây, **Then** cả hai cây đều chưa được coi là chín; `Saltwort` chỉ chín sau đủ mốc cơ bản 12 giờ và `Crystal Leaf` sau đủ mốc cơ bản 24 giờ (có tính các buff tốc độ hiện hành).
2. **Given** hệ thống tính toán giá trị quy đổi xu của đơn giao hàng có xuất hiện `Crystal Leaf`, **When** hệ thống đối chiếu bảng giá bán cho Betty, **Then** `Crystal Leaf` được ghi nhận đúng giá 50 xu (đồng bộ với `Saltwort`).
3. **Given** người chơi đang có sẵn `Saltwort Seed` hoặc `Crystal Leaf Seed` trong kho (hoặc hạt đang còn hàng mở bán trong sự kiện), **When** người chơi mở danh sách chọn hạt hoa màu hoặc bot quét hạt được phép trồng trong mùa hiện tại, **Then** hạt đó được hiển thị và cho phép chọn trồng trên `Crop Plot`; đồng thời hạt đã ngừng bán sau khi hết sự kiện (tồn kho cửa hàng bằng `0`) sẽ không kích hoạt mua tự động lặp lại.

---

### User Story 5 - Hỗ trợ kiểm thử trên môi trường phát triển cục bộ (Priority: P3)

Nhà phát triển cần một cách sạch sẽ để chạy và kiểm thử script trên máy chủ trò chơi cục bộ tại `http://localhost:3000/*` mà không làm ảnh hưởng đến người dùng cuối đang cài bản phát hành chính thức.

**Why this priority**: Giúp quá trình kiểm thử và sửa lỗi cục bộ thuận tiện hơn trong khi vẫn bảo vệ người dùng cuối không bị tự động chèn bảng điều khiển Auto Farmer vào các ứng dụng web cục bộ khác chạy trên cổng `3000`.

**Independent Test**: Có thể kiểm thử độc lập bằng cách kiểm tra tiêu đề kích hoạt của bản phát hành tiêu chuẩn so với bản dựng dành cho kiểm thử cục bộ.

**Acceptance Scenarios**:

1. **Given** nhà phát triển tạo bản dựng phục vụ kiểm thử cục bộ, **When** kiểm tra phạm vi trang web được khớp, **Then** bản dựng đó kích hoạt trên cả `https://sunflower-land.com/*` và `http://localhost:3000/*`.
2. **Given** bản phát hành tiêu chuẩn được xuất cho người dùng cuối, **When** kiểm tra phạm vi trang web được khớp, **Then** bản phát hành tiêu chuẩn chỉ kích hoạt trên `https://sunflower-land.com/*` để không chèn nhầm giao diện vào các ứng dụng cục bộ khác của người dùng.

---

### Edge Cases

- Người chơi bấm `Tắt` hoặc nhấn `Esc` rồi tải lại trang: bot phải giữ nguyên trạng thái tắt; nhưng nếu bot đang chạy và tự tải lại trang lúc 07:00 hoặc do watchdog phục hồi sau treo, bot phải tự chạy lại.
- Người chơi nhập chuỗi toàn khoảng trắng, chữ cái, số `0` hoặc số âm vào `Farm ID nhận quà`: nếu rỗng hoàn toàn thì lưu rỗng; nếu có ký tự không hợp lệ thì giữ giá trị hợp lệ trước đó và tránh lưu chuỗi rác.
- Người chơi chỉ bật riêng các tùy chọn phụ thuộc nhóm tài nguyên (như tự mua rìu/cuốc/Daily Shipment) trong khi tắt chặt gỗ và đào đá: nút `Bật` vẫn cho phép khởi động theo yêu cầu, nhưng bot không tự ý chặt gỗ/đào đá khi các nhóm đó đang tắt.
- `Barnyard Rouse` khi `Barn` có vật nuôi đang thức nhưng toàn bộ gà trong `Hen House` đang ngủ: kỹ năng không bị kẹt chờ vật nuôi ở `Barn` vì bot chỉ tự chăm sóc `Hen House`.
- Vật phẩm bổ trợ đặt trong nhà hoặc tầng nội thất đang chờ xây xong (thời điểm sẵn sàng ở tương lai) hoặc đã bị tiêu hao: không được tính là đang có hiệu lực.
- `Aging Rack` có nhiều loài cá đòi hỏi lượng `Salt` khác nhau (kèm `Ager` và `Surfer Hair`), hoặc có nhiều khe cùng chín một lúc khi thu trực tiếp: chỉ gửi lệnh khi đủ `Salt` thực tế và xác nhận thu sạch các khe đã chín.
- `Saltwort Seed` đã kết thúc sự kiện (cửa hàng không còn hàng) nhưng người chơi vẫn còn hạt trong kho: vẫn trồng được số hạt còn lại nhưng không cố mở cửa hàng mua thêm.
- Tới mốc 07:00 (UTC+7) đúng lúc đang chặt dở hàng cây gỗ, đang chọn vật phẩm hoặc đang chờ xác nhận thao tác trên đảo: tự làm mới trang phải đợi xong hẳn mới thực thi.
- Nạp lại cấu hình đã lưu hoặc nhập tệp sao lưu JSON từ phiên bản `v1.5.54`: toàn bộ tùy chọn cũ giữ nguyên, không phát sinh lỗi và không mất dữ liệu.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Khi tính năng tự cào muối đang bật và người chơi có `Salt Rake` hoặc có `Ascended Idol` hợp lệ đang đặt, điều kiện kích hoạt `Salt Surge` PHẢI chờ cào hết các điểm muối đang sẵn sàng trước khi cho phép kích hoạt.
- **FR-002**: Khi tính năng tự chăm gà đang bật, điều kiện kích hoạt `Barnyard Rouse` PHẢI chờ chăm xong gà đang thức (không bị ốm) trong `Hen House` trước khi cho phép kích hoạt, và KHÔNG bị chặn bởi vật nuôi đang thức ở `Barn`.
- **FR-003**: Khi tính năng tự chăm hoa đang bật kèm ít nhất một tùy chọn tự trồng hoa hoặc tự thu hoạch hoa, điều kiện kích hoạt `Petal Blessed` PHẢI chờ thu hoạch và trồng kín các luống hoa đang trống hoặc đã nở trước khi cho phép kích hoạt.
- **FR-004**: Khi trang trò chơi tải lên, hệ thống PHẢI đọc lại trạng thái phiên chạy đã lưu trước đó: nếu người dùng đã chủ động tắt thì giữ trạng thái `Đang tắt.` và không tự khởi động; chỉ tự khởi động khi trạng thái trước đó đang chạy hoặc ở lần sử dụng đầu tiên (chưa có trạng thái lưu), đồng thời vẫn giữ khả năng tự khởi động lại sau làm mới định kỳ 07:00 (UTC+7) và tự phục hồi watchdog.
- **FR-005**: Khi lưu cấu hình `Farm ID nhận quà`, hệ thống PHẢI cho phép lưu giá trị rỗng khi người dùng xóa trắng ô nhập; chấp nhận và lưu giá trị đã bỏ khoảng trắng hai đầu khi là số nguyên dương an toàn; giữ nguyên giá trị hợp lệ trước đó khi người dùng nhập chuỗi không hợp lệ.
- **FR-006**: Khi người dùng bấm nút `Bật`, hệ thống PHẢI công nhận phiên cấu hình hợp lệ nếu bật ít nhất một nhóm tự động hoặc bất kỳ tùy chọn nào trong danh sách: tự mua rìu, tự mua cuốc, Daily Shipment, tự bổ sung rìu, `Auto Daily Reward`, tự nhận hộp quà/Airdrop, tự nhận quà chờ, tự gửi quà, tự nhận & làm mới `Big Orange / Big Apple / Big Banana` (cùng các tùy chọn hiện có).
- **FR-007**: Hệ thống PHẢI đồng bộ đèn báo trạng thái hoạt động của các tab: tab `Bạn bè` PHẢI tính thêm tùy chọn tự nhận quà chờ, và tab `Cài đặt` PHẢI tính thêm các tùy chọn tự động đặt trong tab đó (`Auto Daily Reward`, tự nhận hộp quà/Airdrop, tự nhận & làm mới `Big Orange / Big Apple / Big Banana`).
- **FR-008**: Hệ thống PHẢI cung cấp cơ chế kiểm tra vật phẩm bổ trợ thống nhất trên tất cả các bề mặt đặt (đảo chính, trong nhà và các tầng nội thất), chỉ công nhận vật phẩm có tọa độ đặt hợp lệ, đã hoàn tất xây dựng tại thời điểm kiểm tra và chưa bị tiêu hao; cơ chế này PHẢI được áp dụng cho `Ascended Idol`, `Foreman Beaver`, `Apprentice Beaver`, `Big Orange`, `Big Apple`, `Big Banana` và các điểm kiểm tra vật phẩm bổ trợ tương ứng trong hệ thống.
- **FR-009**: Cơ chế tự làm mới trang định kỳ lúc 07:00 (UTC+7) PHẢI kiểm tra toàn bộ các tác vụ đang hoạt động (bao gồm mọi tác vụ công trình, mua công cụ/hạt giống, giao đơn, nhận thưởng ngày, hộp quà, quà bạn bè, trái cây khổng lồ, Power Skills, lưu trò chơi, hàng chặt gỗ đang dở, mục tiêu đã chuẩn bị, chọn vật phẩm và thao tác đang chờ xác nhận) và hoãn làm mới sang chu kỳ kiểm tra tiếp theo nếu bất kỳ tác vụ nào đang hoạt động.
- **FR-010**: Luồng đánh thức thú cưng ở chế độ giao diện cũ PHẢI dừng ngay và không thực thi (đồng thời xóa trạng thái chờ đánh thức nếu có) khi tính năng Pet House hoặc tùy chọn đánh thức thú cưng đang tắt.
- **FR-011**: Khi bot dừng hoạt động, hệ thống PHẢI đặt lại bộ đếm lỗi liên tiếp của vòng lặp chính và bộ đếm thất bại nhận quà bạn bè về `0`.
- **FR-012**: Chu kỳ dọn dẹp bộ nhớ tạm định kỳ PHẢI bao gồm danh sách hộp quà/Airdrop tạm bỏ qua để tự động giải phóng các mục đã hết hạn.
- **FR-013**: Khi trò chơi cung cấp kênh gửi thao tác trực tiếp, hệ thống PHẢI ưu tiên xử lý `Aging Rack` (bắt đầu ủ cá, thu cá đã ủ) và `Spice Rack` (bắt đầu tinh chế `Refined Salt` hoặc công thức theo đơn giao hàng, thu thành phẩm gia vị) bằng thao tác trực tiếp, xác nhận hoàn tất theo thay đổi trạng thái thực tế của `Aging Shed`, trừ đúng số lượt còn lại trên các ô hạn mức người dùng sau khi xác nhận, giữ nguyên tích hợp đơn giao hàng và tạm hoãn mục lỗi.
- **FR-014**: Trước khi gửi thao tác ủ cá trực tiếp, hệ thống PHẢI kiểm tra đủ nguyên liệu thực tế (tính cả lượng `Salt` theo loài cá, hệ số kỹ năng `Ager` và giảm muối từ `Surfer Hair`) và xử lý an toàn trường hợp thao tác trực tiếp bị từ chối (tạm hoãn ngay mục bị lỗi, cập nhật giới hạn khe nếu đầy khe, không treo chờ hết giờ); khi không có kênh gửi trực tiếp, hệ thống PHẢI tự động sử dụng luồng mở hộp thoại làm dự phòng.
- **FR-015**: Hệ thống PHẢI ghi nhận thời gian sinh trưởng cơ bản 12 giờ (`43200` giây) cho `Saltwort` và 24 giờ (`86400` giây) cho `Crystal Leaf` để không rơi về mốc mặc định 60 giây khi ô đất thiếu thời lượng gốc.
- **FR-016**: Hệ thống PHẢI ghi nhận giá bán cho Betty của `Crystal Leaf` là `50` xu (đồng bộ với `Saltwort`).
- **FR-017**: Hệ thống PHẢI ghi nhận quy tắc hạt giống cho `Saltwort Seed` (giá `10` xu, trồng trên `Crop Plot`, không mua tự động khi cửa hàng hết tồn kho sự kiện) và `Crystal Leaf Seed` (giá `10` xu, trồng trên `Crop Plot`, tồn kho chuẩn theo sự kiện), đồng thời hiển thị và cho phép người chơi chọn trồng hai loại hạt này khi người chơi đang sở hữu hạt trong kho hoặc hạt đang mở bán.
- **FR-018**: Hệ thống PHẢI hỗ trợ tạo bản dựng chạy được trên môi trường kiểm thử cục bộ `http://localhost:3000/*` song song với `https://sunflower-land.com/*`, đồng thời giữ bản phát hành tiêu chuẩn chỉ kích hoạt trên `https://sunflower-land.com/*` để tránh ảnh hưởng ứng dụng cục bộ khác của người dùng cuối.
- **FR-019**: Mọi sửa đổi PHẢI giữ nguyên 100% tính năng CAPTCHA hiện có (không chỉnh sửa hành vi hay cấu hình CAPTCHA), không bổ sung module trò chơi mới ngoài phạm vi đã nêu, và giữ nguyên toàn bộ thông báo giao diện/nhật ký bằng tiếng Việt có dấu kết hợp tên vật phẩm/công trình/kỹ năng gốc tiếng Anh của trò chơi.
- **FR-020**: Mọi cấu hình người dùng và tệp sao lưu JSON tạo từ `v1.5.54` PHẢI nạp lại và khôi phục hoàn chỉnh mà không phát sinh lỗi hay mất tùy chọn.

### Key Entities

- **Trạng thái phiên chạy (Run State)**: Ghi nhớ người dùng đang chủ động bật hay đã tắt bot để quyết định hành vi tự khởi động sau khi tải lại trang.
- **Thiết lập người dùng & Sao lưu (User Settings & Backup)**: Tập hợp trạng thái bật/tắt tính năng, hạn mức sản xuất (`Aging Rack`, `Refined Salt`) và `Farm ID nhận quà` (chấp nhận rỗng hoặc số nguyên dương an toàn).
- **Vật phẩm bổ trợ đã đặt (Placed Collectible)**: Bản ghi vật phẩm đặt trên đảo chính, trong nhà hoặc tầng nội thất kèm tọa độ, mốc thời gian hoàn thiện và cờ đã tiêu hao.
- **Tác vụ Aging Shed (Aging & Spice Job)**: Yêu cầu thu hoạch hoặc khởi tạo mẻ mới trên `Aging Rack` và `Spice Rack`, gắn với hạn mức người dùng, yêu cầu đơn giao hàng và mốc tạm hoãn khi thiếu nguyên liệu hoặc đầy khe.
- **Cây trồng sự kiện (Event Crop & Seed)**: Dữ liệu thời gian sinh trưởng, giá bán Betty và quy tắc hiển thị/trồng/mua của `Saltwort` (`Saltwort Seed`) và `Crystal Leaf` (`Crystal Leaf Seed`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% các tình huống đánh giá điều kiện chờ của `Salt Surge`, `Barnyard Rouse` và `Petal Blessed` hoạt động đúng khi tính năng tương ứng đang bật, và `Barnyard Rouse` đạt 0 trường hợp bị kẹt chờ vật nuôi ngoài `Hen House`.
- **SC-002**: 100% trường hợp người chơi tắt bot thủ công rồi tải lại trang giữ nguyên trạng thái tắt; 100% trường hợp tải lại do tự làm mới 07:00 (UTC+7) hoặc tự phục hồi watchdog vẫn tự khởi động lại bình thường.
- **SC-003**: 100% trường hợp người chơi xóa trắng `Farm ID nhận quà` lưu thành công giá trị rỗng và giữ nguyên rỗng sau khi tải lại trang.
- **SC-004**: 100% tính năng trong danh sách bổ sung của nút `Bật` cho phép khởi động bot mà không báo lỗi thiếu tính năng, và 100% đèn báo trạng thái tab `Bạn bè` và `Cài đặt` phản ánh đúng trạng thái bật/tắt hiện hành.
- **SC-005**: `Saltwort` (12 giờ) và `Crystal Leaf` (24 giờ) đạt 0 trường hợp báo chín nhầm ở mốc 60 giây khi thiếu thời lượng gốc; 100% vật phẩm bổ trợ hợp lệ đặt trong nhà hoặc nội thất được nhận diện đúng và 100% vật phẩm chưa xây xong hoặc đã tiêu hao bị loại trừ.
- **SC-006**: Cơ chế tự làm mới 07:00 đạt 0 lần cắt ngang khi có bất kỳ tác vụ nào đang chạy; 100% thao tác `Aging Rack` và `Spice Rack` ở chế độ gửi trực tiếp hoàn tất không cần mở hộp thoại, trừ đúng hạn mức sau xác nhận trạng thái và tạm hoãn ngay khi bị từ chối thay vì chờ hết giờ.
- **SC-007**: 100% cấu hình và bản sao lưu từ `v1.5.54` nạp lại không lỗi và không mất tùy chọn, 0 thay đổi đối với hành vi CAPTCHA, và 100% bộ kiểm thử hồi quy tự động hiện có lẫn mới bổ sung đều vượt qua.

## Assumptions

- Phạm vi đợt cập nhật này chỉ tập trung sửa lỗi và ổn định các chức năng đã có sẵn trên nền `v1.5.54`; không thêm module trò chơi mới (như Iron/Gold/Oil/Lava, Barn/Pigpen, Greenhouse hay Power Skills mới) và không can thiệp bất kỳ phần nào của cơ chế CAPTCHA.
- Mã nguồn phát triển tuân theo kiến trúc mô-đun và quy trình đóng gói kèm kiểm thử tự động của dự án (chi tiết kỹ thuật sẽ được xác định ở giai đoạn lập kế hoạch).
- Đối với yêu cầu hỗ trợ `http://localhost:3000/*`, mặc định cung cấp thông qua chế độ đóng gói kiểm thử cục bộ để bản phát hành tiêu chuẩn tuân thủ nguyên tắc chỉ kích hoạt trên `https://sunflower-land.com/*` và không chèn giao diện nhầm vào các ứng dụng web cục bộ khác của người dùng cuối; nếu người dùng muốn đưa trực tiếp vào bản phát hành tiêu chuẩn thì có thể xác nhận điều chỉnh trước khi lập kế hoạch.
- Các tùy chọn phụ thuộc nhóm tài nguyên (tự mua rìu, tự mua cuốc, Daily Shipment, tự bổ sung rìu) vẫn được chấp nhận khi bấm nút `Bật` theo đúng yêu cầu của người dùng, nhưng vẫn giữ nguyên hành vi chỉ thực thi khi nhóm tài nguyên tương ứng được bật để tránh tự ý chặt gỗ hoặc đào đá ngoài ý muốn.
