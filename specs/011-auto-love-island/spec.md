# Feature Specification: Tự Động Chơi Love Island & Mở Hộp Thưởng Ngay Khi Gặp

**Feature Branch**: `011-auto-love-island`  
**Created**: 2026-12-30  
**Status**: Draft  
**Input**: User description: "Tự động canh lịch mở đảo Love Island, bay sang đảo chơi thật cả 2 trò chơi hằng ngày (ưu tiên Love Boulder đập 1 hit / 300ms hoặc Love Kraken trước, sau đó Lover's Push hoặc Love Buttons), tự đổi sang máy chủ đông nhất hoặc đông thứ hai khi phòng vắng, mở hộp thưởng ngay khi gặp không cần về nông trại, giới hạn 5 phút mỗi lượt và thử lại sau 5 phút nếu chưa xong, tự quay về nông trại khi hoàn thành."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tự động vào Love Island và hoàn thành trò chơi cộng đồng hằng ngày (Love Boulder / Love Kraken) (Priority: P1)

Người chơi bật tính năng Tự động Love Island để khi đến khung giờ mở đảo, hệ thống tự nhận biết đảo đang mở và còn phần thưởng chưa nhận trong ngày UTC. Khi nông trại đang rảnh (không dở dang tác vụ khác, không có hộp thoại chặn hay CAPTCHA, không đang lưu tiến trình), hệ thống tự di chuyển sang Love Island, đóng hộp thoại hướng dẫn mở đầu và ưu tiên tham gia trò chơi cộng đồng của ngày UTC đó: đập đá liên tục ở nhịp 1 cú đập mỗi 300 ms trong ngày `Love Boulder`, hoặc câu và kéo đúng vùng mục tiêu trong ngày `Love Kraken`, sau đó nhận thưởng ngay khi cộng đồng hoàn thành.

**Why this priority**: Trò chơi cộng đồng (`Love Boulder` / `Love Kraken`) có thời gian tham gia nhanh nhất và chỉ cần ghi nhận đóng góp hợp lệ trước khi đá vỡ hoặc bắt xong sinh vật biển để nhận thưởng hộp quà hoặc xu. Làm trò này trước trong mỗi lượt 5 phút giúp tối đa hóa khả năng mang thưởng về ngay cả khi thời gian ở đảo có hạn.

**Independent Test**: Có thể kiểm thử độc lập bằng cách kích hoạt khung giờ mở Love Island vào ngày `Love Boulder` hoặc `Love Kraken` khi người chơi chưa nhận thưởng ngày UTC đó; xác nhận hệ thống chờ nông trại rảnh, tự vào đảo, đóng hộp thoại hướng dẫn, thực hiện nhịp đập 1 cú / 300 ms (hoặc kéo cần đúng mục tiêu), nhận thưởng thành công và ghi nhận đã hoàn thành trò chơi cộng đồng hôm nay.

**Acceptance Scenarios**:

1. **Given** công tắc "Tự động Love Island" đang bật, khung giờ mở Love Island đang hoạt động, người chơi chưa nhận thưởng trò chơi cộng đồng của ngày UTC hiện tại và nông trại đang rảnh, **When** hệ thống kiểm tra lịch trình, **Then** hệ thống tự di chuyển sang Love Island và tự đóng hộp thoại hướng dẫn mở đầu nếu hộp thoại đó xuất hiện.
2. **Given** nhân vật đang ở Love Island vào ngày `Love Boulder` (Thứ 2, Thứ 4, Thứ 5 hoặc Thứ 7 theo UTC) và chưa nhận thưởng hôm nay, **When** tảng đá đang nguyên vẹn, **Then** nhân vật di chuyển vào tầm đập và đập liên tục với nhịp 1 cú đập mỗi 300 ms cho tới khi đá vỡ, rồi bấm nhận thưởng ngay trong cửa sổ 5 giây trước khi đá mới xuất hiện.
3. **Given** nhân vật đang ở Love Island vào ngày `Love Kraken` (Chủ nhật, Thứ 3 hoặc Thứ 6 theo UTC) và chưa nhận thưởng hôm nay, **When** đợt câu đang diễn ra, **Then** nhân vật bắt đầu câu tại bờ cầu tàu, canh đúng thời điểm vùng mục tiêu để ghi nhận ít nhất 1 lượt kéo thành công và nhận thưởng khi đợt câu hoàn tất.
4. **Given** nông trại đang bận thực hiện một tác vụ khác, đang lưu dữ liệu hoặc đang có hộp thoại chặn/CAPTCHA, **When** khung giờ mở Love Island bắt đầu, **Then** hệ thống không cắt ngang nông trại mà chỉ di chuyển sang Love Island sau khi nông trại đã rảnh hoàn toàn.

