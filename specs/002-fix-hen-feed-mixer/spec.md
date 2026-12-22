# Feature Specification: Sửa Lỗi Kẹt Trộn Thức Ăn Trong Hen House

**Feature Branch**: `002-fix-hen-feed-mixer`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "Đã thống nhất xong phương án sửa lỗi kẹt làm thức ăn cho gà (Hen House Food Mixer): Nguyên nhân đã xác nhận từ log & ảnh chụp: tickHenMix chỉ tìm box (bước select) và recipe (bước mix) trong danh sách React Fiber của #root, trong khi modal Food Mixer trên Phaser được mount dạng Portal trên document.body → không tìm thấy phần tử/công thức → chờ hết 20 giây rồi timeout (Hen House: quá thời gian làm Kernel Blend; bỏ qua tạm 60s.). Khi timeout xảy ra, nhánh phục hồi chỉ gọi powerCloseButton(d) (thiếu workbenchCloseButton(d) và bridge.animalHouseModal.set(null)), ghi sai kiểu vào henBlockedMeals, rồi xóa task.mix = null trong khi hộp thoại vẫn đang mở → tickHen rơi vào deadlock vĩnh viễn ở trạng thái \"Hen House: đang chờ hộp thoại đóng; xử lý thủ công nếu cần.\". Phạm vi sửa lỗi: Quét fiber trực tiếp trong dialog portal + fallback DOM: tickHenMix thu thập fiber từ chính cây dialog (kèm nodes hiện có) để tìm đúng ô thức ăn (select) và công thức (recipe); nếu món đã đang chọn sẵn trên modal và có nút Mix 1 khả dụng thì cho phép tiến thẳng sang bước trộn. Đóng modal sạch & chống ghi sai henBlockedMeals khi timeout: Khi quá hạn 20s ở tickHenMix, đóng modal bằng workbenchCloseButton(d) || powerCloseButton(d) kết hợp gameBridge(nodes)?.animalHouseModal?.set?.(null), đánh dấu task.skipped.add(mix.id) (không ghi timestamp thô vào henBlockedMeals), và giữ đóng sạch modal thay vì bỏ rơi khi modal còn mở. Gỡ deadlock ở tickHen: Nếu henTask đang chạy không có task.mix mà vẫn còn hộp thoại máy trộn/lạ tồn đọng quá ngưỡng an toàn khi auto-recover bật, tự đóng hộp thoại an toàn (hoặc nhường waitForDialog()) để không kẹt vô hạn. Kiểm thử hồi quy: Bổ sung unit test trong tests/hen-feed-mix.test.cjs cho kịch bản portal dialog, timeout đóng modal sạch và chống deadlock, sau đó đóng gói & kiểm chứng bằng node scripts/build.js --verify."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trộn đủ thức ăn cho gà trên hộp thoại máy trộn (Priority: P1)

Khi vào Hen House và phát hiện thiếu thức ăn cho gà (Kernel Blend, Hay, NutriBarley, Mixed Grain), bot mở hộp thoại máy trộn thức ăn, chọn đúng loại thức ăn cần làm, kiểm tra nguyên liệu rồi trộn đủ phần còn thiếu, đóng máy trộn và tiếp tục cho gà ăn bình thường — kể cả khi hộp thoại máy trộn được hiển thị tách biệt khỏi cây giao diện chính.

**Why this priority**: Đây là nguyên nhân gốc gây hỏng tính năng tự trộn thức ăn cho gà; khắc phục trực tiếp giúp luồng chăm sóc gà chạy trơn tru thay vì bị quá hạn sau 20 giây.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng hộp thoại máy trộn đang mở với loại thức ăn cần làm (cả khi món đang được chọn sẵn lẫn khi cần chọn món khác) và xác nhận bot trộn đúng phần còn thiếu, xác nhận kho tăng lên rồi đóng hộp thoại sạch sẽ.

**Acceptance Scenarios**:

