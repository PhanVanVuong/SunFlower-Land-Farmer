# Feature Specification: Chuẩn hóa Khung Máy Trạng Thái Công Trình (`005-unified-building-task-runner`)

**Feature Branch**: `005-unified-building-task-runner`

**Created**: 2026-12-17

**Status**: Draft — Sẵn sàng cho `/speckit-plan`

**Input**: Chuẩn hóa khung máy trạng thái cho 4 tác vụ công trình giao diện hay kẹt nhất (`Aging Shed`, `Composter`, `Cooking` và `Seed Buy`) theo vòng đời chuẩn `open -> select -> act -> verify -> close`, có cơ chế lưu snapshot trước khi gửi lệnh, tự đóng băng bộ đếm quá hạn khi CAPTCHA xen ngang, tự phục hồi an toàn sau quá hạn 15–20 giây (phân biệt bước trước khi gửi lệnh với bước đã gửi lệnh chống gửi lặp và bảo vệ chi tiêu Coin), phát hành bản `v1.5.43`.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Đóng băng bộ đếm quá hạn và xử lý an toàn khi CAPTCHA xen ngang (Priority: P1)

Là người chơi treo Auto Farmer, khi bot đang mở và thao tác trong công trình (`Aging Shed`, `Composter`, `Cooking`, `Seed Buy`) mà game bất ngờ bật CAPTCHA hoặc hộp thoại chặn, tôi muốn bộ đếm thời gian quá hạn của tác vụ được đóng băng tự động suốt thời gian chờ CAPTCHA, và sau khi CAPTCHA đóng:
- Với các thao tác chưa gửi lệnh tiêu tài nguyên (`Aging Shed`, `Composter`, `Cooking` chưa có `pending`), bot tự chờ 4 giây rồi lùi về bước chọn lại an toàn nếu game chưa ghi nhận thay đổi.
- Với thao tác đã bấm mua hạt giống (`Seed Buy`) hoặc đã có `pending` nấu ăn, bot tuyệt đối không tự bấm gửi lại để tránh mất Coin hoặc nấu trùng.

**Why this priority**: CAPTCHA xen ngang giữa chừng là nguyên nhân phổ biến nhất khiến tác vụ công trình bị quá hạn giả, dừng toàn bộ bot hoặc gửi trùng lệnh mua/nấu.

**Independent Test**: Chạy kiểm thử đơn vị cho bộ hàm điều khiển vòng đời tác vụ với kịch bản CAPTCHA bật/tắt xen ngang ở cả trường hợp cho phép thử lại và trường hợp đang có lệnh đã gửi (`pending` / mua hạt).

**Acceptance Scenarios**:

1. **Given** một tác vụ công trình đang chạy ở bất kỳ bước nào và CAPTCHA xuất hiện, **When** hệ thống kiểm tra trạng thái chặn, **Then** bộ đếm thời gian quá hạn của tác vụ được đóng băng liên tục và đánh dấu trạng thái bị gián đoạn bởi CAPTCHA.
2. **Given** CAPTCHA vừa đóng và tác vụ chưa có lệnh tiêu tài nguyên đang chờ xác nhận, **When** sau 4 giây trạng thái game vẫn chưa thay đổi, **Then** tác vụ xóa dấu gián đoạn và lùi về bước chọn lại để hoàn tất thao tác thay vì kẹt hoặc dừng bot.
3. **Given** CAPTCHA vừa đóng trong lúc tác vụ mua hạt giống (`Seed Buy`) hoặc nấu ăn đang có lệnh đã gửi chờ xác nhận, **When** trạng thái game chưa đổi, **Then** hệ thống không tự bấm gửi lại lệnh đó.

---

### User Story 2 - Tự phục hồi khi công trình quá hạn 15–20 giây mà không gây gửi lặp (Priority: P1)

Là người chơi treo máy dài hạn có bật chế độ tự phục hồi, khi một công trình (`Aging Shed`, `Composter`, `Cooking`, `Seed Buy`) bị kẹt quá 15–20 giây do lag hoặc hộp thoại bị treo, tôi muốn:
- Nếu đang ở bước trước khi gửi lệnh (`open`, `tab`, `select`, `close`): bot tự đóng hộp thoại, hủy tác vụ hiện tại và tạm hoãn công trình đó 30 giây để chuyển sang việc khác thay vì dừng toàn bộ bot.
- Nếu đang ở bước chờ xác nhận sau khi đã gửi lệnh (`verify` có `pending`): khi tự phục hồi bật, bot đóng hộp thoại và tạm hoãn 30 giây nhưng **giữ nguyên nhật ký/trạng thái chờ xác nhận** để không bao giờ nấu trùng hoặc mua trùng; khi tự phục hồi tắt, bot dừng an toàn và cảnh báo người dùng.

**Why this priority**: Ngăn 1 công trình bị kẹt làm tê liệt cả nông trại khi treo máy 24/7, đồng thời bảo vệ tuyệt đối tài nguyên/Coin của người chơi khỏi lỗi gửi lặp.

