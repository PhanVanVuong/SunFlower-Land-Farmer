# Feature Specification: Tự Động Nhận Hộp Quà & Airdrop

**Feature Branch**: `003-auto-claim-reward-box`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "Khi gặp hộp quà tự bấm nhận — bao gồm tự phát hiện và nhận hộp quà/Airdrop rơi trực tiếp trên bản đồ nông trại (mở popup rồi bấm Claim, nhận hết lần lượt và bỏ qua Airdrop số lượng âm) và tự bấm trọn luồng popup hộp quà/rương thưởng bật lên giữa chừng (Tap to open -> chờ hiệu ứng mở -> Claim / Tap to collect -> đóng popup), kèm checkbox bật/tắt riêng trên panel (mặc định bật)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tự động nhận Hộp quà / Airdrop rơi trên bản đồ nông trại (Priority: P1)

Khi người chơi đang treo bot trên nông trại chính và có một hoặc nhiều hộp quà/Airdrop xuất hiện trên bản đồ đảo (rương kho báu rơi trên đất), bot tự động phát hiện, lần lượt mở từng hộp quà khi đang rảnh, bấm nút nhận thưởng trên hộp thoại và đóng sạch hộp thoại để tiếp tục chu kỳ farm mà không cần người chơi thao tác thủ công.

**Why this priority**: Đây là tình huống chính khiến người chơi bỏ lỡ phần thưởng sự kiện/hệ thống khi treo máy dài hạn vì hộp quà rơi trên đất không tự mở thành popup nếu không bấm vào.

**Independent Test**: Có thể kiểm thử độc lập bằng cách giả lập trạng thái nông trại có 1 hoặc nhiều hộp quà trên bản đồ (bao gồm cả hộp quà hợp lệ và hộp quà có số lượng âm), kích hoạt chu kỳ kiểm tra khi bot rảnh và xác nhận bot mở lần lượt các hộp hợp lệ, bấm nhận, bỏ qua hộp âm và quay về trạng thái rảnh.

**Acceptance Scenarios**:

1. **Given** bot đang chạy trên nông trại chính, đang rảnh (không có tác vụ, hộp thoại chặn hoặc CAPTCHA) và tùy chọn tự nhận hộp quà đang bật, **When** trên bản đồ có một hộp quà Airdrop hợp lệ, **Then** bot tự mở hộp thoại nhận thưởng của hộp quà đó, bấm nút nhận (`Claim`), chờ game xác nhận hộp quà đã được thu nhận và quay lại chu kỳ farm bình thường.
2. **Given** trên bản đồ có nhiều hộp quà Airdrop hợp lệ cùng lúc, **When** bot hoàn tất nhận hộp quà đầu tiên, **Then** sau một khoảng nghỉ ngắn tự nhiên, bot tự động chuyển sang nhận lần lượt các hộp quà hợp lệ còn lại cho đến khi hết.
3. **Given** trên bản đồ có một Airdrop có vật phẩm số lượng âm (chỉnh sửa/thu hồi) nằm cùng hoặc riêng lẻ, **When** bot quét danh sách hộp quà trên đảo, **Then** bot bỏ qua Airdrop số lượng âm đó và chỉ xử lý các hộp quà hợp lệ khác.
4. **Given** hộp quà đang mở nhưng bị CAPTCHA xen ngang hoặc game phản hồi chậm vượt quá ngưỡng chờ an toàn, **When** CAPTCHA xuất hiện hoặc hết thời gian chờ, **Then** bot tạm dừng đồng hồ chờ khi có CAPTCHA; nếu hết hạn mà không có CAPTCHA thì bot đóng sạch hộp thoại, ghi nhận lỗi và áp dụng giãn cách tạm thời thay vì treo vô hạn.

---

### User Story 2 - Tự bấm trọn luồng popup hộp quà / rương thưởng bật giữa chừng (Priority: P1)

Khi người chơi đang treo máy và game bất ngờ bật lên hộp thoại rương thưởng hoặc hộp quà (chẳng hạn rương rơi khi thu hoạch, hộp thưởng từ sự kiện, hoặc hộp quà hệ thống không có tọa độ), bot tự động xử lý trọn vẹn từ bước mở rương (`Tap to open`), kiên nhẫn chờ hiệu ứng mở rương hoàn tất, bấm nhận thưởng (`Claim` / `Tap to collect` / `Continue`), đến khi hộp thoại đóng hoàn toàn để quay lại farm.

