# Feature Specification: Tính Chuẩn Tổng Thức Ăn Cả Lượt Cho Gà Ăn & Phục Hồi An Toàn Khi Thiếu Thức Ăn

**Feature Branch**: `008-fix-hen-batch-feed`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "Sửa lỗi bot gửi lệnh cho gà ăn khi kho chỉ đủ cho 1 phần ăn đơn lẻ nhưng không đủ cho tổng số phần ăn của cả lượt bấm lên cấp (ví dụ gà Lv5 cần 1.42 Hay trong khi kho có 0.93 Hay gây lỗi 'Player does not have enough Hay' và kẹt chờ xác nhận 20 giây); đồng thời bổ sung lớp phục hồi an toàn nếu game từ chối vì thiếu thức ăn để tự chuyển sang trộn thức ăn thay vì báo lỗi và treo 20 giây."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tính đúng tổng lượng thức ăn cho cả lượt bấm lên cấp trước khi cho gà ăn (Priority: P1)

Người chơi tự động cho gà ăn trong Hen House muốn bot tính đúng tổng lượng thức ăn mà game thực sự trừ trong một lần bấm (bằng chi phí mỗi phần ăn sau mọi buff giảm thức ăn nhân với số phần ăn cần thiết để lấp đầy kinh nghiệm lên cấp hoặc hoàn tất chu kỳ cấp tối đa), nhờ đó bot tự mở máy trộn thức ăn khi kho chưa đủ cho cả lượt bấm thay vì gửi lệnh cho ăn rồi bị game từ chối.

**Why this priority**: Một lần cho ăn trong Sunflower Land tiêu thụ toàn bộ số phần ăn để đưa gà chạm mốc lên cấp tiếp theo (thường từ 1 đến 4 phần ăn). Nếu chỉ kiểm tra theo chi phí của 1 phần ăn đơn lẻ, bot sẽ liên tục tưởng kho đã đủ (ví dụ 0.93 Hay > 0.71 Hay cho 1 phần nhưng < 1.42 Hay cho cả lượt 2 phần) và gây lỗi trực tiếp trong game.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng gà ở các cấp độ khác nhau (Lv0–9 với 60 XP/phần, Lv10–15 với 80 XP/phần, cấp tối đa 15 lặp chu kỳ 320 XP), kết hợp các buff kinh nghiệm cho ăn (Chonky Feed, Pig Onesie, Mud) và buff giảm thức ăn (Fat Chicken, Cluckulator, Bantam Shrine, Golden Shrine, Honey Treat, Efficient Feeding, Clucky Grazing), rồi xác nhận bot tính đúng tổng lượng thức ăn cần thiết và mở máy trộn khi kho nhỏ hơn tổng này.

**Acceptance Scenarios**:

1. **Given** một con gà Lv5 đang thức cần 120 XP để lên Lv6 (tương ứng 2 phần Hay, mỗi phần sau buff tốn khoảng 0.7125 Hay nên cả lượt bấm cần 1.425 Hay) và trong kho hiện có 0.93 Hay, **When** bot đến lượt cho con gà đó ăn, **Then** bot nhận diện kho chưa đủ cho cả lượt bấm (0.93 < 1.425), không gửi lệnh cho ăn trực tiếp mà mở máy trộn thức ăn để trộn đủ phần còn thiếu.
2. **Given** một con gà Lv10–15 đang thức yêu cầu Mixed Grain (80 XP mỗi phần ăn cơ bản) và cần 240 XP để lên cấp kế tiếp (3 phần ăn), **When** bot tính tổng chi phí lượt ăn (kể cả khi người chơi sở hữu Chonky Feed, Pig Onesie hoặc gà đang có hiệu ứng Mud làm tăng XP mỗi phần ăn và giảm số phần ăn cần thiết), **Then** bot tính đúng số phần ăn thực tế và tổng lượng Mixed Grain khớp hoàn toàn với con số hiển thị trên gà trong game.
3. **Given** một con gà đang ở cấp tối đa Lv15 (từ 2720 XP trở lên, chu kỳ thu thưởng lặp lại mỗi 320 XP) đã có một phần kinh nghiệm trong chu kỳ hiện tại, **When** bot tính lượng thức ăn cần cho lượt bấm tiếp theo, **Then** bot tính đúng phần XP còn thiếu trong chu kỳ 320 XP hiện tại để xác định chính xác số phần ăn và tổng lượng thức ăn cần có.
4. **Given** trong kho có sẵn lượng thức ăn lớn hơn hoặc bằng tổng chi phí cả lượt bấm (kể cả sau khi áp dụng các buff giảm chi phí), **When** bot đến lượt cho gà ăn, **Then** bot cho gà ăn trực tiếp mà không mở máy trộn thừa.

---

### User Story 2 - Phục hồi an toàn ngay lập tức khi game từ chối lệnh cho ăn vì thiếu thức ăn (Priority: P1)

