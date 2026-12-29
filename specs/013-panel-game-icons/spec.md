# Feature Specification: Thay Toàn Bộ Biểu Tượng Bảng Điều Khiển Bằng Ảnh Gốc Sunflower Land

**Feature Branch**: `013-panel-game-icons`  
**Created**: 2026-12-30  
**Status**: Draft  
**Input**: User description: "Thay toàn bộ emoji trên bảng điều khiển (8 tab, toàn bộ tiêu đề thẻ bao gồm khắc phục dứt điểm lỗi ô vuông ở mục Đào đá & mua cuốc, toàn bộ dòng tùy chọn, thức ăn gà và lưới thứ tự ưu tiên) sang biểu tượng ảnh gốc sắc nét của Sunflower Land, ưu tiên máy chủ tài nguyên chính của game kèm dự phòng an toàn khi lỗi mạng."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Khắc phục lỗi ô vuông & đồng bộ biểu tượng 8 tab cùng toàn bộ tiêu đề thẻ (Priority: P1)

Khi người chơi mở bảng điều khiển trên bất kỳ hệ điều hành hay bộ phông chữ nào, toàn bộ 8 tab điều hướng (Trồng, Khai thác, Chăm sóc, Bếp, Craft, Đơn, Bạn bè, Cài đặt) và toàn bộ tiêu đề thẻ nhóm chức năng (bao gồm mục **Đào đá & mua cuốc** vốn bị hiển thị ô vuông lỗi do thiếu ký tự phông chữ) phải hiển thị bằng biểu tượng ảnh gốc sắc nét của game Sunflower Land.

**Why this priority**: Khắc phục ngay lỗi hiển thị ô vuông trực quan trên màn hình người dùng và mang lại giao diện đồng bộ phong cách game trên toàn bộ 8 tab.

**Independent Test**: Mở lần lượt cả 8 tab của bảng điều khiển và xác nhận mọi biểu tượng tab và tiêu đề thẻ đều hiển thị ảnh gốc game sắc nét, không còn ký tự ô vuông lỗi nào.

**Acceptance Scenarios**:

1. **Given** người chơi mở tab **Khai thác**, **When** xem các thẻ **Chặt cây & mua rìu**, **Đào đá & mua cuốc**, **Cào muối · Salt Nodes**, **Then** cả 3 tiêu đề đều hiển thị biểu tượng cây, đá và cào muối gốc của game, hoàn toàn không còn ô vuông lỗi.
2. **Given** người chơi quan sát thanh điều hướng 8 tab, **When** chuyển qua lại giữa các tab, **Then** cả 8 tab đều hiển thị biểu tượng ảnh gốc game rõ nét, giữ nguyên chấm báo trạng thái đang bật.

---

### User Story 2 - Đồng bộ biểu tượng dòng tùy chọn, thức ăn gà & thứ tự ưu tiên kèm dự phòng an toàn (Priority: P1)

Toàn bộ các dòng công tắc tùy chọn, tùy chọn và 4 loại thức ăn chuồng gà (`Kernel Blend`, `Hay`, `NutriBarley`, `Mixed Grain`), cùng 19 ô kéo-thả trong lưới **Thứ tự ưu tiên** đều hiển thị biểu tượng ảnh gốc của game. Khi mạng gián đoạn khiến một ảnh không tải được, hệ thống tự chuyển gọn về ký hiệu văn bản dự phòng mà không để khung ảnh gãy hay lệch bố cục.

**Why this priority**: Hoàn thiện đồng bộ thị giác trên toàn bộ bảng điều khiển, đặc biệt ở khu vực chăm sóc gà và cài đặt nơi tập trung nhiều công tắc nhất.

**Independent Test**: Mở các thẻ **Hen House**, **Pet House**, **Composter**, **Thứ tự ưu tiên** và **Cài đặt**; xác nhận toàn bộ dòng tùy chọn, thức ăn gà và ô ưu tiên đều dùng ảnh gốc game, đồng thời mô phỏng lỗi tải ảnh để kiểm tra chuyển về ký hiệu dự phòng mượt mà.

**Acceptance Scenarios**:

1. **Given** người chơi mở thẻ **Hen House**, **When** xem các tùy chọn và 4 ô thức ăn gà, **Then** từng mục hiển thị đúng ảnh gốc của tim, thức ăn gà, trứng, thuốc chữa gà ốm, vé sự kiện, xu và gà con.
2. **Given** người chơi mở các thẻ có dòng công tắc tùy chọn hoặc lưới **Thứ tự ưu tiên**, **When** danh sách được dựng, **Then** mọi biểu tượng đều là ảnh gốc game sắc nét cùng kích thước cân đối.
3. **Given** một đường dẫn ảnh tạm thời không tải được do mất mạng, **When** sự kiện lỗi tải xảy ra, **Then** ô biểu tượng tự thay bằng ký hiệu dự phòng an toàn mà không vỡ giao diện.

---

### User Story 3 - Kiểm chứng tự động 100% biểu tượng bảng điều khiển theo kho tài nguyên cục bộ (Priority: P2)

