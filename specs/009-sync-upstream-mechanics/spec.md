# Feature Specification: Đồng bộ cơ chế Weather nhiều ngày, Tornado khóa công trình, Pet Food Rebalance & Cooking Boost Windows

**Feature Branch**: `009-sync-upstream-mechanics`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "Đồng bộ cơ chế mới từ repo gốc sunflower-land (tới v3.2.2) đã thống nhất qua /grill-me: (1) Hệ thống Weather mới & Multi-day Threats (Great Freeze khóa ô đất 2–3 ngày có kiểm tra Winter Guardian/Thaw Stone; Tornado khóa toàn bộ 12 công trình sản xuất trong 2–3 ngày có kiểm tra Autumn Guardian/Balk); (2) Pet Food Rebalance (bổ sung 3 món Hard Truffle bị thiếu và tie-break sắp xếp theo XP thực tế từng món); (3) Cooking Queue Boost Windows & Golden Shrine trên bản đồ mới (tính mốc chín nối tiếp theo các buff tốc độ kể cả khi chưa mở hộp thoại bếp); (4) Giữ nguyên các đường tương thích dự phòng vô hại."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tránh thao tác lên ô đất bị đóng băng trong đợt Great Freeze kéo dài nhiều ngày (Priority: P1)

Người chơi treo bot xuyên qua đợt thiên tai Great Freeze (kéo dài 2–3 ngày) không bị bot cố thu hoạch hoặc gieo hạt vào các ô đất đang bị đóng băng. Khi trang trại có Winter Guardian đặt sẵn trước thời điểm bắt đầu đợt hoặc có Thaw Stone còn hiệu lực đang đặt trên đảo, toàn bộ các ô đất vẫn hoạt động bình thường.

**Why this priority**: Trong hệ thống thời tiết nhiều ngày mới, nếu bot chỉ coi Great Freeze kéo dài 24 giờ hoặc không kiểm tra đúng lịch dự báo thời tiết và vật phẩm bảo vệ, bot sẽ liên tục cố tương tác vào ô đất đang bị khóa ở ngày thứ 2–3 và phát sinh lỗi lặp lại.

**Independent Test**: Có thể kiểm thử độc lập bằng trạng thái trang trại đang ở ngày thứ 2 của đợt Great Freeze với danh sách ô đất bị đóng băng; xác nhận các ô bị đóng băng được bỏ qua khi không có bảo vệ và được mở lại khi có Winter Guardian hoặc Thaw Stone hợp lệ.

**Acceptance Scenarios**:

1. **Given** đợt Great Freeze đang diễn ra ở ngày thứ 2 hoặc thứ 3 (quá 24 giờ kể từ lúc bắt đầu) và trang trại không có Winter Guardian hay Thaw Stone hợp lệ, **When** bot quét các ô đất để thu hoạch hoặc gieo hạt, **Then** mọi ô đất thuộc danh sách đóng băng của đợt đều bị bỏ qua, trong khi các ô không nằm trong danh sách vẫn thu hoạch và gieo trồng bình thường.
2. **Given** đợt Great Freeze đang diễn ra và trang trại có Winter Guardian có mặt ngay tại thời điểm bắt đầu đợt, HOẶC có Thaw Stone đang đặt trên đảo và chưa bị tiêu hao cho đợt trước, **When** bot quét các ô đất, **Then** không ô đất nào bị đánh dấu đóng băng và toàn bộ ô đất hoạt động bình thường.
3. **Given** đợt Great Freeze đang diễn ra và trên đảo chỉ có một Thaw Stone từng được sử dụng ở một đợt băng giá trước đó nhưng chưa được làm mới, **When** bot đánh giá trạng thái bảo vệ, **Then** Thaw Stone đó không được tính là đang bảo vệ và các ô đất trong danh sách đóng băng tiếp tục bị bỏ qua.

---

### User Story 2 - Tự động bỏ qua công trình sản xuất bị Tornado khóa trong suốt đợt bão (Priority: P1)

Khi đợt Tornado diễn ra (kéo dài 2–3 ngày) và chọn vô hiệu hóa một phần công trình sản xuất trên đảo — gồm Crafting Box, Fire Pit, Kitchen, Bakery, Deli, Smoothie Shack, Fish Market, Compost Bin, Turbo Composter, Premium Composter, Aging Shed và Hen House — bot nhận diện chính xác công trình nào đang bị khóa, bỏ qua an toàn thay vì mở giao diện hoặc gửi thao tác gây lỗi, đồng thời hiển thị trạng thái tiếng Việt rõ ràng.