Người chơi treo bot lâu dài muốn trong trường hợp hiếm gặp mà lệnh cho ăn vẫn bị game từ chối vì thiếu thức ăn (do làm tròn thập phân ở ranh giới hoặc thay đổi hệ số từ bản cập nhật game mới), bot không bị lỗi sập chu kỳ quét, không tăng bộ đếm lỗi phục hồi và không bị đứng chờ xác nhận 20 giây, mà tự chuyển sang mở máy trộn thức ăn hoặc bỏ qua sạch con gà đó nếu đã thử trộn trước đó.

**Why this priority**: Khi một lỗi từ chối từ game không được bắt gọn ngay tại bước gửi lệnh cho ăn, nó làm tăng bộ đếm tự phục hồi lỗi của toàn bộ bot và khiến Hen House đứng treo 20 giây rồi thoát chuồng mà chưa giải quyết con gà đang chờ.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mô phỏng tình huống game từ chối lệnh cho ăn với thông báo thiếu thức ăn (ở cả lần đầu chưa mở máy trộn lẫn lần đã thử mở máy trộn trước đó), xác nhận chu kỳ bot không bị văng lỗi, không chờ timeout 20 giây và chuyển sang trộn thức ăn đúng 1 lần rồi bỏ qua sạch nếu vẫn không đủ.

**Acceptance Scenarios**:

1. **Given** bot gửi lệnh cho ăn cho một con gà chưa từng qua bước trộn dự phòng trong lượt vào chuồng hiện tại và game từ chối ngay với thông báo thiếu loại thức ăn đó, **When** bot nhận phản hồi lỗi từ game, **Then** bot hủy trạng thái chờ xác nhận ngay lập tức (không đứng treo 20 giây, không làm văng lỗi chu kỳ chính) và chuyển thẳng sang mở máy trộn thức ăn cho con gà đó.
2. **Given** con gà đã trải qua bước mở máy trộn dự phòng trong lượt vào chuồng hiện tại nhưng lệnh cho ăn tiếp theo vẫn bị game từ chối vì thiếu thức ăn, **When** bot nhận phản hồi lỗi lần thứ hai, **Then** bot bỏ qua con gà đó trong lượt hiện tại để tránh vòng lặp mở máy trộn vô hạn và tiếp tục xử lý các con gà khác.
3. **Given** game từ chối lệnh cho ăn với một lỗi khác không liên quan đến thiếu thức ăn, **When** bot nhận phản hồi lỗi, **Then** bot hủy trạng thái chờ xác nhận ngay và bỏ qua con gà đó trong lượt hiện tại kèm thông báo rõ ràng mà không làm sập chu kỳ chính của bot.

---

### Edge Cases

- Sai số dấu phẩy động khi chia XP cần lên cấp cho XP mỗi phần ăn (ví dụ `180 / 60` hoặc kết quả gần số nguyên như `3.0000000000000004` sau nhân hệ số `1.05` hoặc `1.25`): phép làm tròn lên số phần ăn phải tránh nhảy thừa lên 4 phần ăn một cách sai lệch.
- Gà có hiệu ứng Mud (`harvestsRemaining > 0`) đồng thời người chơi có Chonky Feed và Pig Onesie (đeo trên Bumpkin hoặc Farm Hand): thứ tự nhân hệ số XP phải khớp hoàn toàn với game (`baseXp × chonkyXp × pigOnesie × mud`) để số phần ăn trong batch không bị lệch.
- Kho đang có đúng bằng hoặc nhỉnh hơn không đáng kể so với tổng chi phí cả batch (ví dụ `1.425` trong kho cho yêu cầu `1.425`): dung sai so sánh nhỏ (`1e-9`) đảm bảo không mở máy trộn nhầm khi đã đủ, đồng thời không cho ăn nhầm khi thực sự thiếu.
- Cờ đánh dấu "Bulk Mixer đã phủ đủ" (`bulkCovered`) từng đặt trước đó nhưng game vẫn báo thiếu thức ăn: lớp phục hồi phải xóa món đó khỏi trạng thái đã phủ để cho phép máy trộn chạy lại hoặc bỏ qua an toàn.
- Gà đã ở cấp tối đa Lv15 với XP chia hết cho chu kỳ `320` (ví dụ đúng `2720` hoặc `3040`): phần XP cần cho chu kỳ tiếp theo phải bằng trọn `320`, không được bằng `0`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI tính chính xác phần kinh nghiệm còn thiếu của gà để đạt mốc thu sản phẩm kế tiếp theo đúng bảng cấp độ 0–15 của gà (0 đến 2720 XP) và chu kỳ lặp lại 320 XP khi gà đã đạt từ cấp tối đa 15 trở lên.
- **FR-002**: Hệ thống PHẢI tính chính xác số phần ăn trong một lượt bấm cho gà ăn dựa trên XP cơ bản của món yêu thích theo cấp độ (60 XP cho cấp 0–9, 80 XP cho cấp 10–15), nhân đầy đủ các hệ số XP hiện hành của game: Chonky Feed theo cấp bậc 1–3 (`2×`, `2.5×`, `3×`), Pig Onesie khi đang trang bị trên Bumpkin hoặc Farm Hand (`1.05×`), và hiệu ứng Mud đang còn lượt trên con gà (`1.25×`), sau đó làm tròn lên (tối thiểu 1 phần ăn, có chống nhiễu sai số dấu phẩy động).
- **FR-003**: Hệ thống PHẢI tính tổng lượng thức ăn yêu cầu cho một lượt cho ăn bằng tích giữa chi phí 1 phần ăn (đã tính đủ NFT, Shrine, Golden Shrine, Bumpkin Skill và Honey Treat) và số phần ăn trong một lượt bấm, và dùng tổng chi phí cả lượt này để quyết định cho ăn trực tiếp hay mở máy trộn thức ăn.
- **FR-004**: Khi phát hiện kho nhỏ hơn tổng chi phí cả lượt bấm, hệ thống PHẢI mở máy trộn thức ăn với số lượng tối thiểu đủ bù cho cả lượt bấm và ghi log tiếng Việt rõ lượng tổng cần thiết (ví dụ: `thiếu Hay (cần 1.425)`).
- **FR-005**: Khi gửi lệnh cho gà ăn, hệ thống PHẢI bắt gọn mọi lỗi từ chối đồng bộ từ game để không làm gián đoạn chu kỳ chạy chính của bot và không để trạng thái chờ xác nhận treo 20 giây; nếu nguyên nhân là thiếu thức ăn và con gà chưa dùng nhánh trộn dự phòng trong lượt hiện tại thì xóa cờ đã phủ của món đó và chuyển ngay sang mở máy trộn, còn nếu đã dùng nhánh trộn dự phòng (hoặc là lỗi khác) thì bỏ qua sạch con gà đó trong lượt hiện tại.
- **FR-006**: Không thêm tùy chọn giao diện hay cài đặt lưu trữ mới; giữ nguyên toàn bộ tương thích với cấu hình hiện hành và các tính năng Bulk Mixer / Food tab sẵn có.

