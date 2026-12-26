# Feature Specification: Tính Toán Lại Thời Gian Chăm Gà & Đồng Bộ Lịch Vào Hen House

**Feature Branch**: `007-fix-hen-care-schedule`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "Tính toán lại thời gian chăm gà và đồng bộ toàn bộ lịch vào Hen House (mốc chăm/vuốt 1/3 giấc ngủ, mốc thức có Shrine kể cả dữ liệu gà cũ, đồng bộ điều kiện Gold Egg / quá sức chứa / loại thức ăn / phần thưởng chờ nhận / chữa bệnh miễn phí, tách cooldown thoát chuồng khỏi lịch hẹn và hiển thị rõ loại mốc kèm đếm ngược)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tính đúng mốc chăm/vuốt và mốc thức cho mọi con gà đang ngủ (Priority: P1)

Người chơi nuôi gà trong Hen House muốn bot xác định chuẩn xác cả 2 mốc chăm/vuốt trong mỗi giấc ngủ lẫn mốc thức dậy thực tế (kể cả khi đặt Bantam Shrine hoặc Golden Shrine, hoặc khi gà đang ngủ đã vượt cấp / có lượt thu sản phẩm dồn), nhờ đó không bị bỏ sót lần chăm thứ hai và khớp hoàn toàn với đồng hồ trong game.

**Why this priority**: Sai mốc chăm hoặc chặn nhầm gà đang ngủ ở trạng thái sẵn sàng thu sản phẩm khiến người chơi mất trực tiếp điểm kinh nghiệm chăm gà ở mỗi chu kỳ ngủ và làm lệch toàn bộ lịch chăm trên bảng điều khiển.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng gà đang ngủ ở nhiều trạng thái (lần chăm 1, lần chăm 2, gà vượt cấp / có lượt thu dồn trong lúc ngủ, gà cũ không có thời lượng cơ bản đi kèm Bantam Shrine hoặc Golden Shrine) và đối chiếu từng mốc chăm/thức với công thức chuẩn của game.

**Acceptance Scenarios**:

1. **Given** một con gà đang ngủ có trạng thái sẵn sàng thu sản phẩm (do lần chăm đầu tiên vừa đưa gà lên cấp mới hoặc do có lượt thu dồn từ trước) và mới được chăm dưới 2 lần trong giấc ngủ này, **When** đến mốc một phần ba giấc ngủ tiếp theo trước giờ thức, **Then** bot vẫn tính đúng mốc chăm tiếp theo và thực hiện chăm gà thay vì bỏ qua.
2. **Given** một con gà đã được chăm đủ 2 lần trong giấc ngủ hiện tại, **When** bot tính mốc chăm tiếp theo trong cùng giấc ngủ đó, **Then** bot xác định không còn lượt chăm nào trước giờ thức và chỉ hẹn mốc thức dậy.
3. **Given** một con gà đang ngủ có dữ liệu cũ chưa lưu sẵn thời lượng ngủ cơ bản nhưng trên đảo đang đặt Bantam Shrine hoặc Golden Shrine, **When** bot tính thời điểm thức dậy và các mốc một phần ba giấc ngủ để chăm, **Then** bot vẫn áp dụng đúng hệ số tăng tốc 1.35× của Shrine lên độ dài giấc ngủ ban đầu để ra đúng mốc thức và mốc chăm thực tế của game.
4. **Given** một con gà mới mua chưa bước vào giấc ngủ nào (mốc ngủ và mốc thức bằng 0), **When** bot đánh giá lịch chăm và lịch cho ăn, **Then** bot xác định gà đang thức và không sinh mốc chăm ảo.

---

### User Story 2 - Đồng bộ điều kiện lập lịch với điều kiện thao tác thực tế để hết lặp vào/ra chuồng (Priority: P1)

Người chơi bật tự động chăm Hen House muốn bot chỉ đi vào chuồng khi thực sự có hành động hợp lệ có thể thực hiện, tránh tình trạng vào chuồng rồi đi ra tay không lặp lại mỗi phút, đồng thời không bỏ lỡ lượt chữa gà ốm khi trang bị vật phẩm miễn giảm thuốc.

**Why this priority**: Lệch điều kiện giữa bước kiểm tra lịch và bước thao tác bên trong chuồng là nguyên nhân trực tiếp gây vòng lặp đi vào rồi đi ra mỗi 60 giây, làm gián đoạn các công việc khác trên nông trại và gây hao phí thời gian treo máy.

**Independent Test**: Có thể kiểm thử độc lập bằng cách kiểm tra bộ lập lịch và luồng xử lý bên trong chuồng trên từng tình huống biên: có Gold Egg, gà quá sức chứa, gà cần loại thức ăn đang tắt, gà có phần thưởng chờ nhận và gà ốm khi đeo Oracle Syringe / Medic Apron.