**Why this priority**: Tornado khóa ngẫu nhiên tới 30% công trình sản xuất trong nhiều ngày; nếu bot chỉ kiểm tra riêng Crafting Box trong 24 giờ đầu thì 11 loại công trình còn lại (và Crafting Box ở ngày thứ 2–3) sẽ liên tục vấp lỗi vô hiệu hóa khi treo máy.

**Independent Test**: Có thể kiểm thử độc lập bằng trạng thái trang trại có đợt Tornado đang chạy ở ngày thứ 2–3 với danh sách công trình bị chọn; xác nhận từng loại công trình bị chọn đều bị bỏ qua an toàn kèm thông báo tiếng Việt, còn công trình không bị chọn hoặc được Autumn Guardian / Balk bảo vệ vẫn vận hành bình thường.

**Acceptance Scenarios**:

1. **Given** đợt Tornado đang diễn ra ở ngày thứ 2 hoặc thứ 3, không có Autumn Guardian hay Balk hợp lệ bảo vệ, và một công trình (ví dụ Fire Pit, Compost Bin, Aging Shed, Hen House hoặc Crafting Box) nằm trong danh sách bị Tornado chọn, **When** đến lượt bot xử lý công trình đó, **Then** bot không mở giao diện và không gửi thao tác tới công trình đó, đồng thời cập nhật trạng thái tiếng Việt thông báo công trình đang bị khóa bởi bão Tornado.
2. **Given** đợt Tornado đang diễn ra nhưng trang trại có Autumn Guardian có mặt tại thời điểm bắt đầu đợt, HOẶC có Balk đang đặt và còn hiệu lực, **When** bot kiểm tra các công trình sản xuất, **Then** toàn bộ công trình được coi là không bị khóa và vận hành bình thường.
3. **Given** đợt Tornado đang diễn ra không được bảo vệ và một công trình KHÔNG nằm trong danh sách bị Tornado chọn, **When** đến lượt bot xử lý công trình đó, **Then** công trình đó vẫn hoạt động bình thường.
4. **Given** đợt Tornado vừa kết thúc, **When** bot chạy lượt kiểm tra tiếp theo, **Then** các công trình từng bị khóa tự động được mở lại và hoạt động bình thường.

---

### User Story 3 - Nhận diện đủ món ăn thú cưng mới & sắp xếp ưu tiên theo XP thực tế từng món (Priority: P2)

Sau bản cân bằng thức ăn thú cưng, thú cưng có thể yêu cầu thêm 3 món Truffle ở nhóm Hard (`Ember-Roasted Truffle Potatoes`, `Truffle Cake`, `Creamy Truffle Risotto`) và mỗi món có giá trị XP cơ bản riêng. Bot nhận diện đầy đủ cả 3 món mới này trong danh sách cấu hình/lọc thức ăn thú cưng, và khi sắp xếp thứ tự cho ăn theo chế độ ưu tiên dễ hoặc ưu tiên khó sẽ dùng XP thực tế của từng món làm tiêu chí phân thứ tự phụ trong cùng nhóm độ khó.

**Why this priority**: Thiếu 3 món Truffle khiến bot bỏ sót yêu cầu hợp lệ của thú cưng khi gặp các món này; ngoài ra khi các món trong cùng một nhóm độ khó có mức XP chênh lệch lớn (ví dụ 150 XP so với 515 XP ở nhóm Hard), việc phân thứ tự theo XP thực tế giúp tối ưu đúng mục tiêu tiết kiệm (ưu tiên dễ) hoặc lên cấp nhanh (ưu tiên khó).

**Independent Test**: Có thể kiểm thử độc lập bằng danh sách yêu cầu của thú cưng có chứa 3 món Truffle mới và nhiều món cùng nhóm độ khó khác nhau; xác nhận cả 3 món được nhận diện ở nhóm Hard và thứ tự sau khi sắp xếp tuân đúng chiều XP tăng dần (chế độ dễ) hoặc giảm dần (chế độ khó).

