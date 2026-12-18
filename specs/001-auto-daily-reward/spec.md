# Feature Specification: Tự Động Nhận Daily Reward & Hộp Thưởng v3.1.6

**Feature Branch**: `001-auto-daily-reward`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "Phạm vi: Chủ động tự nhận Daily Reward mỗi ngày (kể cả khi treo bot qua 00:00 UTC) + cập nhật luồng xử lý popup hộp thưởng mới của v3.1.6 (DailyRewardBox & InventoryBox). Cơ chế DOM: Đọc dailyRewards.chest.collectedAt + level Bumpkin (≥ level 3) từ gameState theo đúng logic isDailyRewardReady của game. Khi đủ điều kiện và bot đang rảnh (không có dialog/task/saving): mở LetterBox (openPhaserModal(nodes, "letterBox"), fallback DOM mailbox nếu ở map cũ) → chuyển sang tab Daily Gift → bấm nút Claim. Sau khi bấm Claim, game tự đóng LetterBox và mở DailyRewardBox (<BoxOpening> với <OpeningCanvas>): bot chờ hiệu ứng mở xong đến khi hiện Tap to collect rồi bấm thu thưởng. Sửa lỗi popup v3.1.6 trong src/core/dialogs.js: Chờ đúng giai đoạn animation của DailyRewardBox (khi chỉ mới hiện tiêu đề Daily Reward + <canvas>, chưa có Tap to collect) mà không đóng nhầm modal. Khi DailyRewardClaim mở nhưng hôm nay đã nhận rồi (Return tomorrow / Come back tomorrow, không có nút Claim): tự đóng modal thay vì đứng chờ nút Claim mãi mãi. Cập nhật tryOpenRewardBox cho InventoryBox mới (không còn <img> rương trước khi mở, chuyển sang <canvas className="pointer-events-none"> trong container cursor-pointer). Cấu hình UI & Timing: Thêm checkbox riêng Auto Daily Reward trên panel (mặc định bật), lưu trong settings giống các mục khác. Qua mốc 00:00 UTC: chờ jitter ngẫu nhiên 15–60 giây rồi mới mở nhận thưởng; có cooldown/backoff nếu thất bại lặp lại."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Chủ động tự nhận Daily Reward mỗi ngày (Priority: P1)

Người chơi treo bot nhiều giờ hoặc liên tục qua mốc reset ngày mới (00:00 UTC) muốn bot tự kiểm tra điều kiện nhận Daily Reward từ trạng thái game, mở hộp thư (LetterBox), chuyển sang tab Daily Gift, bấm Claim và thu hộp thưởng mà không cần tải lại trang hay thao tác thủ công.

**Why this priority**: Đây là giá trị cốt lõi của tính năng — đảm bảo người chơi không bị đứt chuỗi ngày (streak) khi treo bot xuyên ngày mà không có mặt trước màn hình.

**Independent Test**: Có thể kiểm thử độc lập bằng cách chạy bot ở trạng thái đủ điều kiện nhận Daily Reward (level Bumpkin ≥ 3, chưa nhận trong ngày UTC hiện tại, bot đang rảnh) và xác nhận bot tự mở LetterBox → chọn tab Daily Gift → bấm Claim → chờ hộp thưởng mở xong → bấm Tap to collect và quay lại farm bình thường.

**Acceptance Scenarios**:

1. **Given** tùy chọn **Auto Daily Reward** đang bật, người chơi đã đạt tối thiểu level 3, chưa nhận Daily Reward trong ngày UTC hiện tại, và bot đang rảnh trên đảo (không có hộp thoại chặn, không có tác vụ công trình đang mở, không đang lưu game), **When** vòng lặp chính kiểm tra điều kiện nhận thưởng, **Then** bot mở hộp thư (LetterBox), chuyển sang tab Daily Gift, bấm nút Claim, chờ hiệu ứng hộp thưởng kết thúc rồi bấm Tap to collect để hoàn tất nhận thưởng.
2. **Given** bot đang chạy liên tục trước mốc 00:00 UTC và đã nhận thưởng của ngày hôm trước, **When** thời gian bước sang ngày UTC mới, **Then** bot chờ một khoảng trễ ngẫu nhiên từ 15 đến 60 giây sau 00:00 UTC rồi mới kích hoạt quy trình mở LetterBox và nhận thưởng cho ngày mới.
3. **Given** người chơi có Bumpkin dưới level 3 hoặc đã nhận Daily Reward trong ngày UTC hiện tại, **When** bot chạy trên đảo, **Then** bot không tự mở LetterBox để nhận thưởng.
4. **Given** bot gặp sự cố không hoàn tất được bước mở hộp thư hoặc nhận thưởng trong một lần thử, **When** thất bại lặp lại tối đa 3 lần liên tiếp, **Then** bot tạm dừng thử lại theo cơ chế giãn cách (cooldown/backoff), ghi thông báo tiếng Việt rõ ràng và không lặp vô hạn làm kẹt vòng farm chính.

---

### User Story 2 - Xử lý chính xác luồng popup DailyRewardBox & InventoryBox mới của v3.1.6 (Priority: P1)

Khi game mở hộp thưởng theo cơ chế mới của bản cập nhật v3.1.6 (một hộp duy nhất cho Daily Reward tự mở sau độ trễ ngắn và hộp thưởng trong túi đồ có bước chạm mở trước khi chạm thu), bot phải nhận diện đúng từng giai đoạn mà không đóng nhầm trong lúc đang chạy hoạt ảnh hay bị kẹt khi hộp thoại đã nhận thưởng từ trước.

**Why this priority**: Nếu popup hộp thưởng v3.1.6 bị đóng sớm hoặc bị kẹt vô hạn, người chơi có thể mất lượt mở hộp hoặc bot dừng hoàn toàn toàn bộ hoạt động farm.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mở trực tiếp từng trạng thái hộp thoại (Daily Reward đang chạy hoạt ảnh, Daily Reward đã hiện Tap to collect, Daily Reward đã nhận rồi trong ngày, và hộp thưởng túi đồ ở bước Tap to open rồi Tap to collect) và xác nhận bot thực hiện đúng hành động tương ứng.

**Acceptance Scenarios**:

1. **Given** hộp thoại Daily Reward đang ở giai đoạn chạy hoạt ảnh mở hộp (chỉ hiển thị tiêu đề Daily Reward và khung hình hộp, chưa hiển thị Tap to collect), **When** bot kiểm tra hộp thoại đang chờ, **Then** bot giữ nguyên hộp thoại và chờ cho đến khi dòng Tap to collect xuất hiện, không đóng nhầm bằng thao tác bấm ra ngoài hay nút đóng.
2. **Given** hộp thoại Daily Reward hoặc hộp thưởng túi đồ đã hiện xong phần thưởng kèm dòng Tap to collect, **When** bot xử lý hộp thoại, **Then** bot bấm vào vùng tương tác hợp lệ của hộp thưởng để thu phần thưởng và đóng hộp thoại.
3. **Given** hộp thoại hộp thưởng túi đồ đang ở trạng thái chờ mở (hiển thị Tap to open, không còn ảnh rương truyền thống trước khi mở), **When** bot xử lý hộp thoại, **Then** bot bấm vào vùng tương tác của hộp để kích hoạt mở thưởng, chờ hoạt ảnh kết thúc rồi tiếp tục bước Tap to collect.
4. **Given** màn hình Daily Reward đang mở nhưng hôm nay người chơi đã nhận thưởng rồi (hiển thị thông báo quay lại vào ngày mai và đồng hồ đếm ngược, không có nút Claim), **When** bot xử lý hộp thoại, **Then** bot nhận diện trạng thái đã nhận và đóng hộp thoại an toàn thay vì chờ nút Claim vô thời hạn.

---

### User Story 3 - Cấu hình bật/tắt Auto Daily Reward độc lập trên bảng điều khiển (Priority: P2)