---

### User Story 2 - Hoàn thành câu đố trung tâm hằng ngày (Lover's Push / Love Buttons) và quay về nông trại (Priority: P1)

Sau khi đã nhận xong thưởng trò chơi cộng đồng của ngày UTC (hoặc ngay lập tức nếu trò chơi cộng đồng đã được nhận trước đó trong ngày), hệ thống tiếp tục chơi câu đố trung tâm của ngày UTC đó (`Lover's Push` hoặc `Love Buttons`) trong cùng lượt 5 phút để nhận `1 Bronze Love Box`. Khi cả 2 trò chơi của ngày UTC đều đã nhận xong, hệ thống tự quay về nông trại ngay lập tức và không vào lại Love Island trong phần còn lại của ngày UTC đó. Nếu hết 5 phút mà vẫn chưa hoàn thành đủ cả 2 trò, hệ thống quay về nông trại tiếp tục công việc và chờ đủ 5 phút trước khi vào thử lại (nếu đảo vẫn còn mở).

**Why this priority**: Câu đố trung tâm là nguồn chắc chắn mang lại `1 Bronze Love Box` mỗi ngày UTC. Kết hợp cùng cơ chế giới hạn 5 phút/lượt và thoát sớm ngay khi hoàn thành giúp người chơi nhận trọn 2 phần thưởng hằng ngày mà không bỏ bê nông trại.

**Independent Test**: Có thể kiểm thử độc lập bằng cách đưa nhân vật vào Love Island vào ngày `Lover's Push` hoặc `Love Buttons` khi trò chơi cộng đồng đã hoàn thành; xác nhận nhân vật tham gia đẩy đá cùng nhóm (hoặc đứng giữ nút trống gần nhất), nhận được `Bronze Love Box`, tự động quay về nông trại ngay sau khi xong cả 2 trò, và không quay lại đảo nữa cho tới ngày UTC tiếp theo.

**Acceptance Scenarios**:

1. **Given** nhân vật đang ở Love Island vào ngày `Lover's Push` và đã hoàn thành (hoặc đã nhận từ trước) trò chơi cộng đồng hôm nay, **When** câu đố đẩy đá đang hoạt động, **Then** nhân vật chọn tảng đá chưa vào đích đang có nhiều người cùng đẩy nhất (hoặc tảng gần nhất chưa vào đích), áp sát đúng phía và đẩy cùng nhóm cho tới khi hoàn tất để nhận `1 Bronze Love Box`.
2. **Given** nhân vật đang ở Love Island vào ngày `Love Buttons` và đã hoàn thành (hoặc đã nhận từ trước) trò chơi cộng đồng hôm nay, **When** đợt nút bấm đang hoạt động, **Then** nhân vật chọn nút chưa có người đứng gần nhất, di chuyển đến và đứng giữ cho tới khi cả phòng kích hoạt đủ toàn bộ nút để nhận `1 Bronze Love Box`.
3. **Given** cả trò chơi cộng đồng và câu đố trung tâm của ngày UTC hiện tại đều đã được nhận thưởng, **When** hệ thống kiểm tra trạng thái lượt chơi, **Then** hệ thống tự quay về nông trại ngay lập tức và không quay lại Love Island nữa cho đến khi sang ngày UTC mới.
4. **Given** nhân vật đã ở trên Love Island đủ 5 phút mà vẫn còn ít nhất 1 trò chưa nhận xong thưởng, **When** bộ đếm thời gian đạt ngưỡng 5 phút, **Then** hệ thống tự quay về nông trại cày bình thường và chỉ thử vào lại Love Island sau khi chờ đủ 5 phút nghỉ (với điều kiện khung giờ đảo vẫn đang mở).