**Acceptance Scenarios**:

1. **Given** thú cưng yêu cầu `Ember-Roasted Truffle Potatoes`, `Truffle Cake` hoặc `Creamy Truffle Risotto` và người chơi đã bật món đó trong cấu hình thức ăn thú cưng, **When** bot lọc danh sách món cho thú cưng ăn, **Then** món đó được nhận diện là món nhóm Hard hợp lệ và được đưa vào luồng cho ăn/nấu như các món khác.
2. **Given** thú cưng có nhiều món hợp lệ cùng nhóm độ khó (ví dụ nhóm Easy có món 10 XP và món 30 XP, hoặc nhóm Hard có món 150 XP và 515 XP) và người chơi chọn chế độ ưu tiên dễ, **When** bot sắp xếp danh sách món cho ăn, **Then** món có XP thực tế thấp hơn được ưu tiên chọn trước trong cùng nhóm độ khó.
3. **Given** thú cưng có nhiều món hợp lệ cùng nhóm độ khó và người chơi chọn chế độ ưu tiên khó, **When** bot sắp xếp danh sách món cho ăn, **Then** món có XP thực tế cao hơn được ưu tiên chọn trước trong cùng nhóm độ khó.

---

### User Story 4 - Nhận diện đúng mốc hoàn thành hàng đợi nấu ăn khi có buff tốc độ đặt trực tiếp (Priority: P2)

Người chơi có các buff tốc độ nấu ăn đang hiệu lực hoặc mới đặt sau khi đã bỏ món vào bếp (`Super Totem`, `Time Warp Totem`, `Gourmet Hourglass`, `Legendary Shrine`, `Boar Shrine`, `Golden Shrine`, và dầu nấu ăn khi công trình sử dụng bình dầu). Dù hộp thoại bếp chưa từng được mở, bot vẫn tính chính xác mốc hoàn thành nối tiếp của toàn bộ hàng đợi nấu ăn trên 5 nhà bếp để vào thu món sớm và giải phóng ô nấu kịp thời.

**Why this priority**: Trên bản đồ mới, giao diện hộp thoại bếp không được gắn sẵn khi đóng nên việc chỉ đọc mốc hoàn thành lưu tĩnh ban đầu khiến bot bỏ lỡ toàn bộ phần thời gian được rút ngắn khi đặt thêm `Golden Shrine`, `Boar Shrine`, `Gourmet Hourglass`, `Legendary Shrine` hoặc `Totem` giữa chừng.

**Independent Test**: Có thể kiểm thử độc lập bằng hàng đợi nấu ăn gồm 1 đến 4 món nối tiếp kèm các tổ hợp buff đặt giữa chừng (bao gồm `Golden Shrine`, `Boar Shrine`, `Gourmet Hourglass`, `Legendary Shrine`, `Super Totem`, `Time Warp Totem` và dầu nấu ăn) khi hộp thoại bếp đang đóng; xác nhận mốc sẵn sàng thu, thời gian chờ kế tiếp và trạng thái đầy hàng đợi khớp mốc thực tế của game.

**Acceptance Scenarios**:

1. **Given** một món đang nấu trong 5 nhà bếp (`Fire Pit`, `Kitchen`, `Bakery`, `Deli`, `Smoothie Shack`) và người chơi đặt thêm `Golden Shrine`, `Boar Shrine`, `Gourmet Hourglass`, `Legendary Shrine` hoặc `Totem` sau lúc bắt đầu nấu trong khi hộp thoại bếp đang đóng, **When** đến mốc hoàn thành thực tế sau khi đã rút ngắn bởi buff, **Then** bot nhận diện món đã sẵn sàng thu và không chờ đến mốc lưu tĩnh ban đầu.
2. **Given** hàng đợi nấu ăn có nhiều món xếp nối tiếp nhau (tối đa 4 ô khi có VIP) cùng đồng thời có nhiều buff hiệu lực, **When** bot tính mốc hoàn thành của từng món trong hàng đợi, **Then** món đứng sau nối tiếp từ mốc hoàn thành thực tế đã áp boost của món đứng trước; hai Totem không chồng nhân đôi với nhau và `Boar Shrine` không chồng nhân đôi với `Golden Shrine`.
3. **Given** `Fish Market` đang có đơn chế biến trong hàng đợi, **When** bot kiểm tra trạng thái sẵn sàng và thời gian chờ của `Fish Market`, **Then** `Fish Market` giữ nguyên mốc hoàn thành lưu sẵn của game (không áp bộ nhân tốc độ của 5 nhà bếp), đồng thời vẫn chịu chặn nếu bị Tornado khóa.

