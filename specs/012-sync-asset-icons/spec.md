# Feature Specification: Chuẩn Hóa & Đồng Bộ Biểu Tượng Vật Phẩm Theo Kho Tài Nguyên Game

**Feature Branch**: `012-sync-asset-icons`  
**Created**: 2026-12-30  
**Status**: Draft  
**Input**: User description: "Đọc kho tài nguyên ảnh gốc của game và rà soát, chỉnh sửa toàn bộ biểu tượng vật phẩm đang bị sai đường dẫn, thiếu ảnh hoặc sai định dạng (đơn hàng, chế tạo, nấu ăn, lên men, cá thường & cá ủ, cây trồng, trái cây, hoa), ưu tiên tải nhanh từ máy chủ tài nguyên chính của game kèm nguồn dự phòng, hiển thị biểu tượng riêng cho 76 loại cá ủ Aged/Prime Aged, giữ kho ảnh đối chiếu chỉ ở môi trường cục bộ và bổ sung kiểm tra tự động chống sai lệch về sau."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Hiển thị chính xác biểu tượng vật phẩm đơn hàng, kho báu, trái cây và hạt giống (Priority: P1)

Khi người chơi mở bảng đơn hàng hoặc bộ chọn hạt giống và vật phẩm trên bảng điều khiển, mọi vật phẩm phải hiển thị đúng hình ảnh gốc của game thay vì biểu tượng lỗi hoặc ký hiệu thay thế tạm. Các vật phẩm đã ghi nhận sai hoặc thiếu ảnh bao gồm nhóm kho báu và tài nguyên (`Seaweed`, `Crab`, `Old Bottle`, `Camel Bone`, `Pearl`, `Pipi`, `Starfish`, `Coral`, `Sea Cucumber`, `Clam Shell`, `Sand`, `Pirate Bounty`, `Acorn`, `Ruffroot`, `Moonfur`, `Chewed Bone`, `Ribbon`, `Frost Pebble`, `Fossil Shell`, `Wild Grass`, `Giant Isopod`, `Fish Oil`, xu thưởng), nhóm trái cây (`Celestine`, `Lunara`, `Duskberry`), và nhóm cây trồng/hạt giống có khoảng trắng trong tên (`Crystal Leaf`, `Crystal Leaf Seed`, `Saltwort`, `Saltwort Seed`). Đồng thời, hệ thống không được thử tải nhầm biểu tượng thuộc danh mục chế tạo trước khi tải ảnh thật của cây trồng, kho báu hoặc tài nguyên.

**Why this priority**: Biểu tượng vật phẩm là tín hiệu thị giác trực tiếp giúp người chơi nhận diện nhanh đơn hàng và hạt giống cần chọn; việc trỏ sai ảnh hoặc thử nạp nhầm danh mục khác làm giao diện hiển thị thiếu ảnh và lãng phí tài nguyên mạng.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tra cứu biểu tượng cho toàn bộ danh sách vật phẩm đơn hàng, kho báu, tài nguyên, trái cây và hạt giống sự kiện; xác nhận mọi mục đều trả về đường dẫn ảnh hợp lệ khớp với kho tài nguyên gốc, không có khoảng trắng lỗi và không thử nạp nhầm sang nhóm chế tạo.

**Acceptance Scenarios**:

1. **Given** bảng đơn hàng hiển thị các vật phẩm `Seaweed`, `Celestine`, `Lunara`, `Duskberry`, `Crab`, `Old Bottle`, `Camel Bone`, `Pearl` hoặc `Pipi`, **When** giao diện dựng danh sách biểu tượng, **Then** mỗi vật phẩm hiển thị đúng ảnh gốc tương ứng ngay từ đường dẫn đầu tiên mà không bị lỗi ảnh.
2. **Given** người chơi mở bộ chọn hạt giống cây trồng có `Crystal Leaf Seed`, `Saltwort Seed` và `Broccoli Seed`, **When** giao diện nạp biểu tượng hạt giống, **Then** tên có khoảng trắng được chuẩn hóa hợp lệ và ngoại lệ chính tả của `Broccoli` vẫn được giữ nguyên để toàn bộ ảnh hạt giống hiển thị đúng.
3. **Given** một đơn hàng yêu cầu cây trồng, kho báu hoặc tài nguyên không thuộc nhóm chế tạo (ví dụ `Sunflower`, `Crab`, `Old Bottle`, `Saltwort`), **When** hệ thống tạo danh sách biểu tượng cho vật phẩm đó, **Then** hệ thống không chèn các đường dẫn của nhóm chế tạo đứng trước đường dẫn ảnh thật của vật phẩm.
4. **Given** bảng đơn hàng hiển thị phần thưởng xu, `Fish Oil`, `Giant Isopod` hoặc các tài nguyên thu thập mới (`Acorn`, `Ruffroot`, `Moonfur`, `Chewed Bone`, `Ribbon`, `Frost Pebble`, `Fossil Shell`, `Wild Grass`), **When** biểu tượng được nạp, **Then** ảnh hiển thị chính xác theo kho tài nguyên hiện hành của game.

