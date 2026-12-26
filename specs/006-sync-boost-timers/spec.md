# Feature Specification: Đồng Bộ Tính Toán Thời Gian Hồi Tài Nguyên, Thú & Power Skills Theo Buff NFT / Shrine / Thời Tiết

**Feature Branch**: `006-sync-boost-timers`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "Rà soát và đồng bộ lại cách tính toán thời gian hồi tài nguyên & thú (Crop, Fruit, Tree, Stone, Flower, Greenhouse, Oil, Hen House/Barn) cùng điều kiện kích hoạt và thời gian hồi của Power Skills khi có sử dụng buff NFT, Totem, Hourglass, Pet Shrine, Golden Shrine, thời tiết (Flood, Sun Shower) và Skill Power, đối chiếu chuẩn theo mã nguồn hiện hành của Sunflower Land."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tính đúng thời hạn hiệu lực Totem, Hourglass, Shrine và Golden Shrine (Priority: P1)

Người chơi đặt các vật phẩm tăng tốc tạm thời (Totem, Hourglass, Pet Shrine) hoặc đặt Golden Shrine trên đảo, trong nhà hoặc trong phòng phụ muốn bot nhận diện đúng toàn bộ khoảng thời gian tăng tốc còn hiệu lực, nhờ đó thu hoạch, chặt gỗ, đào đá, hái hoa và chăm thú đúng lúc thay vì chờ trễ hàng giờ hoặc bỏ qua buff.

**Why this priority**: Sai thời hạn hiệu lực của Hourglass/Totem hoặc bỏ sót Golden Shrine khiến mọi phép tính thời gian chín/hồi trên toàn bộ farm bị lệch trực tiếp, gây mất hiệu quả buff trả phí hoặc bỏ lỡ lượt thu hoạch.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng trạng thái đảo có từng loại Totem, Hourglass, Pet Shrine hoặc Golden Shrine (kể cả đã gia hạn thêm thời gian hoặc đã gỡ bỏ giữa chừng) và xác nhận thời điểm sẵn sàng của tài nguyên khớp tuyệt đối với quy tắc thời hạn và hệ số tốc độ của game.

**Acceptance Scenarios**:

1. **Given** người chơi đặt Time Warp Totem (4 giờ), Harvest Hourglass (9 giờ), Orchard Hourglass (8 giờ), Ore Hourglass (5 giờ) hoặc Blossom Hourglass (12 giờ), **When** tài nguyên nằm trong khoảng thời gian tăng tốc sau mốc hết hạn cũ bị tính thiếu trước đây, **Then** bot vẫn áp dụng đúng hệ số tăng tốc cho đến hết toàn bộ thời hạn chuẩn của vật phẩm (bao gồm cả phần thời gian gia hạn thêm nếu có).
2. **Given** người chơi đặt các Shrine như Stag Shrine (7 ngày), Collie Shrine (7 ngày), Tortoise Shrine (7 ngày), Boar Shrine (7 ngày), Legendary Shrine (24 giờ) hoặc Obsidian Shrine (14 ngày), **When** bot xác định thời điểm sẵn sàng của tài nguyên hoặc thú tương ứng, **Then** cửa sổ hiệu lực của từng Shrine được áp dụng đầy đủ theo đúng thời hạn của game.
3. **Given** người chơi đặt Golden Shrine trên đảo (hoặc đã từng đặt trong lịch sử buff), **When** bot tính thời gian hồi cho tài nguyên hoặc thú thuộc phạm vi bất kỳ Pet Shrine nào (trừ Legendary Shrine và Trading Shrine) hoặc Obsidian Shrine, **Then** Golden Shrine được tính thay thế tương đương Shrine đó và không cộng dồn gấp đôi nếu đặt song song cùng Shrine gốc.
4. **Given** người chơi đặt Golden Shrine và cho gà ăn trong Hen House, **When** bot tính lượng thức ăn cần thiết cho mỗi lượt cho gà ăn, **Then** mức giảm 5% lượng thức ăn của Bantam Shrine vẫn được áp dụng đầy đủ mà không cần đặt thêm Bantam Shrine riêng.

---

### User Story 2 - Tính đúng ảnh hưởng của thời tiết Flood và Sun Shower trên mọi tài nguyên (Priority: P1)