**Acceptance Scenarios**:

1. **Given** người chơi đã đặt Gold Egg trên nông trại và bật tùy chọn chăm gà, **When** gà đang ngủ đến mốc một phần ba giấc ngủ, **Then** cả bộ lập lịch lẫn luồng thao tác trong chuồng đều thống nhất bỏ qua bước chăm/vuốt (khớp với giao diện ngủ trong game), không tạo vòng lặp đi vào rồi đi ra chuồng.
2. **Given** chuồng có gà vượt quá sức chứa đang thức và bị khóa cho ăn, **When** bộ lập lịch đánh giá việc cần làm, **Then** gà bị khóa cho ăn không kích hoạt việc đi vào chuồng để cho ăn (nhưng vẫn được tính nếu đang có sản phẩm sẵn sàng thu).
3. **Given** một con gà đang thức yêu cầu loại thức ăn mà người chơi đã tắt trên bảng điều khiển (và đảo không có Gold Egg), **When** bộ lập lịch kiểm tra, **Then** bot không kích hoạt việc đi vào chuồng cho con gà đó.
4. **Given** một con gà đã sẵn sàng thu sản phẩm nhưng đang giữ phần thưởng đặc biệt chờ người chơi xử lý, **When** bộ lập lịch kiểm tra, **Then** bot bỏ qua con gà đó giống như luồng thu hoạch trong chuồng để tránh lặp vào/ra.
5. **Given** có gà bị ốm và người chơi bật tự chữa bệnh với Oracle Syringe (tốn 0 Barn Delight) hoặc Medic Apron (tốn 0.5 Barn Delight), **When** kho chỉ có số lượng Barn Delight tương ứng (0 hoặc 0.5), **Then** bộ lập lịch vẫn nhận diện đủ điều kiện và đưa bot vào chữa bệnh thay vì bỏ qua.

---

### User Story 3 - Hẹn giờ vào chuồng chính xác không trễ 60 giây và hiển thị rõ mốc tiếp theo (Priority: P2)

Người chơi theo dõi mục Lịch Chăm Gà trên bảng điều khiển muốn nhìn rõ mốc sắp tới là mốc Chăm hay mốc Thức cùng thời gian đếm ngược còn lại để đối chiếu trực tiếp với game, và muốn bot vào chuồng ngay khi tới mốc tiếp theo sau một lượt làm xong sạch thay vì bị giữ chậm thêm 60 giây.

**Why this priority**: Việc gộp chung thời gian khóa chống lặp sau khi thoát chuồng với mốc lịch khiến bot phản ứng chậm tới 1 phút sau khi xử lý xong chuồng hoặc sau khi dùng kỹ năng đánh thức thú, còn thông báo chung chung không giúp người chơi kiểm chứng nhanh độ khớp với đồng hồ game.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng lần thoát chuồng thành công (không có mục nào bị bỏ qua) và lần thoát chuồng còn mục bị bỏ qua/lỗi, kiểm tra thời điểm được phép vào lại chuồng cũng như chuỗi văn bản hiển thị trên mục Lịch Chăm Gà.

**Acceptance Scenarios**:

1. **Given** bot vừa hoàn thành toàn bộ thao tác hợp lệ trong chuồng mà không bỏ qua bất kỳ con gà nào, **When** một con gà khác đạt mốc chăm hoặc mốc thức sau 15 giây (hoặc người chơi vừa kích hoạt kỹ năng đánh thức thú / đặt thêm Shrine), **Then** bot được phép vào lại chuồng ngay khi tới mốc thay vì bị chặn chờ đủ 60 giây.
2. **Given** bot thoát chuồng khi vẫn còn ít nhất một con gà bị bỏ qua do thiếu nguyên liệu, lỗi thao tác hoặc quá thời gian chờ, **When** chu kỳ kế tiếp kiểm tra lịch chuồng, **Then** bot duy trì thời gian nghỉ bảo vệ 60 giây để không lặp vào/ra chuồng liên tục.
3. **Given** hiện chưa có việc cần làm ngay trong chuồng nhưng có mốc chăm hoặc mốc thức sắp tới, **When** bộ lập lịch cập nhật trạng thái hiển thị, **Then** mục Lịch Chăm Gà hiển thị rõ loại mốc ("Chăm" hoặc "Thức"), giờ dự kiến và thời gian còn lại (ví dụ theo phút hoặc giờ phút).
4. **Given** có gà ốm đang ngủ khớp yêu cầu Bounty đổi thưởng đã bật nhưng phải chờ thức dậy mới đổi được, **When** bộ lập lịch tính mốc tiếp theo, **Then** mốc thức của con gà ốm đó cũng được đưa vào thời điểm hẹn tiếp theo thay vì báo không có việc phù hợp.