---

### User Story 2 - Hiển thị biểu tượng riêng biệt cho 76 loại cá ủ (Aged & Prime Aged) (Priority: P1)

Khi đơn hàng hoặc danh sách vật phẩm yêu cầu cá đã ủ (`Aged` hoặc `Prime Aged` của 38 loài cá), giao diện hiển thị đúng biểu tượng riêng của từng biến thể cá ủ thay vì hiển thị ảnh cá tươi thông thường, giúp người chơi phân biệt ngay bằng mắt cá tươi, cá ủ thường và cá ủ cao cấp. Nếu ảnh cá ủ gặp sự cố tải, hệ thống tự động dự phòng về biểu tượng cá tươi tương ứng.

**Why this priority**: Phân biệt trực quan giữa cá tươi, `Aged` và `Prime Aged` giúp người chơi kiểm soát nhanh đơn hàng có yêu cầu cá ủ mà không phải đọc kỹ từng chữ nhỏ.

**Independent Test**: Có thể kiểm thử độc lập bằng cách duyệt toàn bộ 38 loài cá với cả 2 tiền tố `Aged` và `Prime Aged` (tổng 76 biến thể); xác nhận mỗi biến thể trả về biểu tượng cá ủ riêng làm ưu tiên đầu và ảnh cá tươi tương ứng làm dự phòng kế tiếp.

**Acceptance Scenarios**:

1. **Given** đơn hàng yêu cầu một trong 38 loài cá ở trạng thái `Aged` (ví dụ `Aged Anchovy`, `Aged Sea Horse`, `Aged Football fish`, `Aged Napoleanfish`), **When** hệ thống dựng biểu tượng vật phẩm, **Then** biểu tượng ưu tiên đầu tiên là ảnh riêng của biến thể `Aged` tương ứng.
2. **Given** đơn hàng yêu cầu một trong 38 loài cá ở trạng thái `Prime Aged` (ví dụ `Prime Aged Whale Shark`, `Prime Aged Cobia`, `Prime Aged Weakfish`), **When** hệ thống dựng biểu tượng vật phẩm, **Then** biểu tượng ưu tiên đầu tiên là ảnh riêng của biến thể `Prime Aged` tương ứng.
3. **Given** nguồn ảnh riêng của cá ủ tạm thời không tải được, **When** giao diện chuyển sang biểu tượng dự phòng, **Then** biểu tượng cá tươi tương ứng của loài cá đó được hiển thị sạch sẽ mà không làm trống ô ảnh.

---

### User Story 3 - Ưu tiên tải nhanh từ máy chủ tài nguyên chính của game & khớp 100% nhóm chế tạo, nấu ăn, lên men, hoa (Priority: P2)

Mọi vật phẩm có sẵn biểu tượng trên máy chủ tài nguyên chính của game được ưu tiên tải từ nguồn chính đó trước để tải nhanh và ổn định cùng tên miền, kèm nguồn kho tài nguyên gốc làm dự phòng khi cần. Đối với những vật phẩm chỉ tồn tại ở kho tài nguyên gốc (không có trên máy chủ tài nguyên chính), hệ thống dùng thẳng kho tài nguyên gốc làm nguồn chính để tránh lỗi nạp. Toàn bộ vật phẩm chế tạo (vật liệu, búp bê, giường, gấu bông), món nấu ăn, công thức lên men, cá thường và hoa đều khớp hoàn toàn với kho tài nguyên hiện hành của game.

**Why this priority**: Ưu tiên máy chủ tài nguyên chính giúp giảm độ trễ hiển thị và tránh bị giới hạn băng thông từ nguồn ngoài, đồng thời đảm bảo độ chính xác xuyên suốt mọi phân hệ trên bảng điều khiển.