---

### User Story 3 - Tự động đổi sang máy chủ đông người khi phòng vắng (Priority: P2)

Khi ở trên Love Island nhưng phòng chơi hiện tại quá ít người không đủ điều kiện hoàn thành trò đang chơi (ví dụ ít hơn 5 người cho `Lover's Push`, ít hơn 15 người cho `Love Buttons`, hoặc phòng quá vắng không có tiến triển cho `Love Boulder` / `Love Kraken`), hệ thống tự kiểm tra danh sách các máy chủ nhiều người chơi khả dụng và chuyển sang máy chủ có số lượng người chơi cao nhất nhưng chưa đầy (dưới 125 người). Nếu máy chủ đông nhất đã đầy, trùng với máy chủ hiện tại hoặc đã được thử trong lượt này, hệ thống chọn máy chủ đông thứ hai chưa đầy và không nhảy qua lại vòng lặp giữa các máy chủ đã thử.

**Why this priority**: Các trò chơi trên Love Island mang tính cộng tác đông người; nếu bị xếp vào phòng vắng thì dù chờ đủ 5 phút cũng khó hoàn thành. Tự động chuyển sang máy chủ đông nhất hoặc đông thứ hai chưa đầy làm tăng mạnh tỷ lệ lấy trọn cả 2 phần thưởng ngay trong lượt đầu.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng danh sách máy chủ nhiều người chơi với các mức dân số khác nhau (bao gồm máy chủ đầy 125 người, máy chủ hiện tại vắng, máy chủ đông nhất và đông thứ hai); xác nhận hệ thống chọn đúng máy chủ mục tiêu, không chọn máy chủ đầy, và không nhảy lặp lại máy chủ đã thử trong cùng một lượt.

**Acceptance Scenarios**:

1. **Given** nhân vật đang chơi `Lover's Push` trong phòng có ít hơn 5 người (hoặc `Love Buttons` trong phòng có ít hơn 15 người), **When** hệ thống kiểm tra danh sách máy chủ khả dụng và thấy máy chủ đông nhất chưa đầy (< 125 người) khác với máy chủ hiện tại, **Then** hệ thống tự động chuyển sang máy chủ đông nhất đó và ghi nhận máy chủ cũ vào danh sách đã thử của lượt.
2. **Given** máy chủ đông nhất đang đầy (≥ 125 người), trùng máy chủ hiện tại hoặc đã nằm trong danh sách đã thử của lượt, **When** hệ thống tìm máy chủ để chuyển, **Then** hệ thống chọn máy chủ đông thứ hai chưa đầy và chưa thử trong lượt.
3. **Given** cả máy chủ đông nhất và đông thứ hai đều đã thử hoặc không còn máy chủ khả dụng nào đông hơn phòng hiện tại, **When** hệ thống đánh giá lại điều kiện đổi máy chủ, **Then** hệ thống giữ nguyên máy chủ hiện tại mà không nhảy qua lại vòng lặp, tiếp tục chờ cho tới khi xong trò hoặc hết giới hạn 5 phút.

---

### User Story 4 - Tự động mở hộp thưởng ngay khi nhận được (Priority: P2)

Ngay khi người chơi nhận được `Bronze Love Box` hoặc `Bronze Food Box` (từ phần thưởng Love Island ngay khi vẫn đang trên đảo, hoặc khi hộp thưởng xuất hiện ở bất kỳ thời điểm nào), hệ thống tự động mở hộp và nhận toàn bộ phần thưởng bên trong ngay lập tức mà không cần chờ quay về nông trại. Quá trình mở chờ đúng nhịp xác nhận từ máy chủ và hiệu ứng mở hộp để không thao tác trùng lặp hoặc bỏ sót vật phẩm.