Bộ kiểm tra tự động đối chiếu 100% đường dẫn biểu tượng dùng trên bảng điều khiển với kho tài nguyên tham chiếu cục bộ, xác nhận không còn ký tự ô vuông lỗi ở tiêu đề thẻ và đảm bảo tuân thủ chính sách an toàn trình duyệt.

**Why this priority**: Ngăn ngừa đường dẫn ảnh bảng điều khiển bị gãy âm thầm ở các bản cập nhật về sau.

**Independent Test**: Chạy bộ kiểm tra tự động trên máy có kho tài nguyên cục bộ và xác nhận 100% biểu tượng bảng điều khiển đều khớp tồn tại, 0 lỗi.

**Acceptance Scenarios**:

1. **Given** máy phát triển có kho tài nguyên tham chiếu cục bộ, **When** chạy kiểm tra tự động, **Then** 100% đường dẫn biểu tượng trên bảng điều khiển khớp tồn tại và không còn ký tự lỗi ở tiêu đề thẻ.

---

### Edge Cases

- **Mất mạng hoặc chậm tải ảnh**: Biểu tượng ảnh tự chuyển về ký hiệu dự phòng gọn gàng, không để lại khung ảnh lỗi.
- **Tương thích chế độ Gọn / Rộng / Thu gọn**: Kích thước biểu tượng giữ cân đối trên cả 3 chế độ bảng điều khiển và không làm tràn dòng tiêu đề hay nút tab.
- **Tương thích cấu hình & kiểm thử hiện có**: Không thay đổi mã định danh điều khiển, cấu trúc sao lưu hay các bài kiểm tra cài đặt hiện có.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI thay thế toàn bộ biểu tượng của 8 tab điều hướng và toàn bộ tiêu đề thẻ nhóm chức năng sang biểu tượng ảnh gốc của game, loại bỏ hoàn toàn ký tự gây lỗi ô vuông tại mục **Đào đá & mua cuốc**.
- **FR-002**: Hệ thống PHẢI thay thế toàn bộ biểu tượng của các dòng công tắc tùy chọn, các mục và 4 loại thức ăn trong thẻ **Hen House**, và toàn bộ ô trong lưới **Thứ tự ưu tiên** sang biểu tượng ảnh gốc của game.
- **FR-003**: Hệ thống PHẢI ưu tiên máy chủ tài nguyên chính của game cho mọi biểu tượng có mặt trên máy chủ đó, và dùng kho tài nguyên gốc cho các biểu tượng còn lại.
- **FR-004**: Mọi biểu tượng ảnh trên bảng điều khiển PHẢI có cơ chế dự phòng an toàn khi lỗi tải ảnh, tuân thủ chính sách bảo mật trình duyệt (không dùng thuộc tính xử lý lỗi nội tuyến trên thẻ đánh dấu).
- **FR-005**: Hệ thống PHẢI giữ nguyên toàn bộ bố cục, bảng màu, mã định danh điều khiển, chế độ Gọn/Rộng/Thu gọn và tương thích 100% với tệp sao lưu cấu hình hiện có.
- **FR-006**: Hệ thống PHẢI bổ sung kiểm tra tự động xác nhận 100% đường dẫn biểu tượng bảng điều khiển khớp kho tài nguyên tham chiếu cục bộ và không còn ký tự gây lỗi ô vuông ở tiêu đề thẻ.

### Key Entities

- **Danh mục biểu tượng bảng điều khiển**: Tập ánh xạ khóa ngữ nghĩa (tab, tiêu đề thẻ, tùy chọn chuồng gà, công tắc tùy chọn, nhóm ưu tiên) sang đường dẫn ảnh gốc đã xác minh.
- **Ký hiệu dự phòng**: Chuỗi ký tự ngắn hiển thị tự động khi ảnh không thể tải do sự cố mạng.

### Out of Scope

- Không thay đổi logic nghiệp vụ farm, khai thác, chăm sóc, nấu ăn, chế tạo, đơn hàng, Love Island hay CAPTCHA.
- Không thay đổi cấu trúc lưu trữ cấu hình người dùng.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% trong số 8 tab điều hướng, toàn bộ tiêu đề thẻ, dòng công tắc tùy chọn, mục thức ăn gà và ô thứ tự ưu tiên hiển thị bằng biểu tượng ảnh gốc game; 0 ký tự gây lỗi ô vuông còn sót lại ở tiêu đề thẻ.
- **SC-002**: 100% đường dẫn biểu tượng bảng điều khiển vượt qua kiểm tra đối chiếu tồn tại với kho tài nguyên gốc hiện hành.
- **SC-003**: 100% bộ kiểm thử hiện có tiếp tục PASS không lỗi sau khi áp dụng thay đổi.

## Assumptions

- Biểu tượng ảnh được hiển thị ở chế độ giữ sắc nét pixel để khớp phong cách đồ họa gốc của Sunflower Land.
- Mọi ký hiệu dự phòng hiện có trong bảng mô tả tùy chọn được giữ nguyên để duy trì tương thích với các bài kiểm thử cấu hình hiện hữu.