**Independent Test**: Có thể kiểm thử độc lập bằng cách kiểm tra danh sách nguồn ưu tiên của các vật phẩm có mặt trên máy chủ tài nguyên chính (xu, `Fish Oil`, `Giant Isopod`, nhóm giáp xác, kho báu, tài nguyên cơ bản, vật liệu chế tạo) và nhóm chỉ có trên kho tài nguyên gốc (`Celestine`, `Lunara`, `Duskberry`, `Seaweed`, `Old Bottle`, `Camel Bone`, món ăn, công thức lên men, hoa, búp bê, gấu bông).

**Acceptance Scenarios**:

1. **Given** một vật phẩm có mặt trên máy chủ tài nguyên chính của game (như xu thưởng, `Fish Oil`, `Giant Isopod`, `Crab`, `Cushion`, `Timber`, `Basic Bed`, `Egg`, `Milk`, `Wood`, `Stone`), **When** hệ thống tạo danh sách biểu tượng, **Then** nguồn máy chủ tài nguyên chính luôn đứng ở vị trí ưu tiên đầu tiên.
2. **Given** một vật phẩm chỉ tồn tại ở kho tài nguyên gốc mà không có trên máy chủ tài nguyên chính (như `Celestine`, `Lunara`, `Duskberry`, `Seaweed`, `Old Bottle`, `Camel Bone`, cá ủ, búp bê, gấu bông), **When** hệ thống tạo danh sách biểu tượng, **Then** hệ thống trỏ thẳng sang kho tài nguyên gốc mà không thử nạp trước một đường dẫn không tồn tại.
3. **Given** toàn bộ danh sách vật phẩm thuộc nhóm chế tạo, nấu ăn, lên men, cá thường và hoa, **When** đối chiếu với kho tài nguyên gốc hiện hành, **Then** 100% vật phẩm khớp chính xác cả tên tệp lẫn định dạng ảnh.

---

### User Story 4 - Kiểm chứng tự động đối chiếu kho ảnh cục bộ & quản lý kho lưu trữ gọn nhẹ (Priority: P3)

Hệ thống bổ sung bài kiểm tra tự động đối chiếu toàn bộ biểu tượng vật phẩm do công cụ sinh ra với kho tài nguyên tham chiếu cục bộ để ngăn chặn sớm mọi đường dẫn sai, thiếu ảnh hoặc sai định dạng trước mỗi lần phát hành. Trên các môi trường không có sẵn kho tài nguyên cục bộ, bài kiểm tra này tự bỏ qua an toàn mà không làm lỗi dây chuyền kiểm thử chung. Đồng thời, kho ảnh tham chiếu cục bộ dung lượng lớn được loại trừ khỏi phạm vi quản lý phiên bản để giữ kho mã nguồn nhẹ và sạch.

**Why this priority**: Giúp duy trì độ chính xác biểu tượng lâu dài qua các bản cập nhật sau của game mà không phải kiểm tra thủ công từng món, đồng thời không làm phình to dung lượng kho mã nguồn.

**Independent Test**: Có thể kiểm thử độc lập bằng cách chạy bộ kiểm tra tự động trên máy có sẵn kho tài nguyên tham chiếu cục bộ (phải đạt 100% khớp, 0 lỗi), mô phỏng trường hợp không có kho tài nguyên cục bộ (tự bỏ qua an toàn, 0 lỗi), và kiểm tra trạng thái quản lý phiên bản để chắc chắn kho ảnh cục bộ không xuất hiện trong danh sách tệp chưa theo dõi.

**Acceptance Scenarios**:

1. **Given** máy phát triển có sẵn kho tài nguyên tham chiếu cục bộ, **When** chạy bộ kiểm tra tự động, **Then** 100% đường dẫn biểu tượng của đơn hàng, chế tạo, nấu ăn, lên men, cá thường, 76 cá ủ, trái cây, hoa và hạt giống đều được đối chiếu tồn tại và đạt 0 lỗi.
2. **Given** môi trường chạy kiểm tra không có sẵn kho tài nguyên tham chiếu cục bộ, **When** chạy bộ kiểm tra tự động, **Then** bài kiểm tra đối chiếu tự động bỏ qua sạch sẽ mà không báo thất bại.
3. **Given** kho tài nguyên tham chiếu cục bộ tồn tại trên máy phát triển, **When** kiểm tra trạng thái kho quản lý phiên bản, **Then** thư mục ảnh tham chiếu cục bộ được loại trừ hoàn toàn và không xuất hiện trong danh sách tệp chờ lưu phiên bản.

---

### Edge Cases