Người chơi có thể bật hoặc tắt tính năng tự động nhận Daily Reward mỗi ngày bằng một tùy chọn riêng biệt trên bảng điều khiển, độc lập với tùy chọn tự đóng hộp thoại chung, và trạng thái này được lưu bền vững giữa các phiên làm việc.

**Why this priority**: Cho phép người chơi chủ động kiểm soát hành vi tự mở hộp thư nhận thưởng (ví dụ tắt tạm khi muốn tự tay mở hộp cuối tuần) mà không làm tắt khả năng tự xử lý các hộp thoại khác.

**Independent Test**: Có thể kiểm thử độc lập bằng cách bật/tắt tùy chọn trên panel, tải lại trang hoặc xuất/nhập cấu hình sao lưu và kiểm tra trạng thái tùy chọn được giữ đúng cũng như hành vi tự mở LetterBox tuân theo trạng thái đó.

**Acceptance Scenarios**:

1. **Given** người chơi mở bảng điều khiển lần đầu (chưa có cài đặt cũ cho tính năng này), **When** bảng điều khiển khởi tạo, **Then** tùy chọn **Auto Daily Reward** hiển thị rõ ràng trên panel và được bật sẵn theo mặc định.
2. **Given** người chơi tắt tùy chọn **Auto Daily Reward** trong khi tùy chọn tự đóng hộp thoại vẫn đang bật, **When** đến ngày UTC mới và Daily Reward đã sẵn sàng, **Then** bot không chủ động mở LetterBox để nhận thưởng.
3. **Given** người chơi thay đổi trạng thái **Auto Daily Reward** rồi tải lại trang hoặc sao lưu/khôi phục cấu hình, **When** bot khởi động lại, **Then** trạng thái đã chọn được khôi phục chính xác và không làm hỏng bản sao lưu cấu hình cũ.

---

### Edge Cases