**Why this priority**: Người dùng muốn nhận thẳng giá trị phần thưởng (xu, vật phẩm, `Love Charm`, thức ăn...) ngay khi hộp vừa rơi ra, tránh tồn đọng hộp chưa mở hoặc hộp thoại mở thưởng chặn quá trình chơi tiếp trên đảo hay làm việc trên nông trại.

**Independent Test**: Có thể kiểm thử độc lập khi trong kho hoặc trên màn hình xuất hiện `Bronze Love Box` hoặc `Bronze Food Box` ngay tại Love Island hoặc tại nông trại; xác nhận hệ thống tự thực hiện mở hộp, chờ xác nhận phần thưởng hoàn tất rồi thu nhận đầy đủ mà không bấm trùng hoặc kẹt hộp thoại.

**Acceptance Scenarios**:

1. **Given** người chơi vừa nhận được `Bronze Love Box` hoặc `Bronze Food Box` ngay khi đang ở Love Island, **When** hệ thống phát hiện hộp thưởng vừa xuất hiện, **Then** hệ thống tự mở hộp và hoàn tất xác nhận nhận phần thưởng ngay tại chỗ mà không cần đợi quay về nông trại.
2. **Given** hộp thoại mở hộp thưởng xuất hiện trên màn hình (ở Love Island hoặc tại nông trại), **When** hộp đang ở trạng thái chờ mở hoặc đang chạy hiệu ứng chờ xác nhận, **Then** hệ thống mở đúng một lần, chờ hiển thị kết quả phần thưởng rồi bấm thu nhận gọn gàng mà không đóng nhầm hộp thoại giữa chừng.
3. **Given** một trò chơi cộng đồng (`Love Boulder` / `Love Kraken`) trả thưởng bằng xu (250 hoặc 500 coins) thay vì hộp thưởng, **When** phần thưởng được xác nhận, **Then** hệ thống ghi nhận hoàn thành trò chơi bình thường và không chờ mở hộp thưởng.

---

### User Story 5 - Công tắc điều khiển trên bảng Cài đặt, bảo vệ phiên & tương thích cấu hình (Priority: P3)

Người chơi có thể bật hoặc tắt tính năng thông qua công tắc riêng **"Tự động Love Island"** đặt trong tab **Cài đặt** (nằm cạnh tùy chọn nhận thưởng hằng ngày và tự nhận hộp quà). Trạng thái công tắc được lưu bền vững cùng cấu hình người dùng, tương thích với tệp sao lưu/khôi phục hiện có, cho phép nhấn **Bật** ngay cả khi người chơi chỉ bật riêng tính năng này và cập nhật đèn báo xanh của tab Cài đặt. Trong suốt phiên trên Love Island, hệ thống tạm dừng an toàn khi có CAPTCHA, không bị cơ chế tự tải lại trang định kỳ cắt ngang và dọn sạch toàn bộ trạng thái khi người dùng bấm **Tắt**.

**Why this priority**: Đảm bảo tính năng hòa nhập đồng nhất với bảng điều khiển hiện hữu, không phá vỡ cấu hình đã lưu của người dùng cũ và giữ an toàn tuyệt đối cho phiên treo dài.

**Independent Test**: Có thể kiểm thử độc lập bằng cách bật/tắt công tắc "Tự động Love Island" trên tab Cài đặt, xuất/nhập bản sao lưu cấu hình, bấm **Bật** khi chỉ bật riêng tính năng này, kiểm tra đèn báo tab, mô phỏng lịch tự tải lại trang định kỳ và CAPTCHA khi đang chạy phiên Love Island, sau đó bấm **Tắt** để xác nhận toàn bộ trạng thái tạm được giải phóng.

**Acceptance Scenarios**:

1. **Given** người dùng mở tab **Cài đặt**, **When** chỉ bật riêng công tắc "Tự động Love Island" (các tính năng nông trại khác đều tắt) rồi bấm **Bật**, **Then** hệ thống chấp nhận khởi chạy bình thường, hiển thị đèn báo xanh trên tab Cài đặt và lưu lại trạng thái công tắc sau khi tải lại trang.
2. **Given** người dùng nhập lại một tệp sao lưu cấu hình từ phiên bản trước chưa có mục "Tự động Love Island", **When** quá trình khôi phục hoàn tất, **Then** toàn bộ cài đặt cũ được giữ nguyên không lỗi và công tắc "Tự động Love Island" nhận giá trị mặc định an toàn (tắt).
3. **Given** nhân vật đang ở trên Love Island trong phiên tự động và đến giờ tự tải lại trang định kỳ, **When** hệ thống kiểm tra điều kiện tải lại trang, **Then** lượt tải lại được hoãn lại cho đến khi phiên Love Island kết thúc và nhân vật quay về nông trại.
4. **Given** nhân vật đang ở trên Love Island và xuất hiện CAPTCHA hoặc người dùng bấm **Tắt**, **When** sự kiện xảy ra, **Then** với CAPTCHA hệ thống tạm dừng thao tác và đóng băng bộ đếm 5 phút cho đến khi CAPTCHA xử lý xong; với nút **Tắt** hệ thống hủy ngay phiên Love Island và dọn sạch toàn bộ trạng thái tạm.

---

### Edge Cases