---

### Edge Cases

- Khi Bantam Shrine hoặc Golden Shrine hết hạn hoặc được gỡ bỏ giữa giấc ngủ: mốc thức mới dãn ra làm mốc một phần ba giấc ngủ dãn theo, mốc chăm tiếp theo phải tự tính lại theo mốc thức mới nhất.
- Khi gà đang ngủ nhưng đồng thời cả mốc chăm của gà A và mốc thức của gà B đều nằm trong tương lai: mốc hiển thị và mốc hẹn phải lấy thời điểm sớm nhất cùng đúng nhãn loại mốc tương ứng ("Chăm" nếu mốc chăm sớm hơn, "Thức" nếu mốc thức sớm hơn).
- Khi đảo có Gold Egg và người chơi tắt một số checkbox loại thức ăn: bot vẫn phải nhận diện gà thức cần cho ăn miễn phí bằng Gold Egg (không bị chặn bởi checkbox loại thức ăn).
- Khi tất cả gà đều đã bị chặn thiếu nguyên liệu trộn thức ăn và không còn mốc chăm/thức hợp lệ nào khác: bộ lập lịch báo không có việc phù hợp thay vì giữ trạng thái sẵn sàng ảo.
- Khi gà đang ngủ có `lovedAt` nhỏ hơn hoặc bằng `asleepAt` (từ giấc ngủ trước): số lần chăm trong giấc ngủ hiện tại phải được tính bằng 0, bất kể giá trị đếm của giấc ngủ trước.
- Khi thời gian còn lại đến mốc tiếp theo dưới 1 phút: phần đếm ngược hiển thị gọn và rõ ràng (ví dụ dưới 1 phút / 1p) không hiển thị số âm hay `0p`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI tính thời điểm thức dậy của thú đang ngủ bằng cách áp dụng cửa sổ Shrine theo loài (kể cả Golden Shrine) lên thời lượng ngủ cơ bản, và trong trường hợp bản ghi thú cũ chưa lưu thời lượng ngủ cơ bản nhưng có mốc ngủ và mốc thức hợp lệ (`awakeAt > asleepAt`), hệ thống PHẢI lấy khoảng `awakeAt - asleepAt` làm thời lượng đầu vào để áp dụng cửa sổ Shrine giống hệt quy tắc của game.
- **FR-002**: Hệ thống PHẢI tính mốc chăm/vuốt tiếp theo trong giấc ngủ dựa trên một phần ba thời lượng giấc ngủ dự kiến (`(awakeAt - asleepAt) / 3`), lấy giá trị lớn hơn giữa `asleepAt + 1/3` và `lovedAt + 1/3`, chỉ dừng khi số lần chăm trong giấc ngủ hiện tại đã đạt tối đa 2 lần hoặc mốc tính ra không còn nhỏ hơn mốc thức dậy; tuyệt đối KHÔNG chặn chăm/vuốt chỉ vì gà đang mang trạng thái sẵn sàng thu sản phẩm (`ready`) trong lúc vẫn đang ngủ.
- **FR-003**: Khi đảo đang đặt Gold Egg, hệ thống PHẢI thống nhất bỏ qua hành động chăm/vuốt gà ở cả bước lập lịch lẫn mọi luồng thao tác bên trong chuồng, đồng thời cho phép cho gà ăn miễn phí mà không phụ thuộc trạng thái bật/tắt của từng tùy chọn loại thức ăn.
- **FR-004**: Bước lập lịch chuồng PHẢI đồng bộ đầy đủ điều kiện với luồng thao tác bên trong chuồng:
  - Chỉ tính nhu cầu cho ăn với các con gà nằm trong sức chứa được phép cho ăn của chuồng.
  - Chỉ tính nhu cầu cho ăn (khi không có Gold Egg) nếu loại thức ăn yêu thích tương ứng với cấp độ hiện tại của gà đang được bật trên bảng điều khiển.
  - Bỏ qua nhu cầu thu sản phẩm với các con gà đang có phần thưởng đặc biệt chờ nhận (`reward.items`).
  - Tính đúng mức tiêu thụ Barn Delight cho gà ốm khi trang bị Oracle Syringe (0) hoặc Medic Apron (0.5) thay vì cố định yêu cầu tối thiểu 1.
  - Đưa mốc thức dậy của gà ốm đang ngủ khớp kèo Bounty đã bật vào lịch hẹn tiếp theo.