### Key Entities

- **Lượt Cho Ăn Trọn Cấp (Chicken Feed Batch)**: Đại diện cho toàn bộ lượng thức ăn game tiêu thụ trong 1 thao tác cho gà ăn, gồm `xpUntilReady` (XP còn thiếu đến mốc thu sản phẩm kế tiếp), `foodXp` (XP mỗi phần ăn sau mọi buff XP), `batchSize` (số phần ăn trong 1 cú bấm) và `batchCost` (tổng lượng thức ăn = `unitCost × batchSize`).
- **Trạng Thái Phục Hồi Trộn Dự Phòng (Feed Mix Fallback State)**: Tập ghi nhận các con gà đã kích hoạt nhánh phục hồi mở máy trộn sau lỗi từ chối từ game trong cùng một lượt vào chuồng, bảo đảm mỗi con gà chỉ kích hoạt trộn dự phòng tối đa 1 lần để không bao giờ lặp vô hạn.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% kịch bản tính tổng thức ăn cho 1 lượt bấm — bao gồm đúng tình huống thực tế gà Lv5 cần `Hay x1.425` (2 phần ăn) khi kho có `0.93`, gà Lv10–15 (`80 XP`), gà Lv15 tối đa (chu kỳ `320 XP`), và các tổ hợp `Chonky Feed` + `Pig Onesie` + `Mud` — khớp chính xác với công thức của game.
- **SC-002**: 0 lần crash chu kỳ chính (`Tự phục hồi sau lỗi`) và 0 lần treo chờ xác nhận 20 giây khi game từ chối lệnh cho ăn do thiếu thức ăn trong toàn bộ bài kiểm thử tự động.
- **SC-003**: Khi gặp lỗi thiếu thức ăn bất ngờ ở lần đầu, bot chuyển ngay sang mở máy trộn trong cùng chu kỳ; nếu vẫn thiếu ở lần sau, bot bỏ qua con gà đó ngay lập tức mà không lặp mở máy trộn quá 1 lần.
- **SC-004**: 100% bài kiểm thử hiện hữu và các bài kiểm thử hồi quy mới chạy hoàn tất với tỷ lệ PASS 100% (0 lỗi hồi quy).

## Assumptions

- Phiên bản hiện hành của Sunflower Land luôn tiêu thụ trọn số phần ăn cần để lấp đầy XP đến mốc thu sản phẩm kế tiếp trong một lần gửi lệnh cho ăn bằng thức ăn tiêu chuẩn (`Kernel Blend`, `Hay`, `NutriBarley`, `Mixed Grain`).
- Chi phí 1 phần ăn (`unitCost`) đã bao phủ đầy đủ các buff giảm/tăng chi phí thức ăn hiện hành của gà (`Fat Chicken`, `Cluckulator`, `Efficient Feeding`, `Clucky Grazing`, các skill bất lợi chế độ ăn loài khác, `Chonky Feed` feed cost, `Bantam Shrine` / `Golden Shrine`, `Honey Treat`).
- Nhánh trộn thức ăn vẫn ưu tiên `Bulk Mixer` và giữ nguyên cơ chế fallback sang tab `Food` (`Mix 1` / `Mix 10`) hiện có.