**Independent Test**: Kiểm thử cả 2 nhóm quá hạn (trước gửi lệnh và sau gửi lệnh) ở cả 2 chế độ tự phục hồi bật/tắt trên bộ kiểm thử vòng đời chung và các bộ kiểm thử riêng của `Cooking`, `Aging Shed`, `Composter` và `Seed Buy`.

**Acceptance Scenarios**:

1. **Given** chế độ tự phục hồi đang bật và một tác vụ công trình quá hạn ở bước mở/chọn/đóng, **When** bộ kiểm tra quá hạn kích hoạt, **Then** bot đóng hộp thoại, xóa tác vụ kẹt và tạm hoãn công trình đó 30 giây để các công việc khác tiếp tục chạy.
2. **Given** chế độ tự phục hồi đang bật và tác vụ nấu ăn hoặc mua hạt giống quá hạn ở bước chờ xác nhận sau khi đã gửi lệnh, **When** bộ kiểm tra quá hạn kích hoạt, **Then** bot đóng hộp thoại và tạm hoãn 30 giây nhưng giữ nguyên trạng thái chờ xác nhận/nhật ký để không gửi lệnh lần thứ hai.
3. **Given** chế độ tự phục hồi đang tắt và tác vụ công trình quá hạn, **When** bộ kiểm tra quá hạn kích hoạt, **Then** bot dừng an toàn với thông báo rõ công trình và bước bị kẹt.

---

### User Story 3 - Xác nhận thay đổi trạng thái nhất quán bằng snapshot trên cả 4 công trình (Priority: P2)

Là người chơi dùng đồng thời `Aging Shed`, `Composter`, `Cooking` và `Seed Buy`, tôi muốn cả 4 công trình đều tuân theo cùng một chuẩn lưu trạng thái trước khi bấm (`snapshot`) và chờ xác nhận thay đổi thực tế từ game trước khi chuyển bước hoặc đóng hộp thoại, không bị kẹt vòng lặp mở/đóng hay bỏ sót bước thu hoạch.

**Why this priority**: Hợp nhất quy tắc kiểm chứng trạng thái giúp hành vi giữa các công trình đồng nhất, dễ bảo trì và tránh phát sinh lỗi lặp lại khi game cập nhật giao diện.

**Independent Test**: Chạy toàn bộ bộ kiểm thử tự động cho 4 công trình cùng bộ kiểm thử mới cho khung điều khiển vòng đời chung, đạt 100% PASS mà không làm hỏng hành vi cũ (bao gồm ưu tiên 2 tab Aging/Spice của Spec 003 và bảo vệ nhật ký nấu ăn).

**Acceptance Scenarios**:

1. **Given** người chơi bật `Composter`, **When** bot bấm thu phân hoặc bắt đầu ủ, **Then** bot lưu trạng thái trước khi bấm, chờ xác nhận thay đổi thực tế từ game, hỗ trợ đóng băng CAPTCHA và tự tạm hoãn 30 giây nếu không xác nhận được.
2. **Given** người chơi bật `Aging Shed` với nhu cầu giao đơn ở cả 2 tab Aging và Spice, **When** tác vụ chạy qua khung vòng đời chuẩn, **Then** vẫn bảo toàn kiểm tra đủ nguyên liệu/slot trước khi mở nhà, chuyển tab trực tiếp và giữ mốc tạm hoãn theo từng món/kệ.
3. **Given** người chơi chạy phiên bản phát hành `v1.5.43`, **When** chạy kiểm tra cú pháp và toàn bộ bộ kiểm thử tự động, **Then** mọi kiểm thử cũ và mới đều vượt qua 100%.

---

### Edge Cases