- **CAPTCHA hoặc hộp thoại lỗi xuất hiện giữa chừng**: Nếu CAPTCHA hoặc thông báo mất kết nối xuất hiện trong lúc đang mở LetterBox hoặc chờ hộp thưởng, bot phải tạm dừng quy trình Daily Reward, đóng băng bộ đếm quá hạn và nhường ưu tiên xử lý CAPTCHA/lỗi kết nối trước.
- **Đang lưu game hoặc đang thực hiện tác vụ khác**: Bot không mở LetterBox khi đang lưu game, đang mở công trình khác hoặc đang ở ngoài bản đồ đảo chính (ví dụ đang đi thăm đảo khác).
- **Daily Reward chứa kèm Reward Box bên trong**: Sau khi bấm Claim, hộp Daily Reward tự mở kèm hộp thưởng bên trong và chỉ yêu cầu một bước Tap to collect sau khi hiện đủ danh sách quà; nếu vẫn còn hộp thưởng khác trong túi đồ phát sinh sau đó, bot tiếp tục xử lý nối tiếp theo luồng Tap to open → Tap to collect.
- **Người chơi tắt hoạt ảnh trong game**: Khi hoạt ảnh bị tắt, dòng Tap to collect xuất hiện gần như ngay lập tức; bot vẫn thu thưởng bình thường không bị bỏ lỡ.
- **Bấm không phản hồi sau nhiều lần**: Nếu thao tác bấm Claim, Tap to open hoặc Tap to collect không có phản hồi sau tối đa 3 lần thử cách nhau đủ thời gian chờ, bot dừng bấm lặp và hiển thị trạng thái tiếng Việt hướng dẫn người dùng kiểm tra thủ công.
- **Dừng bot giữa chừng**: Khi người dùng bấm dừng bot trong lúc quy trình nhận Daily Reward đang chạy dở, mọi trạng thái tạm và bộ đếm chờ của quy trình phải được dọn sạch.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI xác định tính sẵn sàng của Daily Reward từ trạng thái game hiện hành dựa trên hai điều kiện: Bumpkin đã đạt tối thiểu level 3 (có tính cấp độ thăng hoa/ascension) và ngày UTC của lần nhận gần nhất khác với ngày UTC hiện tại (hoặc chưa từng nhận).
- **FR-002**: Hệ thống PHẢI cung cấp tùy chọn bật/tắt **Auto Daily Reward** riêng biệt trên bảng điều khiển, mặc định bật, độc lập với tùy chọn tự đóng hộp thoại, và lưu bền vững cùng cấu hình người dùng (tương thích ngược với các bản sao lưu cấu hình trước đó).
- **FR-003**: Khi **Auto Daily Reward** đang bật, Daily Reward đã sẵn sàng và bot đang ở trạng thái rảnh trên đảo chính (không bị chặn bởi hộp thoại khác, không đang lưu game, không có tác vụ công trình đang chạy), hệ thống PHẢI tự động thực hiện chuỗi thao tác giao diện: mở LetterBox → chọn tab Daily Gift → bấm nút Claim.
- **FR-004**: Quy trình mở LetterBox PHẢI hoạt động được trên cả giao diện đảo hiện đại lẫn giao diện hộp thư truyền thống khi khả dụng, và tuân theo vòng đời tác vụ có kiểm tra trạng thái, giới hạn thời gian chờ và tự dọn dẹp khi dừng bot.
- **FR-005**: Khi bot chạy liên tục vượt qua mốc reset 00:00 UTC, hệ thống PHẢI áp dụng khoảng chờ ngẫu nhiên từ 15 đến 60 giây trước khi mở LetterBox nhận thưởng; nếu khởi động bot khi đã quá cửa sổ trễ này trong ngày mới, bot được phép nhận ngay ở nhịp rảnh hợp lệ đầu tiên.
- **FR-006**: Khi quy trình tự nhận Daily Reward gặp lỗi hoặc hết thời gian chờ, hệ thống PHẢI áp dụng cơ chế giãn cách thử lại (backoff) và dừng thử sau tối đa 3 lần thất bại liên tiếp trong cùng chu kỳ để tránh lặp mở/đóng hộp thư vô hạn, kèm thông báo tiếng Việt trên nhật ký/trạng thái.
- **FR-007**: Khi hộp thoại Daily Reward đang chạy hoạt ảnh mở hộp (có tiêu đề Daily Reward nhưng chưa xuất hiện nút Claim hay dòng Tap to collect), hệ thống PHẢI chờ hoàn tất hoạt ảnh và TUYỆT ĐỐI KHÔNG đóng nhầm hộp thoại.
- **FR-008**: Khi hộp thoại Daily Reward hoặc hộp thưởng túi đồ hiển thị dòng Tap to collect, hệ thống PHẢI bấm vào vùng tương tác hợp lệ của hộp thưởng để thu phần thưởng, giữ giới hạn giãn cách giữa các lần bấm và tối đa 3 lần thử nếu không có phản hồi.
- **FR-009**: Khi hộp thoại hộp thưởng túi đồ hiển thị dòng Tap to open theo giao diện mới (không còn ảnh rương truyền thống trước khi mở), hệ thống PHẢI nhận diện và bấm được vùng tương tác mở hộp mà không phụ thuộc vào phần tử ảnh rương cũ.
- **FR-010**: Khi hộp thoại Daily Reward đang mở nhưng trạng thái thể hiện hôm nay đã nhận thưởng rồi (hiển thị thông báo quay lại vào ngày mai / đồng hồ đếm ngược và không có nút Claim), hệ thống PHẢI nhận diện đúng và đóng hộp thoại an toàn thay vì chờ nút Claim vô hạn.
- **FR-011**: Toàn bộ nhãn điều khiển, thông báo trạng thái và nhật ký hoạt động của tính năng PHẢI sử dụng tiếng Việt có dấu rõ ràng (giữ nguyên các thuật ngữ tiếng Anh của game như Daily Reward, LetterBox, Daily Gift, Claim, Tap to open, Tap to collect).

### Key Entities