**Why this priority**: Nếu bot không nhận diện đúng giai đoạn hiệu ứng mở rương hoặc tiêu đề hộp thoại nhận thưởng mới, bot có thể đóng nhầm hộp thoại trước khi kịp nhận hoặc bị kẹt dừng toàn bộ quá trình farm.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng lần lượt các trạng thái hộp thoại: (a) màn hình chờ mở rương `Tap to open`, (b) màn hình hiệu ứng mở rương chưa hiện `Tap to collect`, (c) màn hình đã lộ phần thưởng có `Tap to collect`, và (d) hộp thoại nhận thưởng có nút `Claim` với tiêu đề tùy chỉnh hoặc nằm chồng lên hộp thoại khác.

**Acceptance Scenarios**:

1. **Given** bot đang chạy và tùy chọn tự nhận hộp quà đang bật, **When** game hiển thị hộp thoại rương thưởng ở trạng thái `Tap to open`, **Then** bot tự bấm mở rương và chuyển sang trạng thái chờ hiệu ứng hoàn tất.
2. **Given** rương thưởng đang chạy hiệu ứng mở (đã mất chữ `Tap to open` nhưng chưa hiện `Tap to collect`, kể cả khi tiêu đề là tên rương như Bronze/Silver/Gold/Basic Box thay vì `Daily Reward`), **When** bot kiểm tra hộp thoại trong lúc chờ, **Then** bot giữ nguyên trạng thái chờ hiệu ứng thay vì đóng nhầm hộp thoại.
3. **Given** hiệu ứng mở rương đã hoàn tất và xuất hiện `Tap to collect`, **When** bot kiểm tra hộp thoại, **Then** bot tự bấm thu thưởng cho đến khi hộp thoại đóng sạch.
4. **Given** game hiển thị hộp thoại nhận thưởng có nút `Claim` (kể cả khi tiêu đề không phải `Reward Discovered` hoặc nằm chồng trên hộp thoại khác), **When** bot kiểm tra hộp thoại trên cùng, **Then** bot ưu tiên bấm nút `Claim` thay vì bấm `Close` hay bấm ra ngoài để đóng hộp thoại.

---

### User Story 3 - Bật/tắt tùy chọn Tự nhận hộp quà & Airdrop trên bảng điều khiển (Priority: P2)

Người chơi có thể chủ động bật hoặc tắt toàn bộ tính năng tự nhận hộp quà (cả rương rơi trên bản đồ lẫn popup hộp thưởng bất chợt) thông qua một nút gạt/checkbox riêng trên bảng điều khiển, với trạng thái mặc định là bật và được lưu bền vững qua các lần tải lại trang.

**Why this priority**: Giúp người chơi kiểm soát được việc muốn tự tay mở các hộp quà quan trọng hay để bot mở tự động mà không làm ảnh hưởng đến các tính năng độc lập khác.

**Independent Test**: Có thể kiểm thử độc lập bằng cách bật/tắt tùy chọn trên bảng điều khiển, tải lại cấu hình để kiểm tra khả năng lưu giữ, và xác nhận khi tắt thì bot không tự mở Airdrop trên bản đồ và không tự bấm popup hộp thưởng bất chợt, trong khi các tính năng độc lập khác đang bật (như Daily Reward hoặc Player Gifts) vẫn hoạt động bình thường.

**Acceptance Scenarios**:

1. **Given** người chơi mở bảng điều khiển lần đầu hoặc chưa từng tùy chỉnh mục này, **When** kiểm tra mục "Tự nhận hộp quà / Airdrop", **Then** tùy chọn hiển thị ở trạng thái bật mặc định.
2. **Given** người chơi bỏ chọn "Tự nhận hộp quà / Airdrop" và tải lại trang, **When** bảng điều khiển khởi tạo lại, **Then** trạng thái tắt được khôi phục chính xác và hỗ trợ đầy đủ trong sao lưu/khôi phục cấu hình.
3. **Given** tùy chọn "Tự nhận hộp quà / Airdrop" đang tắt, **When** có Airdrop trên bản đồ hoặc popup rương thưởng bất chợt (`Tap to open` / hộp thoại `Claim` / `Tap to collect`) xuất hiện, **Then** bot không tự động bấm mở hay nhận các hộp quà đó.
4. **Given** tùy chọn "Tự nhận hộp quà / Airdrop" đang tắt nhưng tùy chọn Daily Reward hoặc Player Gifts đang bật, **When** bot đang thực hiện tác vụ Daily Reward hoặc nhận quà bạn bè, **Then** hộp thoại tương ứng của các tác vụ đó vẫn được xử lý trọn vẹn không bị chặn.