---

### Edge Cases

- Đợt Great Freeze hoặc Tornado kéo dài sang ngày thứ 2 hoặc ngày thứ 3 (quá 24 giờ kể từ lúc bắt đầu): trạng thái khóa ô đất và khóa công trình phải duy trì chính xác cho đến đúng mốc kết thúc của đợt.
- Vật phẩm chống thiên tai (`Thaw Stone` hoặc `Balk`) từng được tiêu hao cho một đợt thiên tai trước đó và chưa được làm mới: không được tính là đang bảo vệ đợt hiện tại.
- Vật phẩm chống thiên tai (`Thaw Stone` hoặc `Balk`) được người chơi đặt xuống giữa lúc đợt thiên tai đang diễn ra: bảo vệ có hiệu lực ngay cho phần thời gian còn lại của đợt, mở khóa ô đất/công trình ngay lập tức.
- Season Guardian (`Winter Guardian` hoặc `Autumn Guardian`) được đặt xuống *sau* thời điểm đợt thiên tai đã bắt đầu: không bảo vệ đợt đang chạy (chỉ Guardian có mặt ngay tại thời điểm bắt đầu đợt mới bảo vệ).
- Một loại công trình có nhiều bản sao trên đảo: chỉ coi loại công trình đó bị vô hiệu hóa hoàn toàn khi mọi bản sao đang đặt trên đảo (hoặc mọi bản sao hiện có nếu chưa đặt bản nào) đều nằm trong danh sách bị Tornado chọn; nếu còn ít nhất một bản sao đang đặt không bị chọn thì vẫn cho phép hoạt động.
- Tài khoản vẫn còn dữ liệu sự kiện theo định dạng lịch cũ (legacy calendar) khi chưa có dữ liệu lịch dự báo thời tiết mới: vẫn rơi về kiểm tra tương thích ngược mà không gây lỗi.
- Nhiều món ăn thú cưng trong cùng một nhóm độ khó có biên độ XP rộng (ví dụ 10–30 XP ở nhóm Easy, 50–135 XP ở nhóm Medium, 150–515 XP ở nhóm Hard): thứ tự sắp xếp phải ổn định và nhất quán theo XP thực tế.
- Món ăn cũ trong hàng đợi nấu ăn không có thông tin thời lượng gốc hoặc bị mất mốc bắt đầu của món đứng trước: phải rơi về mốc hoàn thành lưu sẵn một cách an toàn, không sinh giá trị thời gian không hợp lệ.
- Dữ liệu cấu hình đã lưu và bản sao lưu cấu hình từ phiên bản trước: phải tải lại nguyên vẹn mà không làm mất lựa chọn người dùng hay yêu cầu thiết lập lại.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI đọc khoảng thời gian hiệu lực thực tế `[bắt đầu, kết thúc)` của các đợt thời tiết từ lịch dự báo thời tiết hiện hành (hỗ trợ cả đợt 1 ngày và đợt nhiều ngày kéo dài 2–3 ngày) thay vì giả định độ dài cố định 24 giờ.
- **FR-002**: Hệ thống PHẢI xác định trạng thái bảo vệ của một đợt thiên tai dựa trên đúng hai nguồn: (a) Season Guardian tương ứng với mùa tại thời điểm bắt đầu đợt có mặt ngay lúc đợt bắt đầu (đang đặt hoặc còn ghi nhận trong lịch sử buff), hoặc (b) vật phẩm chống thiên tai tương ứng (`Thaw Stone` cho Great Freeze, `Balk` cho Tornado) đang đặt trên đảo và chưa bị tiêu hao cho một đợt khác trước đó.
- **FR-003**: Hệ thống PHẢI bỏ qua mọi thao tác thu hoạch và gieo trồng trên các ô đất nằm trong danh sách đóng băng của đợt Great Freeze đang diễn ra khi đợt đó không được bảo vệ, đồng thời duy trì đường kiểm tra dự phòng tương thích ngược với dữ liệu lịch sự kiện cũ khi lịch thời tiết mới không có.
- **FR-004**: Hệ thống PHẢI kiểm tra trạng thái bị khóa bởi đợt Tornado không được bảo vệ cho toàn bộ 12 loại công trình sản xuất mà bot quản lý: `Crafting Box`, `Fire Pit`, `Kitchen`, `Bakery`, `Deli`, `Smoothie Shack`, `Fish Market`, `Compost Bin`, `Turbo Composter`, `Premium Composter`, `Aging Shed` và `Hen House` (kèm tương thích ngược với dữ liệu Tornado cũ nếu có).
- **FR-005**: Khi một công trình đang bị Tornado vô hiệu hóa, hệ thống PHẢI bỏ qua an toàn mà không mở hộp thoại hay gửi thao tác tới công trình đó, đồng thời hiển thị thông báo trạng thái bằng tiếng Việt có dấu nêu rõ công trình đang bị khóa bởi bão Tornado.
- **FR-006**: Khi một loại công trình có nhiều bản sao, hệ thống CHỈ được coi loại công trình đó bị vô hiệu hóa hoàn toàn nếu toàn bộ bản sao đang đặt trên đảo (hoặc toàn bộ bản sao hiện có nếu chưa đặt bản nào) đều nằm trong danh sách bị Tornado chọn; nếu kiểm tra theo từng bản sao cụ thể thì xét riêng bản sao đó.
- **FR-007**: Hệ thống PHẢI bổ sung đầy đủ 3 món `Ember-Roasted Truffle Potatoes`, `Truffle Cake` và `Creamy Truffle Risotto` vào nhóm thức ăn Hard của thú cưng để chúng được hiển thị, lưu cấu hình, lọc và cho thú cưng ăn/nấu như các món ăn thú cưng khác.
- **FR-008**: Hệ thống PHẢI lưu bảng giá trị XP cơ bản theo từng món ăn yêu cầu của thú cưng (khớp bản cân bằng thức ăn thú cưng hiện hành của game) và sử dụng giá trị XP này làm tiêu chí sắp xếp phụ trong cùng nhóm độ khó: chế độ ưu tiên dễ sắp xếp XP tăng dần, chế độ ưu tiên khó sắp xếp XP giảm dần.
- **FR-009**: Hệ thống PHẢI tính mốc hoàn thành thực tế của hàng đợi nấu ăn trên 5 nhà bếp (`Fire Pit`, `Kitchen`, `Bakery`, `Deli`, `Smoothie Shack`) theo chuỗi nối tiếp dựa trên các khoảng hiệu lực của `Super Totem`, `Time Warp Totem`, `Gourmet Hourglass`, `Legendary Shrine`, `Boar Shrine`, `Golden Shrine` và bình dầu nấu ăn (nếu công trình đang dùng cơ chế tiêu thụ dầu), đảm bảo không cộng dồn hai Totem cùng lúc và không cộng dồn `Boar Shrine` với `Golden Shrine` cùng lúc.
- **FR-010**: Hệ thống PHẢI sử dụng mốc hoàn thành đã áp boost để xác định trạng thái sẵn sàng thu, thời gian chờ mốc kế tiếp và trạng thái đầy hàng đợi cho 5 nhà bếp kể cả khi hộp thoại bếp chưa từng được mở; đối với `Fish Market`, hệ thống PHẢI giữ nguyên mốc hoàn thành lưu sẵn của game.
- **FR-011**: Hệ thống KHÔNG ĐƯỢC thêm các tùy chọn bật/tắt dư thừa trên bảng điều khiển ngoài việc đồng bộ tự động 3 món ăn thú cưng mới vào danh sách món thú cưng hiện có, và PHẢI bảo toàn 100% tương thích ngược với dữ liệu cài đặt đã lưu cũng như bản sao lưu cấu hình.
- **FR-012**: Hệ thống PHẢI giữ nguyên các đường tương thích dự phòng vô hại đối với phiên bản giao diện và trạng thái game cũ nhằm tránh làm gián đoạn các kịch bản kiểm thử và vận hành hiện có.