- **Tên vật phẩm chứa khoảng trắng hoặc ký tự đặc biệt**: Các tên như `Crystal Leaf`, `Crystal Leaf Seed`, `Ocean's Treasure`, `Goblin's Treat`, `Fish n Chips`, `Sea Horse`, `Football fish`, `Napoleanfish` phải được chuẩn hóa nhất quán, không tạo khoảng trắng thô trong đường dẫn ảnh.
- **Ngoại lệ chính tả giữa tên hiển thị và tên tài nguyên gốc**: Các ngoại lệ như `Broccoli`, `Sizzle Doll`, `Cluck Doll`, `Jacuzzi Bear`, `Floral Bed`, `Cobia`, `Weakfish`, `Pizza Margherita`, `Honey Cheddar` phải giữ nguyên ánh xạ chính xác đã xác nhận.
- **Nguồn ảnh chính tạm thời gián đoạn**: Khi máy chủ tài nguyên chính hoặc ảnh cá ủ không tải được, giao diện tự rơi về nguồn dự phòng hoặc ký hiệu thay thế gọn gàng mà không làm vỡ bố cục thẻ.
- **Môi trường không có kho ảnh cục bộ**: Bài kiểm tra đối chiếu tự bỏ qua có ghi chú rõ lý do, không ảnh hưởng tới các bài kiểm tra chức năng khác.
- **Vật phẩm chế tạo mở rộng**: Các búp bê, giường và gấu bông mới có trong kho tài nguyên gốc (như `Bloom Doll`, `Salt Doll`, `Mouse Doll`, `Bigfin Doll`, `Buzz Doll`, `Cosmo Doll`, `Crude Doll`, `Dune Doll`, `Ember Doll`, `Frosty Doll`, `Gilded Doll`, `Grubby Doll`, `Nefari Doll`, `Solar Doll`, `Double Bed`, `Messy Bed`, `Pearl Bed`, `Pet Bed`, `Salt Crystal Bed`) phải tự khớp đúng vị trí mà không phát sinh nhầm sang nhóm khác.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI sửa đúng biểu tượng cho toàn bộ vật phẩm đơn hàng bị sai hoặc thiếu đã xác nhận gồm: `Seaweed`, `Celestine`, `Lunara`, `Duskberry`, `Crab`, `Old Bottle`, `Camel Bone`, `Pearl`, `Pipi`, `Starfish`, `Coral`, `Sea Cucumber`, `Clam Shell`, `Sand`, `Pirate Bounty`, `Acorn`, `Ruffroot`, `Moonfur`, `Chewed Bone`, `Ribbon`, `Frost Pebble`, `Fossil Shell`, `Wild Grass`, `Giant Isopod`, `Fish Oil` và xu thưởng.
- **FR-002**: Hệ thống PHẢI chuẩn hóa khoảng trắng trong tên hạt giống và nông sản (`Crystal Leaf Seed`, `Saltwort Seed`, `Crystal Leaf`, `Saltwort`) đồng thời bảo toàn ngoại lệ chính tả của `Broccoli` để biểu tượng hiển thị chính xác không chứa khoảng trắng lỗi.
- **FR-003**: Hệ thống KHÔNG ĐƯỢC thử tải biểu tượng của danh mục chế tạo cho các vật phẩm không thuộc nhóm chế tạo (cây trồng, kho báu, tài nguyên, cá) khi dựng danh sách biểu tượng đơn hàng.
- **FR-004**: Hệ thống PHẢI hiển thị biểu tượng riêng biệt cho toàn bộ 76 biến thể cá ủ (`Aged` và `Prime Aged` của 38 loài cá) làm ưu tiên đầu tiên, kèm biểu tượng cá tươi tương ứng làm phương án dự phòng.
- **FR-005**: Hệ thống PHẢI ưu tiên máy chủ tài nguyên chính của game làm nguồn ảnh đầu tiên cho mọi vật phẩm có mặt trên máy chủ đó, và dùng kho tài nguyên gốc cho các vật phẩm chỉ tồn tại ở kho gốc hoặc làm nguồn dự phòng kế tiếp.
- **FR-006**: Hệ thống PHẢI bảo đảm độ khớp 100% so với kho tài nguyên hiện hành cho toàn bộ biểu tượng thuộc nhóm chế tạo (vật liệu, búp bê, giường, gấu bông), nấu ăn, lên men, cá thường, trái cây và hoa.
- **FR-007**: Khi tất cả các nguồn ảnh của một vật phẩm đều không tải được, giao diện PHẢI giữ nguyên cơ chế hiển thị ký hiệu thay thế gọn gàng mà không làm lệch bố cục.
- **FR-008**: Hệ thống PHẢI bổ sung bài kiểm tra tự động đối chiếu toàn bộ danh sách biểu tượng vật phẩm sinh ra với kho tài nguyên tham chiếu cục bộ để phát hiện ngay mọi đường dẫn không tồn tại hoặc sai định dạng.
- **FR-009**: Bài kiểm tra đối chiếu tự động PHẢI tự bỏ qua an toàn (0 lỗi) khi chạy trên môi trường không có sẵn kho tài nguyên tham chiếu cục bộ.
- **FR-010**: Dự án PHẢI loại trừ thư mục kho tài nguyên ảnh tham chiếu cục bộ khỏi phạm vi theo dõi của hệ thống quản lý phiên bản mã nguồn.
- **FR-011**: Mọi thay đổi PHẢI bảo toàn 100% hành vi nghiệp vụ, bố cục bảng điều khiển, biểu tượng cảm xúc hiện có trên các nút/tab và toàn bộ bộ kiểm thử hiện hữu.