---

### Edge Cases

- **Nhiều hộp quà liên tiếp**: Hộp quà thứ nhất mở xong có thể kích hoạt ngay một hộp thoại phụ (ví dụ hướng dẫn hoặc hộp thưởng kế tiếp); bot phải chờ hộp thoại phụ xử lý hoặc đóng sạch rồi mới mở hộp quà tiếp theo.
- **Đang bận hoặc rời nông trại chính**: Nếu bot đang ở màn hình đi thăm đảo khác, đang ở trong chuồng gà/công trình, đang lưu game (`autosaving`), hoặc đang bận tác vụ khác, bot không được chen ngang mở hộp quà trên bản đồ.
- **Hộp quà không có tọa độ (tự bật popup)**: Các Airdrop không nằm trên đất mà tự hiện dưới dạng popup phải được xử lý thông qua luồng nhận popup mà không tạo vòng lặp mở lại từ bản đồ.
- **Thất bại lặp lại hoặc không phản hồi**: Nếu việc mở hộp quà trên bản đồ thất bại 3 lần liên tiếp, bot tạm giãn cách (5 phút) rồi mới thử lại; nếu bấm trên cùng một popup 3 lần mà game không phản hồi, bot dừng bấm lặp và hiển thị thông báo tiếng Việt rõ ràng cho người chơi.
- **Mất mạng hoặc gặp CAPTCHA**: Khi mất kết nối hoặc có hộp thoại CAPTCHA đang mở, bot tuyệt đối không bấm mở hộp quà mới và đóng băng bộ đếm thời gian chờ của tác vụ đang dở.
- **Dừng bot đột ngột**: Khi người chơi bấm Dừng, mọi trạng thái tác vụ nhận hộp quà đang chạy phải được dọn sạch để lần bật lại bắt đầu ở trạng thái sạch sẽ.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI cung cấp tùy chọn bật/tắt riêng trên bảng điều khiển mang nhãn tiếng Việt rõ ràng cho chức năng "Tự nhận hộp quà / Airdrop", mặc định bật, tự động lưu và tương thích ngược với cấu hình sao lưu hiện có.
- **FR-002**: Khi tùy chọn được bật và bot đang rảnh trên nông trại chính (không bận tác vụ khác, không đang lưu game, không bị chặn bởi hộp thoại hoặc CAPTCHA, không ở chế độ đi thăm đảo), hệ thống PHẢI tự động phát hiện các hộp quà/Airdrop có vị trí trên bản đồ nông trại.
- **FR-003**: Hệ thống PHẢI bỏ qua mọi Airdrop có chứa số lượng vật phẩm nhỏ hơn 0 và chỉ xếp hàng xử lý các Airdrop hợp lệ.
- **FR-004**: Đối với mỗi Airdrop hợp lệ trên bản đồ, hệ thống PHẢI mở hộp thoại nhận thưởng tương ứng (hỗ trợ cả giao diện bản đồ mới lẫn bản đồ truyền thống), bấm nút nhận (`Claim`), chờ xác nhận hộp quà đã được thu nhận từ trạng thái game, và đóng sạch hộp thoại trước khi kết thúc.
- **FR-005**: Khi có nhiều Airdrop hợp lệ trên bản đồ, hệ thống PHẢI tự động nhận lần lượt từng hộp với khoảng nghỉ ngắn có dao động tự nhiên giữa các hộp cho đến khi nhận hết.
- **FR-006**: Khi gặp popup hộp quà hoặc rương thưởng bật lên giữa chừng và tùy chọn đang bật, hệ thống PHẢI tự động xử lý trọn luồng: bấm mở (`Tap to open`), giữ chờ trong giai đoạn hiệu ứng mở rương chưa hiện nút thu thưởng (không đóng nhầm modal), bấm thu thưởng (`Tap to collect` / `Claim` / `Continue`), và để hộp thoại đóng hoàn toàn.
- **FR-007**: Hệ thống PHẢI nhận diện đúng hộp thoại nhận thưởng có nút `Claim` kể cả khi tiêu đề là nhãn tùy chỉnh (không cố định chỉ là `Reward Discovered`) và xử lý chính xác hộp thoại nằm trên cùng khi có nhiều hộp thoại chồng lớp.
- **FR-008**: Khi tùy chọn "Tự nhận hộp quà / Airdrop" bị tắt, hệ thống PHẢI ngừng tự động bấm Airdrop trên bản đồ và ngừng tự mở/nhận các popup hộp thưởng bất chợt, đồng thời KHÔNG làm gián đoạn luồng nhận thưởng của các tính năng độc lập khác đang bật (như Daily Reward hay Player Gifts).
- **FR-009**: Hệ thống PHẢI áp dụng giới hạn thời gian chờ cho mỗi lượt mở hộp quà trên bản đồ, đóng băng bộ đếm khi gặp CAPTCHA, tự đóng hộp thoại sạch khi quá hạn, tạm bỏ qua/giãn cách 5 phút sau 3 lần thất bại liên tiếp, và dọn sạch toàn bộ trạng thái khi người chơi dừng bot.
- **FR-010**: Mọi thông báo trạng thái và nhật ký thao tác liên quan đến nhận hộp quà/Airdrop PHẢI hiển thị bằng tiếng Việt có dấu rõ ràng, giữ nguyên tên tiếng Anh gốc của vật phẩm và nút thao tác trong game.