### Key Entities *(include if feature involves data)*

- **Weather Threat Event (Đợt thiên tai thời tiết)**: Đại diện một sự kiện thời tiết có tên sự kiện (`greatFreeze`, `tornado`, v.v.), mốc bắt đầu và mốc kết thúc thực tế (có thể kéo dài 1 ngày hoặc 2–3 ngày).
- **Threat Protection Cover (Lớp bảo vệ thiên tai)**: Trạng thái bảo vệ của trang trại đối với một đợt thiên tai cụ thể, được xác định từ Season Guardian tương ứng mùa tại thời điểm bắt đầu đợt hoặc từ vật phẩm chống thiên tai đặt trên đảo kèm dấu mốc đã tiêu hao (nếu có).
- **Tornado Disabled Building (Công trình bị Tornado khóa)**: Danh sách các cặp `(tên công trình, mã định danh bản sao)` bị vô hiệu hóa gắn với mốc bắt đầu của một đợt Tornado cụ thể.
- **Pet Food Catalog Entry (Mục thức ăn thú cưng)**: Món ăn thú cưng kèm nhóm độ khó (`easy`, `medium`, `hard`) và giá trị XP cơ bản riêng của món đó sau cân bằng.
- **Cooking Queue Job (Món trong hàng đợi nấu ăn)**: Một lượt nấu trong công trình bếp gồm mốc bắt đầu (nếu là món neo đầu chuỗi hoặc nối tiếp từ món trước), thời lượng gốc, mốc hoàn thành lưu sẵn và tùy chọn mức tiêu thụ dầu nấu ăn.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% ô đất nằm trong danh sách đóng băng của đợt Great Freeze không được bảo vệ bị bỏ qua trong toàn bộ thời lượng 2–3 ngày của đợt, và 100% được mở lại ngay khi có bảo vệ hợp lệ hoặc ngay sau khi đợt kết thúc.
- **SC-002**: 0 thao tác lỗi bị gửi tới bất kỳ công trình nào trong 12 loại công trình sản xuất khi công trình đó đang bị đợt Tornado không được bảo vệ vô hiệu hóa suốt 2–3 ngày.
- **SC-003**: 100% các món ăn trong bảng cân bằng thức ăn thú cưng (bao gồm đủ 3 món Truffle mới ở nhóm Hard) được nhận diện, lọc và sắp xếp đúng theo thứ tự XP trong từng nhóm độ khó ở cả hai chế độ ưu tiên dễ và ưu tiên khó.
- **SC-004**: Mốc thời gian bot nhận diện món chín và giải phóng ô nấu trên 5 nhà bếp lệch không quá 1 giây so với mốc hoàn thành thực tế của game dưới mọi tổ hợp hợp lệ của Totem, Gourmet Hourglass, Legendary Shrine, Boar Shrine, Golden Shrine và bình dầu nấu ăn, kể cả khi hộp thoại bếp chưa từng được mở.
- **SC-005**: 100% cấu hình người dùng đã lưu và bản sao lưu từ phiên bản trước tải lại thành công không mất dữ liệu và không cần thao tác cài đặt lại.
- **SC-006**: 100% bộ kiểm thử tự động hiện có cùng toàn bộ các ca kiểm thử hồi quy mới cho 4 nhóm yêu cầu trên vượt qua hoàn toàn.

## Assumptions

- Phạm vi đợt cập nhật này chỉ tập trung đồng bộ 3 nhóm cơ chế đã kiểm tra (Weather nhiều ngày & Tornado khóa công trình, Pet Food Rebalance, Cooking Queue Boost Windows & Golden Shrine) và không mở rộng thêm tự động hóa cho các công trình chưa được bot hỗ trợ (như Barn, Greenhouse, Crop Machine, Cave, Terrarium).
- Hệ thống thông báo thời tiết mới của game hiển thị dạng biểu ngữ không chặn thao tác (non-blocking), trong khi luồng tự đóng thông báo sự kiện lịch cũ vẫn tiếp tục được giữ nguyên.
- Mọi tên vật phẩm, công trình và sự kiện của game giữ nguyên tiếng Anh gốc, còn toàn bộ trạng thái hiển thị và nhật ký hoạt động dành cho người dùng giữ tiếng Việt có dấu.
- Không bổ sung công tắc bật/tắt mới trên bảng điều khiển; mọi cải tiến bảo vệ Weather, sắp xếp XP thú cưng và tính giờ nấu ăn áp dụng tự động.