- **Khung giờ mở đảo kết thúc giữa chừng**: Nếu thời gian hiện tại vượt quá thời điểm đóng đảo trong lúc nhân vật đang chơi trên Love Island, hệ thống lập tức kết thúc lượt chơi và quay về nông trại an toàn.
- **Tất cả máy chủ đều đầy hoặc đều vắng**: Khi không có máy chủ nào dưới 125 người hoặc mọi máy chủ ứng viên trong top 1–2 đều đã thử trong lượt, hệ thống ngừng đổi máy chủ để tránh vòng lặp nhảy phòng liên tục; tiếp tục ở lại đến hết 5 phút rồi quay về nông trại và thử lại sau 5 phút.
- **Mất kết nối phòng chơi hoặc xuất hiện hộp thoại lỗi**: Hệ thống dừng lượt hiện tại một cách an toàn, nhường quyền cho cơ chế khôi phục lỗi/kết nối sẵn có thay vì kẹt vô hạn.
- **Lỡ cửa sổ nhận thưởng 5 giây của `Love Boulder`**: Nếu đá vỡ nhưng cửa sổ 5 giây trôi qua trước khi kịp bấm nhận thưởng, hệ thống kiểm tra trạng thái nhận thưởng ngày UTC thấy chưa có, tiếp tục tham gia đợt đá mới nếu vẫn còn thời gian trong giới hạn 5 phút của lượt.
- **Đã nhận trước 1 trong 2 trò**: Nếu người chơi đã tự làm hoặc đã nhận xong 1 trò từ lượt trước trong cùng ngày UTC, lượt tiếp theo chỉ chơi đúng trò còn thiếu rồi quay về nông trại ngay khi hoàn thành.
- **Chuyển ngày qua mốc 00:00 UTC khi đảo đang mở**: Hệ thống đối chiếu lịch sử nhận thưởng theo ngày UTC hiện tại, tự nhận diện ngày mới và trò chơi xoay vòng mới của ngày đó.
- **Cơ chế chơi `Love Boulder` / `Love Kraken` trả xu thay vì hộp thưởng**: Không coi là lỗi thiếu hộp; ghi nhận trò chơi cộng đồng đã hoàn thành và chuyển ngay sang câu đố trung tâm (hoặc về nông trại nếu câu đố trung tâm cũng đã xong).
- **CAPTCHA xuất hiện giữa lượt 5 phút**: Bộ đếm thời gian 5 phút phải được đóng băng trong suốt thời gian chờ CAPTCHA để không làm hết giờ oan sau khi CAPTCHA được giải xong.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI đọc lịch mở Love Island và danh sách các phần thưởng đã nhận trong ngày UTC hiện tại để xác định chính xác đảo có đang mở và còn trò chơi nào chưa nhận thưởng hay không.
- **FR-002**: Hệ thống CHỈ ĐƯỢC rời nông trại sang Love Island khi công tắc "Tự động Love Island" đang bật, đảo đang trong khung giờ mở, còn ít nhất 1 trò chơi của ngày UTC chưa nhận thưởng, không đang trong thời gian nghỉ giữa các lượt, và nông trại đang hoàn toàn rảnh (không có tác vụ khác đang chạy, không đang lưu tiến trình, không có hộp thoại chặn hoặc CAPTCHA).
- **FR-003**: Khi đủ điều kiện vào đảo, hệ thống PHẢI tự động di chuyển sang Love Island và tự đóng hộp thoại hướng dẫn mở đầu nếu hộp thoại đó xuất hiện.
- **FR-004**: Trong mỗi lượt ở trên Love Island, hệ thống PHẢI ưu tiên thực hiện trò chơi cộng đồng của ngày UTC (`Love Boulder` hoặc `Love Kraken`) trước; khi trò chơi cộng đồng đã hoàn thành (hoặc đã nhận từ trước trong ngày UTC), hệ thống PHẢI chuyển ngay sang thực hiện câu đố trung tâm của ngày UTC (`Lover's Push` hoặc `Love Buttons`) trong cùng lượt đó.
- **FR-005**: Vào ngày `Love Boulder` (Thứ 2, Thứ 4, Thứ 5, Thứ 7 UTC), nhân vật PHẢI di chuyển vào tầm đập đá, đập liên tục với nhịp 1 cú đập mỗi 300 ms cho tới khi đá vỡ, và chủ động bấm nhận thưởng ngay trong cửa sổ 5 giây trước khi đợt đá mới xuất hiện.
- **FR-006**: Vào ngày `Love Kraken` (Chủ nhật, Thứ 3, Thứ 6 UTC), nhân vật PHẢI bắt đầu câu tại bờ cầu tàu, canh đúng vùng mục tiêu để thực hiện lượt kéo hợp lệ cho tới khi ghi nhận ít nhất 1 lượt kéo thành công, và hoàn tất nhận thưởng khi cộng đồng bắt xong.
- **FR-007**: Vào ngày `Lover's Push`, nhân vật PHẢI chọn tảng đá chưa vào đích ưu tiên theo hướng đang có nhiều người cùng đẩy nhất (hoặc tảng chưa vào đích gần nhất), áp sát đúng phía và đẩy cùng nhóm để ghi nhận đóng góp cho tới khi giải xong toàn bộ câu đố.
- **FR-008**: Vào ngày `Love Buttons`, nhân vật PHẢI chọn nút chưa có người đứng gần nhất, di chuyển tới và đứng giữ nút đó cho tới khi toàn bộ 25 nút trong phòng được kích hoạt và phần thưởng được trao.
- **FR-009**: Khi phòng chơi hiện tại trên Love Island quá vắng không đủ người để giải trò đang chơi (dưới 5 người cho `Lover's Push`, dưới 15 người cho `Love Buttons`, hoặc phòng quá vắng không tiến triển cho `Love Boulder` / `Love Kraken`), hệ thống PHẢI tự động chọn máy chủ có lượng người chơi đông nhất nhưng chưa đầy (dưới 125 người); nếu máy chủ đông nhất đã đầy, trùng máy chủ hiện tại hoặc đã thử trong lượt này thì PHẢI chọn máy chủ đông thứ hai chưa đầy và chưa thử, đồng thời lưu danh sách máy chủ đã thử trong lượt để tránh nhảy lặp vòng.
- **FR-010**: Hệ thống PHẢI áp dụng giới hạn thời gian tối đa 5 phút cho mỗi lượt ở trên Love Island; PHẢI tự động quay về nông trại ngay lập tức khi cả 2 trò chơi trong ngày UTC đều đã nhận thưởng, hoặc khi hết 5 phút, hoặc khi khung giờ mở đảo kết thúc.
- **FR-011**: Khi kết thúc lượt về nông trại mà vẫn còn trò chơi chưa nhận thưởng trong ngày UTC, hệ thống PHẢI áp dụng thời gian nghỉ 5 phút trước khi vào thử lại Love Island (nếu đảo vẫn còn mở); khi cả 2 trò chơi trong ngày UTC đã nhận xong, hệ thống KHÔNG ĐƯỢC vào lại Love Island trong phần còn lại của ngày UTC đó.
- **FR-012**: Ngay khi nhận được `Bronze Love Box` hoặc `Bronze Food Box` (kể cả khi vẫn đang trên Love Island), hệ thống PHẢI tự động mở hộp và chờ xác nhận thu nhận đủ phần thưởng bên trong mà không cần đợi quay về nông trại, đồng thời giữ tương thích với luồng tự mở hộp thưởng khi hộp thoại mở thưởng hiện trên màn hình.
- **FR-013**: Bảng điều khiển PHẢI cung cấp công tắc riêng **"Tự động Love Island"** trong tab **Cài đặt** (nằm cạnh tùy chọn nhận thưởng hằng ngày và tự nhận hộp quà), mặc định tắt, lưu trạng thái bền vững và tương thích ngược hoàn toàn với tính năng Sao lưu / Khôi phục cấu hình cũ.
- **FR-014**: Nút **Bật** PHẢI cho phép khởi chạy khi người dùng chỉ bật riêng "Tự động Love Island", và đèn báo trạng thái xanh trên tab **Cài đặt** PHẢI phản ánh trạng thái bật/tắt của công tắc này.
- **FR-015**: Trong suốt phiên Love Island, hệ thống PHẢI tạm dừng thao tác và đóng băng bộ đếm 5 phút khi gặp CAPTCHA, PHẢI hoãn cơ chế tự tải lại trang định kỳ để không cắt ngang giữa chừng, và PHẢI dọn sạch toàn bộ trạng thái phiên khi người dùng bấm **Tắt**.
- **FR-016**: Hệ thống PHẢI ghi nhật ký hoạt động rõ ràng bằng tiếng Việt có dấu (giữ nguyên tên tiếng Anh của trò chơi và hộp thưởng) tại các mốc chính: phát hiện đảo mở & di chuyển vào đảo, đổi máy chủ (ghi rõ tên máy chủ và lý do), tham gia từng trò chơi, nhận thưởng, mở hộp thưởng, và quay về nông trại (hoàn thành / hết 5 phút / đảo đóng).