### Key Entities

- **Map Airdrop (Hộp quà trên bản đồ)**: Phần thưởng rơi trực tiếp trên đảo nông trại, có định danh duy nhất, tọa độ vị trí trên bản đồ và danh sách phần thưởng (vật phẩm, tiền, kinh nghiệm, VIP...); được phân loại hợp lệ nếu không chứa số lượng vật phẩm âm.
- **Reward Box Popup (Hộp thoại rương thưởng / quà tặng)**: Cửa sổ bật lên giữa chừng với các giai đoạn trạng thái tuần tự: chờ mở (`Tap to open`), đang chạy hiệu ứng mở, sẵn sàng thu thưởng (`Tap to collect` hoặc `Claim` / `Continue`), và đã đóng.
- **Reward Box Task State (Trạng thái tác vụ nhận hộp quà)**: Trạng thái điều phối một lượt nhận hộp quà trên bản đồ gồm định danh hộp đang xử lý, bước hiện tại, mốc thời gian bắt đầu, số lần thất bại liên tiếp và mốc thời gian giãn cách kế tiếp.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% hộp quà Airdrop hợp lệ rơi trên bản đồ nông trại được tự động mở và nhận thưởng hoàn chỉnh mà không cần tương tác thủ công khi bot đang chạy và tùy chọn đang bật.
- **SC-002**: 100% Airdrop có vật phẩm số lượng âm được bỏ qua an toàn, không bị bấm nhận nhầm.
- **SC-003**: 100% kịch bản rương thưởng bật giữa chừng (bao gồm giai đoạn `Tap to open`, giai đoạn chạy hiệu ứng mở và giai đoạn `Tap to collect` / `Claim`) hoàn tất nhận thưởng mà không bị đóng nhầm hộp thoại giữa chừng hoặc kẹt chờ vô hạn.
- **SC-004**: Khi tắt tùy chọn "Tự nhận hộp quà / Airdrop", 0 thao tác tự mở Airdrop trên bản đồ hoặc tự nhận popup hộp thưởng bất chợt được thực hiện, trong khi 100% luồng Daily Reward và Player Gifts đang bật vẫn hoạt động bình thường.
- **SC-005**: Trong trường hợp hộp quà không phản hồi hoặc quá hạn, bot tự phục hồi về chu kỳ farm bình thường trong vòng không quá 25 giây mà không treo phiên chạy.

## Assumptions

- Tính năng chỉ xử lý hộp quà/Airdrop xuất hiện trên nông trại chính và các popup hộp thưởng bật lên trong lúc bot đang chạy; không bao gồm việc tự đi sang Plaza mở Bud Box hay tự vào rương đồ (Inventory) để chủ động mở các rương đang cất giữ sẵn.
- Khoảng nghỉ tự nhiên giữa hai hộp quà Airdrop liên tiếp trên bản đồ mặc định khoảng 1,5–3 giây (có dao động ngẫu nhiên) để tránh gửi thao tác dồn dập.
- Nếu game yêu cầu xác nhận hoặc hiển thị CAPTCHA trong lúc mở hộp quà, quy trình xử lý CAPTCHA hiện có của bot được ưu tiên tuyệt đối.
- Các bản sao lưu cấu hình cũ chưa có khóa cài đặt cho tính năng mới sẽ mặc định bật tùy chọn "Tự nhận hộp quà / Airdrop" khi khôi phục.