1. **Given** gà trong Hen House cần thức ăn còn thiếu (ví dụ Kernel Blend có 0.52, cần 1) và đủ nguyên liệu trong kho, **When** bot mở hộp thoại máy trộn thức ăn, **Then** bot nhận diện được ô thức ăn và công thức ngay trong hộp thoại đang mở, bấm trộn đủ số lượng còn thiếu, xác nhận số lượng trong kho tăng lên rồi đóng hộp thoại và quay lại cho gà ăn.
2. **Given** hộp thoại máy trộn đã hiển thị sẵn đúng loại thức ăn cần trộn cùng nút trộn khả dụng ngay khi mở, **When** bot bước vào giai đoạn chọn món, **Then** bot không bị đứng chờ chọn lại mà tiến thẳng sang bước trộn thức ăn.
3. **Given** nguyên liệu làm thức ăn không đủ cho phần còn thiếu, **When** bot kiểm tra công thức trên hộp thoại máy trộn, **Then** bot không trộn dở dang, đánh dấu bỏ qua con gà đó trong lượt hiện tại và đóng hộp thoại sạch sẽ.

---

### User Story 2 - Phục hồi sạch khi quá hạn trộn thức ăn (Priority: P1)

Nếu quá trình chọn món hoặc trộn thức ăn trong Hen House gặp sự cố và vượt quá thời gian chờ cho phép (20 giây) khi chế độ tự phục hồi đang bật, bot phải đóng hoàn toàn hộp thoại máy trộn trước khi rời bước trộn và không để lại dữ liệu chặn sai định dạng.

**Why this priority**: Nếu hủy bước trộn mà không đóng được hộp thoại, toàn bộ chu trình Hen House và vòng farm chính sẽ bị kẹt cứng sau đó.

**Independent Test**: Có thể kiểm thử độc lập bằng cách để bước trộn vượt quá 20 giây trong khi hộp thoại máy trộn vẫn đang mở, và xác nhận bot đóng được hộp thoại, bỏ qua con gà bị lỗi trong lượt hiện tại và giữ trạng thái danh sách chặn hợp lệ.

**Acceptance Scenarios**:

1. **Given** bot đang ở bước trộn thức ăn, chế độ tự phục hồi đang bật và thao tác vượt quá 20 giây mà chưa hoàn tất, **When** bộ kiểm soát quá hạn kích hoạt, **Then** bot đóng hộp thoại máy trộn bằng mọi đường đóng hợp lệ hiện có, ghi cảnh báo tiếng Việt rõ ràng và đánh dấu bỏ qua con gà hiện tại trong lượt này.
2. **Given** bước trộn bị quá hạn và phục hồi, **When** bot kiểm tra lại lịch chăm gà ở lượt tiếp theo, **Then** dữ liệu ghi nhớ các bữa ăn bị chặn không bị hỏng định dạng và không gây lỗi khi kiểm tra lịch Hen House.
3. **Given** chế độ tự phục hồi đang tắt và bước trộn vượt quá 20 giây, **When** bộ kiểm soát quá hạn kích hoạt, **Then** bot dừng an toàn và thông báo tiếng Việt để người dùng kiểm tra máy trộn thức ăn.

---

### User Story 3 - Chống khóa cứng khi tồn đọng hộp thoại trong Hen House (Priority: P2)

Nếu trong Hen House xuất hiện hộp thoại tồn đọng (như hộp thoại máy trộn chưa đóng kịp hoặc hộp thoại không thuộc bước trộn hiện tại) khi bot không có phiên trộn nào đang chạy, bot không được kẹt vô hạn ở trạng thái chờ hộp thoại đóng mà phải tự gỡ an toàn khi chế độ tự phục hồi đang bật.

**Why this priority**: Đây là lớp bảo vệ thứ hai đảm bảo ngay cả khi một hộp thoại bị sót lại do độ trễ giao diện, bot vẫn tự thoát khỏi trạng thái treo và tiếp tục chăm sóc gà / quay lại nông trại.

