# Sunflower Land Auto Farmer Constitution

## Core Principles

### I. Mục tiêu & Kiến trúc phát hành

- **Sản phẩm đầu ra**: Single-file Tampermonkey/Greasemonkey Userscript `sunflower_land_auto_farmer.js` (xuất ra tại thư mục gốc), chạy trên `https://sunflower-land.com/*` với `@run-at document-end`, `@grant none`, `@noframes`.
- **Kiến trúc mô-đun hiện hành**:
  - Mã nguồn nằm trong `src/` (`core/`, `data/`, `ui/`, `captcha/`, `modules/`) và được ghép theo thứ tự cố định trong `MANIFEST` của `scripts/build.js` (`src/meta.js` mở đầu, `src/core/loop.js` kết thúc) để bảo toàn Temporal Dead Zone (TDZ) và ranh giới slice của bộ test.
  - Nếu thêm file mô-đun mới trong `src/`, bắt buộc đăng ký đúng vị trí phụ thuộc vào mảng `MANIFEST` trong `scripts/build.js`.
  - Lệnh đóng gói & kiểm thử bắt buộc sau mọi thay đổi: `node scripts/build.js --verify` (hoặc `node scripts/build.js --version X.Y.Z --verify` khi tăng phiên bản).
- **Ngôn ngữ**: Toàn bộ giao diện, thông báo trạng thái (`log`, `status`), cảnh báo lỗi và chú thích nghiệp vụ BẮT BUỘC dùng **tiếng Việt có dấu**; tên vật phẩm, công trình và sự kiện XState/Phaser giữ nguyên theo tiếng Anh gốc của game.

*Lý do*: Đảm bảo người dùng cuối cài đặt và tự cập nhật dễ dàng qua 1 file userscript nhẹ, trong khi mã nguồn phát triển vẫn tách bạch, dễ bảo trì và không phụ thuộc chuỗi công cụ nặng.

### II. Giao diện Shadow DOM & Preset nhanh

- **Cô lập hoàn toàn DOM & CSS**: Toàn bộ bảng điều khiển BẮT BUỘC gắn vào `#sfl-auto-farmer` thông qua `attachShadow({ mode: "open" })` với `:host { all: initial; }` để không làm biến dạng giao diện game.
- **Chặn rò rỉ sự kiện (Event Isolation)**: Mọi tương tác chuột, bàn phím, cuộn và kéo thả trong `#sfl-auto-farmer` BẮT BUỘC gọi `event.stopPropagation()` để không làm trôi bản đồ hoặc kích hoạt nhầm thao tác trong game.
- **Tính nhất quán thiết kế**:
  - Giữ cố định hệ màu tối đặc trưng (`--bg: #101b1b`, `--card: #172625`, `--accent: #b4e181`, `--line: #344a44`).
  - Mọi control cấu hình mới BẮT BUỘC có `id` duy nhất và KHÔNG gắn `data-ui-only="true"`.
  - Mọi control chỉ phục vụ lọc hoặc tìm kiếm tạm thời trên UI BẮT BUỘC gắn `data-ui-only="true"`.
  - Giao diện BẮT BUỘC hỗ trợ đầy đủ 3 chế độ: Gọn (`320px`), Rộng (`400px` qua `:host([data-wide])`) và Thu gọn (`:host([data-collapsed])`).
- **Preset cấu hình nhanh (Quick Profiles)**: Hệ thống PHẢI cho phép lưu và chuyển đổi nhanh giữa các bộ cấu hình theo mục tiêu chơi (ví dụ: *Cày Sự Kiện / Tickets*, *Cày Xu / Bán P2P*, *Treo Máy Tiết Kiệm*) bằng cách cập nhật đồng bộ các control chuẩn mà KHÔNG phá vỡ định dạng sao lưu JSON hiện có.

*Lý do*: Giữ trải nghiệm ổn định trên mọi độ rộng bảng, tránh xung đột CSS/event với game và bảo toàn tương thích ngược cho cấu hình người dùng.

### III. Tương tác Game (XState / Phaser / DOM) & Chuẩn hóa Task