### Key Entities

- **Lịch mở Love Island**: Danh sách các khung thời gian bắt đầu và kết thúc mà đảo Love Island mở cửa cho phép người chơi di chuyển tới.
- **Lịch sử nhận thưởng ngày UTC**: Tập hợp các lần nhận thưởng đã ghi nhận trong ngày UTC hiện tại, phân biệt theo từng trò chơi (`Love Boulder`, `Love Kraken`, `Lover's Push`, `Love Buttons`) để xác định trò nào đã xong và trò nào còn thiếu.
- **Phiên Love Island**: Trạng thái một lượt vào đảo, bao gồm thời điểm bắt đầu lượt (tối đa 5 phút, đóng băng khi có CAPTCHA), trò chơi mục tiêu hiện tại, danh sách máy chủ đã thử trong lượt, trạng thái đóng góp của nhân vật và thời điểm được phép thử lại tiếp theo (sau 5 phút nghỉ nếu chưa xong).
- **Máy chủ phòng chơi nhiều người**: Một máy chủ trong danh sách khả dụng có tên/định danh và số lượng người chơi hiện tại so với sức chứa tối đa 125 người.
- **Hộp thưởng Love Island**: Vật phẩm hộp quà nhận được (`Bronze Love Box`, `Bronze Food Box`) có trạng thái chưa mở, đang chờ xác nhận phần thưởng từ máy chủ, hoặc đã thu nhận hoàn tất.
- **Cấu hình Tự động Love Island**: Tùy chọn bật/tắt của người dùng trong tab Cài đặt, được lưu trữ bền vững và đi kèm trong dữ liệu sao lưu/khôi phục.

### Out of Scope