**Independent Test**: Có thể kiểm thử độc lập bằng cách để một hộp thoại thông thường (không phải CAPTCHA) mở sẵn trong Hen House khi không có phiên trộn đang hoạt động, và xác nhận bot tự đóng hộp thoại đó sau ngưỡng chờ an toàn thay vì đứng chờ vô hạn.

**Acceptance Scenarios**:

1. **Given** bot đang trong Hen House, không có phiên trộn thức ăn đang chạy, không có CAPTCHA, chế độ tự phục hồi đang bật và một hộp thoại máy trộn vẫn còn mở, **When** hộp thoại tồn đọng quá ngưỡng chờ an toàn, **Then** bot tự đóng hộp thoại an toàn và tiếp tục chu trình Hen House mà không cần thao tác thủ công.
2. **Given** CAPTCHA xuất hiện trong lúc bot đang ở trong Hen House hoặc đang trộn thức ăn, **When** bot phát hiện CAPTCHA, **Then** bot giữ nguyên trạng thái tạm dừng, đóng băng bộ đếm quá hạn và KHÔNG tự đóng hộp thoại CAPTCHA.

---

### Edge Cases

- **Số lượng thức ăn lẻ (thập phân)**: Khi kho có số lượng lẻ như `0.52` và gà cần `1`, phần thiếu vẫn được làm tròn lên `1` để đủ điều kiện cho ăn.
- **Nhiều con gà thiếu cùng loại thức ăn**: Nếu một con gà gặp lỗi trộn và bị bỏ qua trong lượt hiện tại, bot vẫn đóng máy trộn sạch để xử lý các con gà khác (thu trứng, chăm sóc, hoặc cho ăn bằng loại thức ăn đã có sẵn) rồi rời Hen House bình thường.
- **Đóng hộp thoại bị trễ 1–2 nhịp**: Sau khi gửi lệnh đóng hộp thoại máy trộn khi quá hạn, bot không bỏ rơi hộp thoại còn mở mà đảm bảo hộp thoại đóng hẳn trước khi tiếp tục thao tác trong Hen House.
- **CAPTCHA xen ngang giữa lúc trộn**: Thời gian giải CAPTCHA không được tính vào mốc quá hạn 20 giây của bước trộn thức ăn.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI tìm được ô chọn thức ăn và thông tin công thức trộn ngay trong phạm vi hộp thoại máy trộn đang hiển thị (không chỉ dựa vào cây giao diện chính bên ngoài hộp thoại).
- **FR-002**: Khi hộp thoại máy trộn đã hiển thị sẵn đúng loại thức ăn cần làm kèm nút trộn khả dụng, hệ thống PHẢI cho phép chuyển sang bước trộn ngay mà không bị kẹt ở bước chọn món.
- **FR-003**: Hệ thống PHẢI xác định đủ nguyên liệu theo công thức hiện hành trước khi bấm trộn; nếu thiếu nguyên liệu, hệ thống PHẢI bỏ qua con gà đó trong lượt hiện tại và đóng hộp thoại máy trộn mà không trộn dở dang.
- **FR-004**: Khi bước trộn thức ăn vượt quá 20 giây và chế độ tự phục hồi đang bật, hệ thống PHẢI đóng hộp thoại máy trộn sạch sẽ (kết hợp nút đóng trên hộp thoại và cơ chế đóng modal của chuồng), đánh dấu bỏ qua con gà đang xử lý trong lượt hiện tại và ghi nhật ký cảnh báo tiếng Việt.
- **FR-005**: Khi phục hồi quá hạn trộn thức ăn, hệ thống TUYỆT ĐỐI KHÔNG ghi dữ liệu sai cấu trúc vào danh sách bữa ăn bị chặn (tránh làm sai lệch hoặc gây lỗi cho bước tính lịch Hen House).
- **FR-006**: Khi bot đang trong Hen House mà không có phiên trộn nào hoạt động nhưng vẫn tồn đọng hộp thoại không phải CAPTCHA vượt quá ngưỡng chờ an toàn (khi chế độ tự phục hồi bật), hệ thống PHẢI tự đóng hộp thoại đó an toàn thay vì kẹt vô hạn ở trạng thái chờ hộp thoại đóng.
- **FR-007**: Hệ thống PHẢI giữ nguyên cơ chế đóng băng bộ đếm quá hạn và không tự đóng hộp thoại khi gặp CAPTCHA.
- **FR-008**: Toàn bộ thông báo trạng thái và nhật ký liên quan PHẢI bằng tiếng Việt có dấu rõ ràng (giữ nguyên tên thức ăn và nút của game như Kernel Blend, Hay, NutriBarley, Mixed Grain, Mix 1, Mix 10).

