# Bộ kiểm thử tự động

## Cách chạy

```bash
npm run test:unit    # Không cần dịch vụ nào — chạy được ngay, dùng trong CI
npm run test:e2e     # Cần API + dev server, xem ghi chú ngay dưới
npm test             # Chạy cả hai
```

Bộ đầu-cuối cần ba thứ, trong đó thứ ba hay bị quên:

```bash
LOGIN_RATE_LIMIT=500 docker compose up -d postgres api
npm run dev
```

`LOGIN_RATE_LIMIT` là bắt buộc: cả bộ đăng nhập khoảng 25 lượt, còn mặc định của API
là 20 lượt mỗi 15 phút cho mỗi địa chỉ — đúng mức chặt của bản chạy thật. Chạm trần
thì các bài phía sau đổ hàng loạt với những câu nghe như database hỏng ("không đăng
nhập được tài khoản quản trị", "chỉ thấy 1 tài khoản"). `run-e2e.mjs` đọc hạn mức
còn lại trước khi chạy và dừng ngay với hướng dẫn, nhưng biết trước vẫn hơn. CI đã
đặt sẵn giá trị này.

## Phân loại

### `unit/` — kiểm thử logic thuần
Chạy trực tiếp trên mã nguồn (được esbuild đóng gói sang `tests/.build/`), không cần
database hay trình duyệt. Đây là bộ chạy trong CI ở mỗi lần push.

| Tệp | Nội dung kiểm tra |
|---|---|
| `ocr-field-extractor.test.mjs` | Bóc tách Số hiệu / Ngày / Cơ quan / Trích yếu từ text OCR; chuẩn hóa ký tự OCR nhầm; không lấy nhầm dữ liệu của văn bản được nhắc trong nội dung |
| `text-summary.test.mjs` | Tóm tắt trích rút: câu tóm tắt phải **nguyên văn** bản gốc, giữ đúng thứ tự, kết quả tái lập được, nhận diện mốc thời hạn |

### `e2e/` — kiểm thử đầu-cuối trên hệ thống thật
Lái trình duyệt Chromium thật (Playwright) và gọi API thật. Cần Docker + dev server.

| Tệp | Nội dung kiểm tra |
|---|---|
| `authorization.test.mjs` | Phân quyền phía server: vai trò sai bị 403 dù gọi thẳng API; đúng người ký mới ký được; dữ liệu không bị sửa bởi thao tác trái quyền |
| `database-persistence.test.mjs` | Dữ liệu nằm thật trong PostgreSQL: xóa sạch localStorage, trình duyệt mới vẫn khôi phục đủ công văn, lịch sử, nhật ký |
| `activity-flow.test.mjs` | Nhật ký và thông báo sinh từ thao tác nghiệp vụ, định tuyến đúng vai trò |
| `file-storage.test.mjs` | Upload/tải bản gốc, checksum SHA-256, chặn truy cập không token |
| `file-upload-ui.test.mjs` | Luồng tiếp nhận công văn kèm tệp trên giao diện, mở lại từ trình duyệt khác |
| `user-management.test.mjs` | Tài khoản admin tạo trên giao diện đăng nhập được ngay với đúng vai trò |
| `signed-pdf.test.mjs` | Ký số trên giao diện → máy chủ sinh PDF thật có khối chữ ký, hash SHA-256, tiếng Việt có dấu |
| `settings-and-signature.test.mjs` | Cấu hình lưu thật vào `system_settings` và **có tác dụng** (tắt nhật ký thì máy chủ ngừng ghi); mẫu nét ký lưu riêng theo người dùng |

## Lưu ý khi chạy E2E

### Mỗi bài tự tạo dữ liệu của mình

Các bài cần một công văn ở trạng thái cụ thể (chờ ký số, chờ ghi sổ cấp 2…) sẽ **tự đặt
bản ghi đó qua API trước khi kiểm tra**, dùng `app_id` cố định nên chạy lại chỉ ghi đè
chính nó. Nhờ vậy không bài nào phụ thuộc hàng đợi do bài khác để lại — chạy riêng lẻ,
chạy lại nhiều lần hay đổi thứ tự đều cho cùng kết quả.

| Bài | Bản ghi tự tạo |
|---|---|
| `authorization.test.mjs` | `ib-e2e-authorization` — công văn đến ở `DA_CHUYEN_XU_LY` |
| `database-persistence.test.mjs` | `ib-e2e-persistence` — công văn đến chờ ghi sổ cấp 2 |
| `signed-pdf.test.mjs` | `ob-e2e-signed-pdf` — công văn đi chờ Lãnh đạo ký |

Muốn xóa sạch để chạy lại từ trạng thái trắng:

```bash
docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks \
  -c "TRUNCATE qlcv.documents, qlcv.audit_logs, qlcv.notifications, qlcv.ocr_jobs, qlcv.document_files CASCADE;"
```

### Giới hạn tần suất đăng nhập

Cả bộ kiểm thử đăng nhập vài chục lần từ cùng một IP, vượt ngưỡng chống dò mật khẩu
mặc định (20 lần/15 phút) và sẽ nhận `429`. Khởi động API với ngưỡng nới rộng:

```bash
LOGIN_RATE_LIMIT=500 docker compose up -d --build postgres api
```

Ngưỡng chỉ đọc từ biến môi trường, giá trị mặc định khi chạy thật vẫn là 20.

### Trình duyệt

```bash
npx playwright install chromium
```

`tests/e2e/browser.mjs` tìm Chromium theo thứ tự: biến `PLAYWRIGHT_CHROMIUM_PATH` →
kho mặc định của Playwright → đường dẫn cài sẵn trên máy phát triển. Nhờ vậy bộ kiểm
thử chạy được cả trên Windows lẫn trên CI (Ubuntu).