Người chơi gặp sự kiện thời tiết Flood (làm chậm tốc độ hồi xuống một nửa khi không có vật phẩm bảo vệ) hoặc Sun Shower (tăng tốc độ lớn của hoa màu theo chế độ 1 ngày hoặc nhiều ngày) muốn bot ước lượng chính xác thời điểm sẵn sàng trên tất cả các loại tài nguyên bị ảnh hưởng, tránh bấm thu hoạch/chặt/đào quá sớm khi Flood hoặc chờ quá trễ khi Sun Shower.

**Why this priority**: Khi bị Flood trên cây gỗ, đá, cây ăn quả, hoa hoặc mỏ dầu mà bot không trừ tốc độ, bot sẽ liên tục cố tương tác vào tài nguyên chưa sẵn sàng; ngược lại khi có Sun Shower 1 ngày (2×/3×/4×) mà bot chỉ tính theo mức cũ (1.3×/1.6×/2×), bot sẽ thu hoạch hoa màu trễ hơn thực tế.

**Independent Test**: Có thể kiểm thử độc lập bằng cách đặt lịch dự báo thời tiết có Flood (có và không có Season Guardian hoặc Sandbag) và Sun Shower (dạng 1 ngày và dạng nhiều ngày, kết hợp Shade Cloth và Season Guardian), rồi đối chiếu thời điểm sẵn sàng của Crop, Fruit, Tree, Stone, Flower và Oil.

**Acceptance Scenarios**:

1. **Given** có sự kiện thời tiết Flood đang diễn ra và không được bảo vệ bởi Season Guardian hay Sandbag, **When** bot kiểm tra thời gian hồi của Crop, Fruit, Tree, Stone, Flower hoặc Oil, **Then** toàn bộ khoảng thời gian bị Flood không có bảo vệ được tính với tốc độ 0.5× (kéo dài gấp đôi thời gian tương ứng).
2. **Given** có sự kiện Flood nhưng người chơi đã đặt Season Guardian đúng mùa hoặc Sandbag phủ qua khoảng thời gian Flood, **When** bot kiểm tra thời gian hồi tài nguyên, **Then** khoảng thời gian được bảo vệ giữ nguyên tốc độ bình thường (không bị giảm xuống 0.5×).
3. **Given** có sự kiện Sun Shower dạng 1 ngày (theo mốc áp dụng của game hoặc thời lượng tối đa 24 giờ), **When** bot tính thời gian lớn của hoa màu, **Then** bot áp dụng đúng tốc độ 2× (không có vật phẩm hỗ trợ), 3× (có Shade Cloth hoặc Season Guardian), và 4× (có cả hai).
4. **Given** có sự kiện Sun Shower dạng nhiều ngày cũ (trước mốc chuyển đổi 1 ngày), **When** bot tính thời gian lớn của hoa màu, **Then** bot vẫn áp dụng đúng tốc độ tương ứng 1.3×, 1.6× và 2×.

---

### User Story 3 - Đồng bộ thời gian thức của thú theo từng loài và điều kiện kích hoạt Power Skills (Priority: P2)

Người chơi sử dụng Hen House, Barn và các Power Skills tự động (như Petal Blessed, Greenhouse Guru, Grease Lightning, Barnyard Rouse, Tree Blitz, Instant Growth, Salt Surge, Instant Gratification) muốn bot tính đúng thời gian thức của từng loài thú, điều kiện tài nguyên đang lớn/đang hồi của từng Power Skill và thời gian hồi chiêu của chính các Power Skill đó.

**Why this priority**: Sai Shrine cho từng loài thú hoặc sai bảng buff trong điều kiện Power Skills khiến bot kích hoạt nhầm kỹ năng khi tài nguyên thực tế đã chín xong, hoặc trì hoãn kích hoạt kỹ năng dù tài nguyên vẫn còn đang hồi.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo trạng thái cho từng loài thú (Chicken, Cow, Sheep, Pig) với Bantam Shrine, Collie Shrine và Golden Shrine, cùng trạng thái các luống hoa, chậu Greenhouse, mỏ dầu và lịch sử dùng Power Skill có đeo Luna's Crescent / Ascension Staff.

**Acceptance Scenarios**:

1. **Given** thú đang ngủ trong chuồng có dữ liệu thời lượng ngủ cơ bản, **When** bot tính thời điểm thức dậy, **Then** Chicken chỉ hưởng Bantam Shrine (1.35×), Cow và Sheep chỉ hưởng Collie Shrine (1.35×), Pig không hưởng Shrine ngủ nào, và cả Bantam lẫn Collie đều nhận thêm hiệu lực thay thế từ Golden Shrine (không hưởng Totem).
2. **Given** người chơi bật tự dùng Power Skill Petal Blessed, **When** bot kiểm tra xem còn luống hoa nào đang mọc hay không, **Then** bot chỉ tính cửa sổ tăng tốc từ Blossom Hourglass (1.35×), Moth Shrine (1.35×, gồm cả Golden Shrine) và Flood (0.5×), không áp dụng nhầm Super Totem, Time Warp Totem hay tên Shrine không tồn tại.
3. **Given** người chơi bật tự dùng Power Skill Greenhouse Guru, **When** bot kiểm tra các chậu đang trồng trong Greenhouse, **Then** bot áp dụng đầy đủ Super/Time Warp Totem (2×, không cộng dồn nhau), Tortoise Shrine (1.5×, gồm cả Golden Shrine), Harvest Hourglass (1.35× cho Rice và Olive), Orchard Hourglass (1.35× cho Grape) và phân bón Greenhouse Glow (1.25× theo từng chậu).
4. **Given** người chơi bật tự dùng Power Skill Grease Lightning, **When** bot kiểm tra các mỏ dầu đang hồi, **Then** bot tính đúng cửa sổ Stag Shrine (1.35×, gồm cả Golden Shrine) và Flood (0.5×).
5. **Given** người chơi đã mở khóa bất kỳ Power Skill nào trong 8 kỹ năng hỗ trợ (cấp 1–3) và có hoặc không trang bị Luna's Crescent (×0.5) / Ascension Staff (×0.9), **When** bot tính thời điểm kỹ năng hồi chiêu xong, **Then** thời điểm sẵn sàng khớp chính xác với bảng hồi chiêu theo cấp bậc và hệ số trang bị của game.

---

### Edge Cases