- **Đọc state từ nguồn chuẩn của game**: Dữ liệu kho, mùa, cây trồng, chuồng trại và công trình BẮT BUỘC đọc từ `gameService` (XState snapshot) qua React Fiber (`reactRoot()` -> `gameContext()`); KHÔNG ĐƯỢC tự đoán timer thay cho game.
- **Tương thích song song DOM & Phaser Bridge**: Mọi tính năng tương tác trên đảo PHẢI hỗ trợ cả DOM truyền thống lẫn Phaser (`gameBridge(nodes)`, `openPhaserModal`, `dispatch`) và BẮT BUỘC kiểm tra tính khả dụng trước khi thực thi.
- **Mô phỏng tương tác DOM an toàn**:
  - Trước khi bấm phần tử DOM, BẮT BUỘC kiểm tra `visible(el)` và `hitPoint(el)` (`document.elementFromPoint`) để bảo đảm phần tử không bị modal khác che khuất; BẮT BUỘC ưu tiên `simClick` / `simPointerClick` thay cho `.click()` thô.
  - TUYỆT ĐỐI KHÔNG thực thi thao tác mới khi có hộp thoại chặn (`errorDialogSnapshot().blocked`), mất mạng (`!navigator.onLine`) hoặc game đang `autosaving`.
- **Chuẩn hóa khung máy trạng thái công trình (Unified Building Task Runner)**:
  - Mọi tác vụ mở công trình hoặc màn hình phụ (`saltTask`, `compostTask`, `axeRestockTask`, `henTask`, `cookingTask`, `deliveryTask`, v.v.) BẮT BUỘC tuân theo vòng đời chuẩn `open -> select -> act -> verify -> close`.
  - BẮT BUỘC lưu fingerprint/snapshot trước khi gửi lệnh, chờ xác nhận thay đổi state thực tế từ game, tự đóng băng bộ đếm timeout khi bị CAPTCHA xen ngang (`captchaInterrupted`), và hỗ trợ tự phục hồi (`auto-recover`) khi quá hạn 15–20 giây.

*Lý do*: Tránh bấm nhầm xuyên modal, tránh gửi trùng lệnh chưa xác nhận và đảm bảo mọi tác vụ công trình xử lý lỗi/CAPTCHA nhất quán.

### IV. Chống Phát Hiện Hành Vi & Bảo Vệ Phiên (Anti-Ban & Session Guard)

- **Dao động nhịp thao tác (Humanize Jitter)**: Các khoảng nghỉ giữa các hành động lặp lại KHÔNG ĐƯỢC cố định cứng nhắc mà BẮT BUỘC có độ dao động ngẫu nhiên tự nhiên (jitter ±15–25% quanh giá trị cài đặt, ngoại trừ các ngưỡng an toàn tối thiểu của game).
- **Bảo vệ phiên treo dài (Session Guard)**:
  - Hệ thống PHẢI hỗ trợ tùy chọn nghỉ giải lao theo chu kỳ (ví dụ chạy 45–60 phút nghỉ 3–5 phút) để giảm hành vi treo liên tục bất thường.
  - Khi CAPTCHA giải thất bại liên tiếp quá ngưỡng cho phép (mặc định 3 lần) hoặc gặp lỗi không thể tự phục hồi, bot BẮT BUỘC dừng an toàn và phát cảnh báo âm thanh/thông báo cho người dùng thay vì lặp vô hạn.

*Lý do*: Giảm rủi ro bị phát hiện bất thường khi treo dài và ngăn vòng lặp lỗi tiêu tốn tài nguyên hoặc khóa phiên chơi.

### V. Quản lý State, Lưu trữ & Hiệu năng

- **Định danh Storage cố định**: BẮT BUỘC giữ nguyên các key `localStorage` (`sfl-auto-farmer-settings-v1`, `sfl-auto-farmer-panel-position`, `sfl-auto-farmer-running`) và `sessionStorage` (`sfl-auto-farmer-error-refresh-history`). Mọi setting mới PHẢI có giá trị mặc định an toàn, có cơ chế migrate khi thay đổi mặc định, và tương thích ngược với `parseSettingsBackup`.
- **Tối ưu vòng lặp Tick & Nền tab**:
  - BẮT BUỘC tái sử dụng cache theo `_tickId` (`_snapTick`, `_fibersTick`, `_ctxTick`, `_bridgeTick`, `_sceneTick`); KHÔNG quét lại toàn bộ DOM/Fiber nhiều lần trong cùng một tick.
  - KHÔNG cập nhật DOM UI khi tab ẩn (`document.hidden`) hoặc panel đang thu gọn (`isMinimized`), đồng thời vẫn duy trì nhịp nền ổn định bằng cơ chế chống throttle của trình duyệt.
- **Dọn dẹp tài nguyên**: Mọi task chạy ngầm (`*Task`), timer, audio keep-alive và cờ tạm BẮT BUỘC được giải phóng sạch sẽ trong `stop()`.