- **FR-005**: Hệ thống PHẢI tách riêng thời gian nghỉ bảo vệ sau khi thoát chuồng khỏi mốc thời gian hẹn kế tiếp: chỉ áp dụng nghỉ bảo vệ 60 giây khi lượt thoát chuồng còn mục bị bỏ qua hoặc gặp lỗi phục hồi; nếu lượt xử lý trong chuồng hoàn tất sạch sẽ thì xóa nghỉ bảo vệ để bot có thể vào lại đúng mốc hẹn tiếp theo hoặc ngay khi có biến động sớm hơn (như đặt Shrine hay kích hoạt kỹ năng đánh thức thú).
- **FR-006**: Mục hiển thị Lịch Chăm Gà trên bảng điều khiển PHẢI hiển thị bằng tiếng Việt có dấu rõ ràng loại mốc gần nhất ("Chăm" hoặc "Thức"), giờ dự kiến theo múi giờ máy người dùng và thời gian đếm ngược còn lại (ví dụ: `Mốc tiếp theo: Chăm lúc 14:35:10 (còn 12p).` hoặc `Mốc tiếp theo: Thức lúc 16:00:00 (còn 1g 37p).`).

### Key Entities

- **Chu Kỳ Ngủ & Chăm Gà (Sleep & Love Cycle)**: Gồm mốc bắt đầu ngủ (`asleepAt`), thời lượng ngủ cơ bản (hoặc hiệu `awakeAt - asleepAt` ở bản ghi cũ), mốc thức sống theo Shrine, mốc chăm gần nhất (`lovedAt`) và số lượt chăm đã dùng trong giấc ngủ hiện tại (tối đa 2 lượt, cách nhau ít nhất 1/3 giấc ngủ dự kiến).
- **Lịch Hẹn Chuồng Gà (Hen House Schedule)**: Kết quả đánh giá trạng thái chuồng gồm cờ sẵn sàng thực hiện ngay (`ready`), thời điểm mốc sắp tới gần nhất (`next`) và loại mốc tương ứng (`Chăm` / `Thức`), được tính từ tập điều kiện đồng nhất với thao tác thực tế trong chuồng.
- **Thời Gian Nghỉ Bảo Vệ Thoát Chuồng (Exit Guard Cooldown)**: Cờ thời gian riêng biệt chỉ kích hoạt khi lượt làm việc trong chuồng có mục bị bỏ qua hoặc gặp lỗi, tách hoàn toàn khỏi mốc hẹn bình thường.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% kịch bản kiểm thử mốc chăm 2 lần trong giấc ngủ — bao gồm gà mang trạng thái sẵn sàng thu sản phẩm trong lúc ngủ (banked claims / vừa vượt cấp) và gà cũ không có `baseDurationMs` kèm Bantam Shrine / Golden Shrine — cho kết quả khớp chính xác với công thức chuẩn của game.
- **SC-002**: 0 lượt đi vào chuồng rồi thoát ra tay không trong mọi kịch bản kiểm thử lệch điều kiện (có Gold Egg, gà quá sức chứa, tắt loại thức ăn yêu thích, gà có `reward.items`, gà ốm có Oracle Syringe / Medic Apron).
- **SC-003**: Sau khi thoát chuồng hoàn tất sạch sẽ, thời gian chờ phản ứng khi xuất hiện mốc chăm/thức mới giảm từ tối đa 60 giây xuống 0 giây trễ bổ sung (vào ngay trong chu kỳ quét kế tiếp khi đến mốc); đồng thời vẫn giữ đủ 60 giây nghỉ bảo vệ khi còn mục bị bỏ qua.
- **SC-004**: 100% chuỗi hiển thị Lịch Chăm Gà khi chưa có việc ngay ghi rõ loại mốc ("Chăm" / "Thức"), giờ hẹn và đếm ngược dương hợp lệ; toàn bộ bộ kiểm thử tự động hiện hữu và mới đạt 100% PASS không hồi quy.

## Assumptions

- Không thêm bất kỳ checkbox hay cài đặt lưu trữ mới nào trên bảng điều khiển; toàn bộ cải tiến dùng lại các tùy chọn hiện có của Hen House và giữ nguyên tương thích ngược với bản sao lưu cài đặt.
- Luồng giao diện game (`SleepingAnimalModal`) tiếp tục ẩn yêu cầu chăm/vuốt khi đảo đã đặt Gold Egg; do đó việc bỏ qua chăm/vuốt đồng bộ khi có Gold Egg vừa khớp hành vi game vừa tránh gửi thao tác không cần thiết.
- Các phép tính thời gian tiếp tục chạy trên ảnh chụp trạng thái thời gian thực từ game, có cộng đệm 1 giây tại mốc lập lịch để hạn chế sai lệch mili-giây ở ranh giới mở lượt chăm/thức.