- Vật phẩm tăng tốc tạm thời bị gỡ bỏ sớm trước khi hết hạn (`removedAt` nhỏ hơn thời điểm hết hạn): cửa sổ hiệu lực phải kết thúc tại thời điểm gỡ bỏ, không kéo dài tới hạn ban đầu.
- Vật phẩm tăng tốc tạm thời được gia hạn thêm thời gian (`extendedMs` > 0): cửa sổ hiệu lực phải cộng đủ phần thời gian gia hạn.
- Người chơi đặt đồng thời Super Totem và Time Warp Totem (hoặc đặt cùng lúc Golden Shrine và một Pet Shrine gốc cùng loại): hai nguồn trùng vai trò phải được gộp chung một cửa sổ thay vì nhân tốc độ hai lần.
- Tài nguyên hoặc thú cũ không có sẵn thời lượng cơ bản (`baseDurationMs` trống): bot phải rơi về giá trị thời lượng mặc định theo loại tài nguyên hoặc mốc thời gian đã lưu của game mà không gây lỗi tính toán hay trả về giá trị không hợp lệ.
- Lịch sử buff (`boostHistory`) chứa nhiều khoảng chồng lấn nhau hoặc có bản ghi trùng với vật phẩm đang đặt: các khoảng cùng loại phải được gộp chuẩn xác trước khi nhân với các loại buff khác.
- Hoa màu, cây ăn quả, gỗ, đá, hoa, dầu hoặc thú đã được Power Skill làm chín/hồi tức thì (thời lượng cơ bản bằng 0): thời điểm sẵn sàng phải lập tức bằng mốc bắt đầu mà không bị Flood hay bất kỳ cửa sổ nào kéo dài thêm.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI sử dụng bảng thời hạn hiệu lực chuẩn của game cho tất cả các vật phẩm tăng tốc tạm thời: Time Warp Totem (4 giờ), Super Totem (7 ngày), Harvest Hourglass (9 giờ), Orchard Hourglass (8 giờ), Timber Hourglass (4 giờ), Ore Hourglass (5 giờ), Blossom Hourglass (12 giờ), Gourmet Hourglass (6 giờ), Fisher's Hourglass (4 giờ), Legendary Shrine (24 giờ), Obsidian Shrine (14 ngày), Trading Shrine (30 ngày), và 7 ngày cho toàn bộ các Pet Shrine còn lại bao gồm Sparrow, Toucan, Badger, Mole, Moth, Bantam, Fox, Stag, Collie, Tortoise và Boar Shrine.
- **FR-002**: Hệ thống PHẢI hỗ trợ Golden Shrine như nguồn hiệu lực thay thế cho Obsidian Shrine và toàn bộ Pet Shrine (ngoại trừ Legendary Shrine và Trading Shrine), bao gồm cả vị trí đang đặt hiện tại lẫn lịch sử đã đặt; khi Golden Shrine và Shrine gốc cùng hiện diện trong một khoảng thời gian, hai cửa sổ PHẢI được gộp chung để không nhân đôi tốc độ.
- **FR-003**: Hệ thống PHẢI tính Golden Shrine là điều kiện hợp lệ tương đương Bantam Shrine khi xác định mức giảm 5% chi phí thức ăn cho gà.
- **FR-004**: Hệ thống PHẢI áp dụng cửa sổ giảm tốc thời tiết Flood (0.5×) cho các khoảng thời gian Flood không được Season Guardian đúng mùa hoặc Sandbag bảo vệ trên tất cả các hoạt động chịu ảnh hưởng: hoa màu (Crop), cây ăn quả (Fruit), cây gỗ (Tree), đá (Stone), hoa (Flower) và mỏ dầu (Oil).
- **FR-005**: Hệ thống PHẢI phân biệt Sun Shower dạng 1 ngày (2× cơ bản, 3× khi có Shade Cloth hoặc Season Guardian, 4× khi có cả hai) và Sun Shower dạng nhiều ngày cũ (1.3× / 1.6× / 2×) khi tính thời gian lớn của hoa màu.
- **FR-006**: Hệ thống PHẢI tính thời điểm thức dậy của thú theo đúng Shrine từng loài: Chicken dùng Bantam Shrine (1.35×), Cow và Sheep dùng Collie Shrine (1.35×), Pig không dùng Shrine nào; không áp dụng Totem cho thời gian ngủ của thú; và có tính Golden Shrine cùng thời gian gia hạn/gỡ bỏ của Shrine.
- **FR-007**: Hệ thống PHẢI đồng bộ công thức kiểm tra luống hoa đang mọc ở cả luồng thu hoạch hoa lẫn Power Skill Petal Blessed về cùng một quy tắc: chỉ gồm Blossom Hourglass (1.35×), Moth Shrine (1.35×, gồm Golden Shrine) và Flood (0.5×), tuyệt đối không áp dụng Super Totem, Time Warp Totem hay Hummingbird Shrine.
- **FR-008**: Hệ thống PHẢI áp dụng đầy đủ cửa sổ tăng tốc cho các chậu cây trong Greenhouse khi kiểm tra điều kiện Power Skill Greenhouse Guru: Super/Time Warp Totem (2× gộp chung), Tortoise Shrine (1.5×, gồm Golden Shrine), Harvest Hourglass (1.35× cho Rice và Olive), Orchard Hourglass (1.35× cho Grape), và phân bón Greenhouse Glow (1.25× theo từng chậu).
- **FR-009**: Hệ thống PHẢI áp dụng đúng cửa sổ Stag Shrine (1.35×, gồm Golden Shrine) và Flood (0.5×) khi kiểm tra mỏ dầu đang hồi cho Power Skill Grease Lightning.
- **FR-010**: Hệ thống PHẢI giữ nguyên cơ chế fallback nhẹ cho tài nguyên/thú cũ không có thời lượng cơ bản (`baseDurationMs`) bằng thời lượng mặc định theo loại hoặc mốc thời gian sẵn có, mà không nhân trùng buff vĩnh viễn đã được game gộp sẵn.
- **FR-011**: Hệ thống PHẢI duy trì và kiểm chứng bằng kiểm thử hồi quy tính chính xác của công thức hồi chiêu cho toàn bộ 8 Power Skills theo đủ 3 cấp bậc cùng hiệu ứng giảm hồi chiêu của Luna's Crescent (×0.5) và Ascension Staff (×0.9).