### Key Entities

- **Biểu tượng vật phẩm**: Ánh xạ từ tên vật phẩm tiếng Anh gốc của game sang danh sách có thứ tự ưu tiên gồm nguồn ảnh chính và các nguồn ảnh dự phòng.
- **Biến thể cá ủ**: Hai trạng thái ủ (`Aged` và `Prime Aged`) gắn với 38 loài cá, mỗi trạng thái có biểu tượng riêng phân biệt với cá tươi.
- **Nguồn phân phối tài nguyên**: Hai nguồn tài nguyên ảnh hợp lệ gồm máy chủ tài nguyên chính của game (ưu tiên khi có sẵn) và kho tài nguyên gốc (dùng cho vật phẩm đặc thù hoặc làm dự phòng).
- **Kho tài nguyên tham chiếu cục bộ**: Bộ ảnh và danh mục đường dẫn tham chiếu đặt tại máy phát triển để kiểm chứng tự động độ khớp 100%, không đưa vào kho quản lý phiên bản mã nguồn.

### Out of Scope

- Không thay đổi các biểu tượng cảm xúc trang trí trên tab, nút thao tác hoặc tiêu đề thẻ của bảng điều khiển (giữ nguyên giao diện hiện tại).
- Không thay đổi logic nghiệp vụ của đơn hàng, chế tạo, nấu ăn, lên men, trồng trọt, câu cá hay xử lý CAPTCHA.
- Không đẩy thư mục kho ảnh tham chiếu cục bộ lên kho lưu trữ mã nguồn chia sẻ.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% vật phẩm trong các nhóm đã rà soát (đơn hàng, kho báu, tài nguyên, trái cây, hạt giống sự kiện, nấu ăn, lên men, chế tạo, hoa, cá thường) khớp chính xác với kho tài nguyên gốc hiện hành, đạt 0 đường dẫn lỗi và 0 khoảng trắng sai.
- **SC-002**: 100% trong số 76 biến thể cá ủ (`38 Aged` + `38 Prime Aged`) trả về đúng biểu tượng cá ủ riêng làm nguồn ưu tiên đầu tiên và biểu tượng cá tươi tương ứng làm dự phòng.
- **SC-003**: 0 yêu cầu tải ảnh nhầm sang danh mục chế tạo phát sinh đối với các vật phẩm đơn hàng thuộc nhóm cây trồng, kho báu, tài nguyên hoặc cá.
- **SC-004**: 100% vật phẩm có mặt trên máy chủ tài nguyên chính của game được ưu tiên tải từ máy chủ chính trước.
- **SC-005**: Bài kiểm tra tự động đạt 100% PASS khi có kho tài nguyên cục bộ và tự bỏ qua sạch sẽ (0 fail) khi không có kho tài nguyên cục bộ, đồng thời toàn bộ bộ kiểm thử hiện hữu tiếp tục đạt 100% PASS.
- **SC-006**: Thư mục kho tài nguyên ảnh cục bộ không xuất hiện trong danh sách tệp chưa theo dõi của hệ thống quản lý phiên bản.

## Assumptions

- Kho tài nguyên tham chiếu cục bộ trên máy phát triển phản ánh chính xác cấu trúc tài nguyên ảnh hiện hành của phiên bản game.
- Tên vật phẩm trong toàn bộ ánh xạ biểu tượng giữ nguyên tiếng Anh gốc của game; thông báo lỗi và mô tả nghiệp vụ dùng tiếng Việt có dấu.
- Các biểu tượng dự phòng ở giao diện khi mất mạng vẫn giữ nguyên cơ chế hiện có để đảm bảo tính ổn định bố cục.