*Lý do*: Giữ nhẹ CPU/RAM khi treo nhiều giờ, bảo toàn cấu hình đã lưu của người dùng và đảm bảo trạng thái dừng luôn sạch.

### VI. Tiêu chuẩn Kiểm thử & Bàn giao Code từ AI

- **Unit Test**: Mọi hàm thuần (tính toán thời gian, lọc hạt giống, tính lãi/lỗ P2P, parse backup JSON) phải có test trong `tests/*.test.cjs` và vượt qua `node scripts/build.js --verify` (exit code `0`).
- **Quy chuẩn xuất mã**: Sửa trực tiếp trên từng file mô-đun tương ứng trong `src/` thay vì sửa file đầu ra `sunflower_land_auto_farmer.js`. Mọi giá trị phụ thuộc bản cập nhật game chưa kiểm chứng thực tế phải tách riêng và gắn nhãn `UNVERIFIED`.

*Lý do*: Đảm bảo mọi logic nghiệp vụ cốt lõi đều kiểm chứng được tự động trước phát hành và tránh lỗi âm thầm do mã rút gọn hoặc giả định chưa xác thực.

## Ràng buộc Kỹ thuật & Định danh Cố định

- **Nền tảng đích**: Trình duyệt chạy Tampermonkey/Greasemonkey trên `https://sunflower-land.com/*`.
- **Thư mục mô-đun phát triển (đích)**: `src/core/`, `src/modules/`, `src/ui/`, `src/data/`, `src/captcha/` -> build ra `sunflower_land_auto_farmer.js` bằng script thuần Node.js.
- **Bảng màu UI chuẩn**: `--bg: #101b1b`, `--card: #172625`, `--accent: #b4e181`, `--line: #344a44`.
- **Storage keys cố định**:
  - `localStorage`: `sfl-auto-farmer-settings-v1`, `sfl-auto-farmer-panel-position`, `sfl-auto-farmer-running`
  - `sessionStorage`: `sfl-auto-farmer-error-refresh-history`

## Quy trình Phát triển & Cổng Kiểm soát Chất lượng

- Mọi thay đổi tính năng mới hoặc sửa lỗi PHẢI đi qua các cổng kiểm tra tối thiểu trước khi phát hành:
  1. Kiểm tra cú pháp file phát hành bằng `node --check sunflower_land_auto_farmer.js` (exit code 0).
  2. Chạy toàn bộ unit test thuần Node (`node --test tests/*.test.cjs`) đạt 100% PASS.
  3. Xác nhận tương thích ngược với `parseSettingsBackup` và không vi phạm Event Isolation / Shadow DOM / `stop()` cleanup.
  4. Mọi selector DOM, tên event XState hoặc tên asset mới chưa kiểm chứng trên bản game thực tế PHẢI đặt trong khối `UNVERIFIED` riêng để rà soát trước khi phát hành.

## Governance

- Hiến pháp dự án này có hiệu lực cao nhất đối với mọi đặc tả (`spec.md`), kế hoạch (`plan.md`), danh sách tác vụ (`tasks.md`) và quá trình triển khai mã nguồn của Sunflower Land Auto Farmer.
- **Quy trình sửa đổi**: Mọi thay đổi nguyên tắc PHẢI được ghi nhận rõ lý do, cập nhật trực tiếp qua `/speckit-constitution`, kèm kế hoạch chuyển đổi nếu ảnh hưởng đến dữ liệu lưu trữ hoặc cấu trúc build hiện tại.
- **Chính sách phiên bản (Semantic Versioning)**:
  - **MAJOR**: Gỡ bỏ hoặc định nghĩa lại nguyên tắc không tương thích ngược.
  - **MINOR**: Thêm nguyên tắc/mục mới hoặc mở rộng đáng kể quy định quản trị.
  - **PATCH**: Làm rõ câu chữ, sửa lỗi chính tả hoặc tinh chỉnh không đổi ngữ nghĩa.
- **Kiểm tra tuân thủ**: Mỗi kế hoạch triển khai (`/speckit-plan`) và rà soát chéo (`/speckit-analyze`) BẮT BUỘC đối chiếu trực tiếp với 6 nguyên tắc cốt lõi trong tài liệu này; mọi ngoại lệ kỹ thuật tạm thời PHẢI được giải trình rõ trước khi thực thi.

**Version**: 1.0.0 | **Ratified**: 2026-12-15 | **Last Amended**: 2026-12-15