### Key Entities

- **Cửa sổ tăng tốc tạm thời (Temporary Boost Window)**: Khoảng thời gian có điểm bắt đầu, điểm kết thúc và hệ số tốc độ (> 1 để tăng tốc hoặc < 1 như Flood để làm chậm), phát sinh từ vật phẩm đang đặt (có tính thời hạn chuẩn, thời gian gia hạn và thời điểm gỡ sớm), lịch sử buff, phân bón theo ô hoặc sự kiện thời tiết.
- **Nhóm vật phẩm đại diện (Proxy Booster — Golden Shrine)**: Vật phẩm đặt dài hạn có khoảng hiệu lực thay thế cho tập hợp các Shrine tương ứng và phải gộp cửa sổ với Shrine gốc cùng loại.
- **Tài nguyên & Thú có thời lượng cơ bản (Timed Resource / Animal)**: Các đối tượng Crop, Fruit, Tree, Stone, Flower, Greenhouse Pot, Oil Reserve và Animal (Chicken, Cow, Sheep, Pig) mang mốc bắt đầu và thời lượng cơ bản đã gộp buff vĩnh viễn từ game.
- **Kỹ năng Power Skill (Power Skill Cooldown & Readiness)**: Tập 8 kỹ năng chủ động có thời gian hồi chiêu theo cấp bậc 1–3, giảm hồi chiêu theo trang bị đang mặc, và điều kiện kích hoạt phụ thuộc trạng thái chín/hồi/ngủ của tài nguyên hoặc thú tương ứng.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% mốc thời hạn của các Totem, Hourglass và Shrine hỗ trợ trong bot khớp chính xác đến từng giây với bảng thời hạn hiện hành của Sunflower Land.
- **SC-002**: 100% kịch bản kiểm thử đơn vị cho Golden Shrine, Weather Flood (trên cả 6 loại tài nguyên Crop, Fruit, Tree, Stone, Flower, Oil), Sun Shower (1 ngày & nhiều ngày), thời gian thức của 4 loài thú (Chicken, Cow, Sheep, Pig), 3 Power Skills có cửa sổ boost (Petal Blessed, Greenhouse Guru, Grease Lightning) và bảng hồi chiêu 8 Power Skills đạt kết quả PASS không sai lệch.
- **SC-003**: Toàn bộ bộ kiểm thử tự động hiện hữu cùng các bài kiểm thử hồi quy mới chạy hoàn tất với tỷ lệ đạt 100% (0 lỗi hồi quy).
- **SC-004**: Khi có Golden Shrine, Hourglass thời hạn dài (8–12 giờ), Flood hoặc Sun Shower 1 ngày, bot không phát sinh vòng lặp bấm sớm tài nguyên chưa hồi và nhận diện tài nguyên sẵn sàng trong vòng 1 chu kỳ quét sau mốc chín thực tế của game.

## Assumptions

- Phiên bản Sunflower Land hiện hành (v3+) luôn ghi sẵn thời lượng cơ bản (`baseDurationMs`, đã bao gồm toàn bộ NFT/Wearable/Bud/Bumpkin Skill vĩnh viễn) vào state cho mọi lượt trồng, chặt, đào, cho ăn mới; Power Skill tác động trực tiếp lên thời lượng cơ bản hoặc mốc thời gian trong state của game.
- Không thêm tùy chọn bật/tắt mới trên giao diện điều khiển; toàn bộ chỉnh sửa vận hành tự động trong nền và không làm thay đổi định dạng lưu trữ cài đặt hiện có.
- Các nguồn dữ liệu thời tiết (`weather.forecast` và `calendar.sunshower`), lịch sử buff (`boostHistory`) và vật phẩm đặt trên đảo/trong nhà/phòng phụ tiếp tục được đọc trực tiếp từ state chuẩn của game.
- Mốc chuyển đổi Sun Shower 1 ngày mặc định theo lịch game là 2026-12-28 00:00 UTC (hoặc tự nhận diện khi sự kiện Sun Shower có thời lượng không vượt quá 24 giờ cho các tài khoản mở sớm).
