# Feature Specification: Tách mô-đun mã nguồn & Pipeline Build Node.js thuần (`001-modular-build`)

**Feature Branch**: `001-modular-build`

**Created**: 2026-12-15

**Status**: Completed — Đã tách 24 mô-đun & xác minh khớp 100% SHA-256

**Input**: Tách file userscript hiện tại (`sunflower_land_auto_farmer.js`, 10.565 dòng) thành các mô-đun trong `src/` (`core/`, `data/`, `ui/`, `captcha/`, `modules/`), kèm `scripts/build.js` (Node.js thuần) gộp lại thành 1 file userscript duy nhất giống hệt 100% logic cũ và tự động chạy `node --check`.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Đóng gói userscript đơn từ các mô-đun `src/` giống hệt 100% bản gốc (Priority: P1)

Là người phát triển Sunflower Land Auto Farmer, tôi muốn tách file userscript nguyên khối thành các mô-đun rõ ràng theo trách nhiệm trong `src/` và chạy `node scripts/build.js` để ghép lại thành 1 file userscript duy nhất có hành vi giống hệt 100% bản gốc.

**Why this priority**: Đây là nền tảng cốt lõi của Hiến pháp Mục I (phát triển theo mô-đun, phát hành 1 file userscript zero-dependency) và loại bỏ hoàn toàn rủi ro hồi quy (regression) khi tách code.

**Independent Test**: Chạy `node scripts/build.js`, so sánh mã băm SHA-256 (hoặc `git diff`) giữa file đầu ra và bản gốc trước khi tách, đồng thời chạy `node --check` và toàn bộ 203 unit test trong `tests/*.test.cjs`.

**Acceptance Scenarios**:

1. **Given** toàn bộ mô-đun trong `src/` đã được tách đúng ranh giới từ bản gốc `v1.5.39`, **When** chạy `node scripts/build.js`, **Then** script tạo ra file userscript đầu ra duy nhất, tự chạy `node --check` đạt exit code `0`, và nội dung khớp 100% logic (0 diff chức năng, 203/203 unit test PASS).
2. **Given** người phát triển chỉnh sửa một mô-đun độc lập (ví dụ `src/modules/delivery.js`), **When** chạy `node scripts/build.js`, **Then** file userscript đầu ra được cập nhật đúng thay đổi đó, giữ nguyên cấu trúc IIFE duy nhất `(() => { "use strict"; ... })()` và chạy `node --check` ngay lập tức.

---

### User Story 2 - Đồng bộ `@version` và phát hiện lỗi sớm trong quá trình build (Priority: P2)

Là người phát triển, tôi muốn `scripts/build.js` tự động đồng bộ `@version` từ một nguồn duy nhất và báo lỗi ngay nếu thiếu file mô-đun trong danh sách ghép hoặc có lỗi cú pháp JavaScript.

**Why this priority**: Tránh tình trạng quên tăng `@version` khiến Tampermonkey không nhận bản cập nhật mới, và chặn ngay việc phát hành file lỗi cú pháp.

**Acceptance Scenarios**:

1. **Given** thiếu một file mô-đun được khai báo trong manifest của `scripts/build.js`, **When** chạy `node scripts/build.js`, **Then** script dừng ngay với exit code khác `0` và in thông báo tiếng Việt chỉ rõ đường dẫn file bị thiếu.
2. **Given** một file trong `src/` có lỗi cú pháp JS, **When** chạy `node scripts/build.js`, **Then** bước `node --check` tự động bắt lỗi, in vị trí dòng lỗi và trả về exit code khác `0`.
3. **Given** phiên bản trong nguồn cấu hình phiên bản thay đổi (ví dụ `1.5.39` → `1.5.40`), **When** chạy `node scripts/build.js`, **Then** trường `// @version` trong header userscript đầu ra được đồng bộ tự động.

---

### User Story 3 - Tương thích 100% với bộ Unit Test hiện có và quy chuẩn AI handoff (Priority: P3)

Là người phát triển sử dụng AI hỗ trợ, tôi muốn toàn bộ 203 unit test thuần Node (`tests/*.test.cjs`) tiếp tục chạy PASS trên file đầu ra mà không cần viết lại, đồng thời có thể đọc/sửa từng mô-đun nhỏ gọn trong `src/` thay vì đọc cả file 10.565 dòng.

**Why this priority**: Đáp ứng Hiến pháp Mục VI (tách hàm thuần, unit test độc lập bằng Node `assert` trước khi phát hành) và giảm quá tải ngữ cảnh khi bảo trì.

**Acceptance Scenarios**:

1. **Given** file userscript đã được build từ `src/`, **When** chạy `node --test tests/*.test.cjs`, **Then** tất cả 203/203 test đạt PASS mà không cần sửa ranh giới slice nào trong `tests/`.
2. **Given** cần sửa lỗi ở một tính năng cụ thể (ví dụ Crafting Box, Delivery, Power Skills), **When** mở đúng file tương ứng trong `src/modules/`, **Then** kích thước mỗi file nằm trong phạm vi dễ đọc (~100–1.600 dòng) thay vì 10.565 dòng.

---