- **Daily Reward Eligibility State**: Đại diện cho trạng thái đủ điều kiện nhận thưởng ngày hiện tại của người chơi, gồm cấp độ Bumpkin (kèm cấp thăng hoa), thời điểm nhận thưởng gần nhất theo ngày UTC, và ngày UTC hiện tại.
- **Daily Reward Claim Task**: Đại diện cho phiên tự động nhận thưởng đang diễn ra qua giao diện, theo dõi giai đoạn hiện tại (mở hộp thư → chuyển tab Daily Gift → bấm Claim → chờ xác nhận/hoàn tất), thời điểm bắt đầu, số lần thất bại và mốc giãn cách thử lại tiếp theo.
- **Reward Box Dialog State**: Đại diện cho trạng thái hộp thoại hộp thưởng đang hiển thị trên màn hình (chờ mở Tap to open, đang chạy hoạt ảnh mở hộp, sẵn sàng thu Tap to collect, hoặc đã nhận rồi trong ngày) cùng lịch sử số lần bấm để chống bấm lặp.
- **Auto Daily Reward Setting**: Tùy chọn bật/tắt do người dùng cấu hình (mặc định bật), được lưu trữ bền vững và hỗ trợ sao lưu/khôi phục.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% phiên treo bot đủ điều kiện (level ≥ 3, Auto Daily Reward bật) vượt qua mốc 00:00 UTC tự động hoàn tất nhận Daily Reward trong vòng tối đa 90 giây sau thời điểm reset (bao gồm 15–60 giây trễ ngẫu nhiên và thời gian mở/thu hộp) mà không cần can thiệp thủ công.
- **SC-002**: 0 trường hợp đóng nhầm hộp thoại Daily Reward trong lúc đang chạy hoạt ảnh mở hộp hoặc kẹt vô hạn khi hộp thoại Daily Reward hiển thị trạng thái đã nhận thưởng trong ngày.
- **SC-003**: 100% kịch bản hộp thưởng mới của v3.1.6 (Daily Reward một hộp tự mở → Tap to collect, và hộp thưởng túi đồ Tap to open → Tap to collect) được xử lý hoàn tất trong tối đa 3 lần thử cho mỗi bước.
- **SC-004**: Khi tắt tùy chọn **Auto Daily Reward**, 0 lần mở LetterBox chủ động xảy ra trong suốt phiên chạy, trong khi trạng thái cấu hình được giữ nguyên 100% sau khi tải lại trang hoặc khôi phục từ bản sao lưu.
- **SC-005**: Khi xảy ra lỗi kéo dài hoặc hộp thoại không phản hồi, bot tự dừng thử lại sau tối đa 3 lần trong cùng chu kỳ và quay lại nhịp farm bình thường trong vòng dưới 30 giây mà không khóa cứng toàn bộ bot.

## Assumptions

- Ngôn ngữ hiển thị trong game của người dùng là tiếng Anh (các nhãn chuẩn của game: `Daily Reward`, `Daily Gift`, `Claim`, `Tap to open`, `Tap to collect`, `Come back tomorrow` / `Return tomorrow`), nhất quán với các bộ nhận diện hộp thoại hiện có của bot.
- Mốc reset Daily Reward của Sunflower Land luôn tính theo ngày UTC (`00:00 UTC`), và đồng hồ máy khách khớp tương đối với thời gian thực.
- Khi bấm `Claim` trong tab `Daily Gift` của LetterBox ở bản v3.1.6, game tự đóng LetterBox và tự bật hộp thoại `DailyRewardBox`; bot chỉ cần chờ `Tap to collect` và bấm thu.
- Cơ chế thử lại giãn cách (backoff) sau 3 lần thất bại liên tiếp sử dụng mốc chờ mặc định 5 phút trước khi cho phép kiểm tra lại trong ngày, tránh làm phiền người chơi hoặc gửi thao tác liên tục.
- Người chơi đang ở đảo của chính mình (không ở chế độ đi thăm đảo người khác) khi thực hiện nhận Daily Reward.