- **CAPTCHA xuất hiện liên tiếp nhiều lần trong cùng một tác vụ**: Mỗi lần CAPTCHA xuất hiện bộ đếm đều được đóng băng lại, không cộng dồn thời gian chờ CAPTCHA vào ngưỡng quá hạn 15–20 giây.
- **Tác vụ chuyển bước thành công ngay sau CAPTCHA**: Khi trạng thái game xác nhận thay đổi thành công, cờ gián đoạn CAPTCHA được xóa sạch để không kích hoạt lùi bước nhầm ở lượt kế tiếp.
- **Tác vụ `Seed Buy` bị kẹt sau khi đã bấm mua**: Không bao giờ tự động bấm mua lại lần hai dù số hạt trong kho chưa kịp cập nhật; chỉ đóng hộp thoại và tạm hoãn 30 giây (hoặc dừng nếu tắt tự phục hồi).
- **Quá hạn xảy ra khi người dùng tự dừng bot (`stop()`)**: Mọi tác vụ công trình, bộ đếm tạm hoãn phiên và cờ gián đoạn đều được giải phóng sạch sẽ.
- **Tương thích ngược cấu hình & kiểm thử cũ**: Không thay đổi danh sách mô-đun đóng gói, không đổi khóa lưu trữ cài đặt, và không phá vỡ các bài kiểm thử hiện có của toàn hệ thống.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI cung cấp bộ quy tắc vòng đời tác vụ công trình dùng chung chuẩn hóa các bước chuyển trạng thái (`open -> select -> act -> verify -> close`), cập nhật mốc thời gian bước, lưu/so sánh snapshot trước–sau khi gửi lệnh.
- **FR-002**: Hệ thống PHẢI tự động đóng băng bộ đếm thời gian quá hạn và gắn dấu gián đoạn khi phát hiện CAPTCHA hoặc hộp thoại chặn đang mở trên mọi tác vụ công trình đang hoạt động.
- **FR-003**: Sau khi CAPTCHA đóng 4 giây mà trạng thái game chưa đổi, hệ thống PHẢI chỉ cho phép lùi về bước chọn lại khi tác vụ không có lệnh tiêu tài nguyên/pending chưa xác nhận; riêng tác vụ mua hạt (`Seed Buy`) đã bấm mua hoặc tác vụ nấu ăn có `pending` TUYỆT ĐỐI KHÔNG tự gửi lại.
- **FR-004**: Khi tác vụ công trình quá hạn ngưỡng 15–20 giây (mặc định 18 giây), hệ thống PHẢI phân tách rõ 2 trường hợp:
  - Bước trước khi gửi lệnh (`open`, `tab`, `select`, `close`): tự phục hồi bằng cách đóng hộp thoại, hủy tác vụ và tạm hoãn 30 giây khi chế độ tự phục hồi đang bật; dừng an toàn khi đang tắt.
  - Bước đã gửi lệnh (`verify` có `pending`): giữ nguyên nhật ký/trạng thái chờ xác nhận; đóng hộp thoại và tạm hoãn 30 giây khi tự phục hồi đang bật; dừng an toàn khi đang tắt.
- **FR-005**: Bốn tác vụ công trình (`Aging Shed`, `Composter`, `Cooking`, `Seed Buy`) PHẢI sử dụng thống nhất bộ quy tắc vòng đời, đóng băng CAPTCHA và xử lý quá hạn này, đồng thời bảo toàn toàn bộ tính năng và quy tắc an toàn hiện có.
- **FR-006**: Hệ thống PHẢI có bộ kiểm thử tự động kiểm chứng đầy đủ các tình huống vòng đời, đóng băng CAPTCHA, chặn gửi lặp khi có `pending`, phân loại quá hạn và tương thích ngược trên toàn bộ bộ kiểm thử hiện hành, phát hành bản `v1.5.43`.

### Key Entities

- **Building Task State**: Trạng thái hiện hành của một tác vụ công trình gồm bước hiện tại (`stage`), mốc thời gian bước (`at`), cờ gián đoạn CAPTCHA (`captchaInterrupted`) và snapshot trạng thái trước khi thao tác (`before`).
- **Timeout Decision**: Kết quả đánh giá quá hạn gồm 1 trong 4 hướng xử lý: tiếp tục chờ (`none`), tự phục hồi xóa tác vụ + tạm hoãn 30 giây (`recover`), tự phục hồi giữ nguyên `pending` + tạm hoãn 30 giây (`recover-keep-pending`), hoặc dừng an toàn (`stop`).

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% kịch bản CAPTCHA xen ngang trên 4 công trình (`Aging Shed`, `Composter`, `Cooking`, `Seed Buy`) không gây quá hạn giả trong thời gian chờ CAPTCHA và có 0 trường hợp tự gửi lặp lệnh mua hạt hoặc nấu ăn đang chờ xác nhận.
- **SC-002**: Khi chế độ tự phục hồi bật, 100% lỗi kẹt công trình ở bước mở/chọn/đóng được tự động đóng hộp thoại và giải phóng vòng lặp trong vòng 20 giây kèm tạm hoãn 30 giây để các nhóm khác tiếp tục chạy bình thường.
- **SC-003**: Bản phát hành `v1.5.43` vượt qua 100% kiểm tra cú pháp và toàn bộ bộ kiểm thử tự động (0 lỗi, 0 hồi quy tính năng cũ).

---

## Assumptions

- Phạm vi Spec 005 áp dụng cho 4 tác vụ công trình DOM hay kẹt nhất (`Aging Shed`, `Composter`, `Cooking`, `Seed Buy`); các tác vụ gửi lệnh trực tiếp qua Phaser (`Crafting Box`, `Delivery`, `Salt Nodes`, `Honey`, `Pet House`, `Hen House`) giữ ngoài phạm vi đợt này để kiểm chứng an toàn trước.
- Thời gian tạm hoãn mặc định khi tự phục hồi công trình là cố định 30 giây (không dùng tăng dần theo cấp số nhân ở phiên bản này).
- Ngưỡng quá hạn chuẩn của tác vụ công trình là 18 giây (nằm trong khoảng 15–20 giây theo Hiến pháp Mục III), giữ nguyên ngưỡng chuyên biệt của từng công trình nếu có yêu cầu kiểm thử hiện hữu.