### Key Entities

- **Feed Mix Session**: Đại diện cho phiên trộn thức ăn đang chạy trong Hen House, gồm mã con gà yêu cầu, tên thức ăn, số lượng cần, giai đoạn hiện tại (mở máy trộn → chọn món → trộn → xác nhận kho tăng → đóng máy trộn), hộp thoại gắn với phiên, mốc thời gian bước gần nhất và trạng thái bị CAPTCHA xen ngang.
- **Blocked Meal Entry**: Đại diện cho ghi nhận tạm thời một con gà bị thiếu nguyên liệu ăn, gắn theo mã con gà với cấu trúc đầy đủ (tên món, số lượng cần, dấu vân tay trạng thái gà, tài nguyên và xu yêu cầu) để chỉ thử lại khi điều kiện thực sự thay đổi.
- **Hen House Dialog Guard**: Cơ chế theo dõi hộp thoại đang mở trong Hen House để phân biệt hộp thoại CAPTCHA (phải chờ), hộp thoại của phiên trộn hiện tại (nhường phiên trộn xử lý) và hộp thoại tồn đọng cần đóng phục hồi.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% lượt trộn thức ăn đủ nguyên liệu (bao gồm trường hợp hộp thoại hiển thị tách khỏi cây chính và trường hợp món đã chọn sẵn) hoàn tất trọn vòng mở → trộn → xác nhận kho tăng → đóng máy trộn trong dưới 15 giây mà không gặp timeout.
- **SC-002**: 0 trường hợp bot rơi vào trạng thái khóa cứng vô hạn ở thông báo chờ hộp thoại đóng sau khi bước trộn thức ăn gặp quá hạn hoặc khi tồn đọng hộp thoại máy trộn trong Hen House.
- **SC-003**: 100% kịch bản quá hạn trộn thức ăn khi bật tự phục hồi đều đóng sạch hộp thoại máy trộn và tiếp tục xử lý phần còn lại của chu trình Hen House / quay về nông trại trong vòng tối đa 30 giây.
- **SC-004**: 100% bài kiểm thử tự động hiện có và các bài kiểm thử hồi quy mới cho luồng trộn thức ăn Hen House đều vượt qua hoàn toàn sau khi đóng gói.

## Assumptions

- Hộp thoại máy trộn thức ăn trong Hen House của Sunflower Land hiển thị tiếng Anh chuẩn với các nút `Mix 1`, `Mix 10` và nút đóng `X` ở góc hộp thoại.
- Ngưỡng chờ an toàn trước khi tự đóng hộp thoại tồn đọng không phải CAPTCHA trong Hen House khi bật tự phục hồi là 10 giây (đủ lâu để không cắt ngang hộp thoại đang chuyển trạng thái, đủ nhanh để tránh treo lâu).
- Cơ chế phục hồi tự đóng hộp thoại tồn đọng chỉ chạy khi tùy chọn tự phục hồi đang bật và không bao giờ tác động lên hộp thoại CAPTCHA.