### Edge Cases

- **Chênh lệch kết thúc dòng (CRLF vs LF trên Windows)**: `scripts/build.js` phải chuẩn hóa nhất quán line ending (khuyến nghị giữ `\r\n` hoặc `\n` thống nhất theo bản gốc) để `git diff` sạch và so sánh byte/hash không bị nhiễu.
- **Thứ tự khai báo `const`/`let` (TDZ — Temporal Dead Zone)**: Một số biến chia sẻ giữa UI và module (ví dụ `uiInitComplete`, `seedInventory`, `deliveryDisabledNpcs`, `saveSettings`) nhạy cảm với thứ tự khai báo trong IIFE; thứ tự ghép trong manifest BẮT BUỘC bảo toàn nguyên thứ tự gốc.
- **Ranh giới slice của `tests/*.test.cjs`**: Bộ test hiện tại cắt hàm từ file userscript bằng `source.indexOf(...)` (ví dụ `  function allTreesChopped(`, `  let deliveryTask = null,`, `  let craftingTask = null,`). `scripts/build.js` KHÔNG ĐƯỢC chèn comment/wrapper phá vỡ khoảng giữa các marker slice này.
- **Sai khác tên file đầu ra cần xác nhận**: Yêu cầu gọi tên `sunflower-auto-farmer.user.js`, trong khi repo hiện tại, `constitution.md` Mục I, `@updateURL`/`@downloadURL` của Tampermonkey và 100% file trong `tests/*.test.cjs` đều dùng tên `sunflower_land_auto_farmer.js`.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống PHẢI tách toàn bộ mã nguồn từ `sunflower_land_auto_farmer.js` thành các mô-đun đặt trong `src/` theo các nhóm thư mục: `src/core/`, `src/data/`, `src/ui/`, `src/captcha/`, `src/modules/` (và `src/meta.js` cho Userscript header).
- **FR-002**: Hệ thống PHẢI cung cấp `scripts/build.js` viết bằng Node.js thuần (chỉ dùng built-in `node:fs`, `node:path`, `node:child_process`, không cài thêm `npm` dependency hay bundler).
- **FR-003**: `scripts/build.js` PHẢI ghép các mô-đun theo đúng thứ tự phụ thuộc đã khai báo thành một file userscript duy nhất nằm trong 1 IIFE `(() => { "use strict"; ... })()`, giữ nguyên 100% logic cũ.
- **FR-004**: `scripts/build.js` PHẢI tự động đồng bộ `@version` vào header userscript khi build.
- **FR-005**: `scripts/build.js` PHẢI tự động chạy `node --check <output-file>` ngay sau khi ghi file và trả exit code khác `0` nếu lỗi cú pháp hoặc thiếu mô-đun.
- **FR-006**: `scripts/build.js` PHẢI hỗ trợ cờ `--verify` (tùy chọn) để tự động chạy thêm `node --test tests/*.test.cjs` sau `node --check`.
- **FR-007**: File đầu ra BẮT BUỘC giữ nguyên tên `sunflower_land_auto_farmer.js` (khớp `constitution.md` Mục I, giữ nguyên link `@updateURL`/`@downloadURL` cho Tampermonkey và 203 unit tests hiện có).

### Key Entities

- **Build Manifest**: Danh sách có thứ tự các file mô-đun trong `src/` xác định chính xác thứ tự nối vào IIFE đầu ra.
- **Userscript Bundle**: File phát hành đơn (`sunflower_land_auto_farmer.js`) được tạo ra từ `scripts/build.js`.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `node scripts/build.js` hoàn thành trong dưới 2 giây trên máy cục bộ, exit code `0`, không cần bất kỳ gói `node_modules` nào.
- **SC-002**: File đầu ra khớp 100% nội dung logic so với bản gốc `v1.5.39` (0 thay đổi hành vi, xác minh bằng diff trực tiếp).
- **SC-003**: `node --check` đạt exit code `0` và `node --test tests/*.test.cjs` đạt **203/203 PASS** (0 fail) trên file vừa build.
- **SC-004**: Không còn file mô-đun nghiệp vụ nào vượt quá 2.000 dòng; mỗi tính năng lớn (Power Skills, Hen House, Cooking, Delivery, Crafting Box, CAPTCHA...) nằm gọn trong 1 file riêng trong `src/`.

---

## Assumptions

- Giai đoạn `001-modular-build` là **pure structural refactor** (tách file 1:1, không đổi thuật toán, không đổi UI, không thêm tính năng mới như Quick Profiles hay Session Guard — các tính năng đó sẽ làm ở các spec tiếp theo).
- Giai đoạn `001-modular-build` **tạm giữ nguyên** metadata header hiện tại (`@grant GM_xmlhttpRequest`, `@grant unsafeWindow`, `@connect sfl.world`) để đảm bảo 100% tương thích logic Delivery P2P hiện hành; việc chuyển sang `@grant none` (nếu muốn) sẽ được tách thành một spec riêng vì ảnh hưởng trực tiếp tới việc gọi API `sfl.world` (CORS).
- Môi trường phát triển có sẵn Node.js (hiện tại `v24.20.0`).