- Không tự động mua vật phẩm hoặc hộp thưởng trong cửa hàng Love Island bằng `Love Charm`.
- Không tự động chơi trò chơi `Love Dilemma`.
- Không chỉnh sửa, tối ưu hoặc thay đổi bất kỳ phần xử lý CAPTCHA hiện có nào.
- Không thay đổi định dạng lưu trữ cũ hoặc làm mất dữ liệu cấu hình khi người dùng nâng cấp hoặc khôi phục từ bản sao lưu trước đó.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% trường hợp khi công tắc bật, khung giờ Love Island đang mở, còn trò chưa nhận thưởng và nông trại rảnh, hệ thống tự di chuyển sang Love Island mà không cắt ngang tác vụ đang chạy trên nông trại.
- **SC-002**: Trong trò chơi `Love Boulder`, nhân vật duy trì nhịp đập ổn định 1 cú đập mỗi 300 ms cho tới khi đá vỡ và nhận thưởng kịp trong cửa sổ 5 giây sau khi vỡ.
- **SC-003**: 100% lượt vào đảo tự động quay về nông trại ngay khi hoàn thành cả 2 trò chơi của ngày UTC, hoặc chậm nhất tại mốc 5 phút (không tính thời gian bị đóng băng do CAPTCHA), và chờ đủ 5 phút nghỉ trước khi thử lại nếu vẫn còn trò chưa xong.
- **SC-004**: Khi phòng hiện tại quá vắng, 100% lần đánh giá chọn đúng máy chủ đông nhất chưa đầy (< 125 người) hoặc đông thứ hai chưa đầy khi máy chủ đông nhất đầy/trùng/đã thử, với 0 trường hợp nhảy qua lại vòng lặp giữa các máy chủ đã thử trong cùng lượt.
- **SC-005**: 100% hộp `Bronze Love Box` và `Bronze Food Box` nhận được đều được tự động mở và thu nhận đủ phần thưởng ngay khi xuất hiện mà không cần chờ quay về nông trại.
- **SC-006**: 0 trường hợp phiên Love Island bị tự tải lại trang định kỳ cắt ngang, bị tính giờ oan khi có CAPTCHA, hoặc để lại trạng thái treo sau khi người dùng bấm **Tắt**.
- **SC-007**: 100% bản sao lưu cấu hình từ phiên bản trước được khôi phục thành công không lỗi, giữ nguyên toàn bộ tùy chọn cũ và áp dụng trạng thái mặc định tắt cho "Tự động Love Island".

## Assumptions

- Mốc đặt lại phần thưởng hằng ngày và lịch xoay vòng trò chơi trên Love Island tính theo ngày UTC (00:00 UTC).
- Lịch xoay vòng trò chơi hiện hành trên Love Island gồm: trò chơi cộng đồng luân phiên theo thứ UTC (Thứ 2, 4, 5, 7 là `Love Boulder`; Chủ nhật, Thứ 3, Thứ 6 là `Love Kraken`) và câu đố trung tâm luân phiên từng ngày UTC giữa `Lover's Push` và `Love Buttons`.
- Sức chứa tối đa của mỗi máy chủ phòng chơi nhiều người là 125 người; ngưỡng phòng vắng mặc định để kích hoạt đổi máy chủ là dưới 5 người đối với `Lover's Push` (đúng số người tối thiểu để đẩy đá), dưới 15 người đối với `Love Buttons` (cần 25 nút), và phòng quá vắng không có tiến triển đối với `Love Boulder` / `Love Kraken`.
- Nhịp đập 1 cú / 300 ms cho `Love Boulder` lớn hơn giới hạn hồi chiêu 200 ms của trò chơi nên mọi cú đập đều hợp lệ và không bị phòng chơi bỏ qua.
- Công tắc "Tự động Love Island" mặc định ở trạng thái **tắt** cho người dùng nâng cấp từ phiên bản cũ để tránh tự ý rời khỏi nông trại khi người dùng chưa chủ động bật.
- Việc mở ngay hộp thưởng `Bronze Love Box` / `Bronze Food Box` áp dụng khi tính năng Tự động Love Island nhận được hộp (và đồng bộ với tùy chọn tự nhận hộp quà hiện có của người dùng).
