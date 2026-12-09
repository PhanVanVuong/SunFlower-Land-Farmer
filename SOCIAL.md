# Bạn bè — Auto Farmer 1.23.0

1. Cập nhật `sunflower-auto-farmer.user.js` trong trình quản lý userscript, rồi tải lại game.
2. Ở farm nhà, mở tab **Bạn bè**. Nhập Farm ID cách nhau bằng dấu phẩy hoặc khoảng trắng.
3. Bật **Tự giúp farm**, **Tự gửi Cheers**, hoặc cả hai. Chọn số farm tối đa mỗi đợt rồi bật bot.

Bot chạy một đợt mỗi ngày UTC (đổi ngày lúc 07:00 Việt Nam). Bot lưu các thao tác ở farm nhà, thăm từng farm, dọn rác, giúp dự án và pet còn cần giúp, chờ xác nhận hoàn thành, gửi Cheers khi còn lượt, rồi về nhà. Hai tính năng mặc định tắt. Không mua thêm lượt hoặc Cheers.

**Chạy lại danh sách** cho phép thử lại trong ngày; trạng thái đã giúp/đã Cheers của game vẫn được kiểm tra. Esc/Tắt dừng ngay. Nếu dừng khi đang thăm hoặc game báo lỗi, dùng **End visit** về nhà trước khi bật lại. Không tự gửi lại yêu cầu chưa được xác nhận sau 45 giây.

Giới hạn lượt được đọc từ trạng thái game, gồm monument đã hoàn thành và lượt tăng đã mua. Farm ID sai hoặc dữ liệu game không tương thích sẽ dừng đợt để kiểm tra. Tiến độ hiển thị trong tab Bạn bè.

Triển khai dùng các sự kiện của game (`VISIT`, `garbage.collected`, `project.helped`, `pet.visitingPets`, `farm.helped`, `farm.cheered`, `END_VISIT`). Không gọi API riêng hoặc đọc token. Nguồn đối chiếu: https://docs.sunflower-land.com/game-guides/social-and-co-op và mã nguồn chính thức https://github.com/sunflower-land/sunflower-land.

Kiểm thử mô phỏng: `node --test tests/social.test.cjs tests/tool-buy.test.cjs`. Cần kiểm chứng thêm trên phiên game thật; kiểm thử không thực hiện Cheers hoặc giúp farm trực tiếp.
