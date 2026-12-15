# Học máy nâng cao: nhận dạng và soát lỗi chữ công văn tiếng Việt

Bài tập học phần Học máy nâng cao. Kho gồm hai phần học máy và hệ thống quản lý công văn dùng chúng.

| Phần | Nội dung | Vị trí |
| --- | --- | --- |
| Tinh chỉnh VietOCR | Học chuyển giao trên ảnh dòng công văn: sinh dữ liệu, huấn luyện, đánh giá CER/WER | [training/](training/), [kết quả tập độc lập](training/tap_doc_lap/README.md) |
| Soát chính tả sau OCR | Mô hình kênh nhiễu kết hợp bigram âm tiết, chạy ngay trong trình duyệt | [training/chinh_ta/](training/chinh_ta/README.md), [mã suy diễn](src/app/services/kiemTraChinhTa.ts) |
| Hồ sơ thực nghiệm | Giao thức, bảng số, biểu đồ, dự đoán từng dòng và mã tái lập | [experiments_report](bao_cao_hoc_may_nang_cao/experiments_report/README.md), [mục lục dữ liệu](bao_cao_hoc_may_nang_cao/DU_LIEU.md) |
| Ứng dụng | Tiếp nhận công văn, OCR, soát chính tả, ký số | [src/](src/), [services/](services/) |

Kết quả chính:

- Trên 12 văn bản kiểm tra độc lập (1.816 dòng), tinh chỉnh giảm CER từ 0,48% xuống 0,07%.
- Bộ soát chính tả đạt F1 0,939 trên lỗi mô phỏng (3.000 câu). Trên lỗi OCR thật, F1 chỉ còn 0,415–0,732 sau khi loại khỏi kho học các văn bản trùng với tập đánh giá. Mô hình kèm trong kho được học từ toàn bộ kho văn bản, nên số đo của nó trên các tập đó sẽ lạc quan hơn.

Không kèm trong kho vì dung lượng: ảnh huấn luyện, trọng số đã tinh chỉnh (khoảng 150 MB). Địa chỉ máy chủ trong `deploy/` và `scripts/` đã được thay bằng giá trị mẫu.

---

## Hệ thống quản lý công văn

Nghiên cứu các kỹ thuật xử lý chữ ký số và nhận diện ký tự quang học OCR hiện đại, ứng dụng trong phát triển thử nghiệm hệ thống thông tin hỗ trợ quản lý công văn đi và đến của một đơn vị.

## Chạy ứng dụng

**Cách nhanh nhất — một cú bấm:**

| Hệ điều hành | Chạy |
| --- | --- |
| Windows | bấm đúp **`run.bat`** |
| Linux, macOS | **`./run.sh`** |

Script kiểm tra Docker và Node.js trước, thiếu cái nào thì nói rõ thiếu gì và tải ở đâu; tự tạo `.env` với `JWT_SECRET` ngẫu nhiên (giá trị mẫu trong `.env.example` ai cũng biết, để nguyên thì bất kỳ ai cũng tự ký được thẻ đăng nhập hợp lệ); cài thư viện; dựng PostgreSQL và API; đợi API lên rồi mới mở trình duyệt.

Chỉ dựng `postgres` và `api`, KHÔNG dựng `ocr-service` — ảnh Docker của nó khoảng 5GB và lần đầu build rất lâu. Cần OCR máy chủ thì bật riêng:

```bash
docker compose up -d ocr-service     # lần đầu tải model, mất vài phút
```

**Cách thủ công**, nếu muốn tự làm từng bước:

```bash
cp .env.example .env                  # đổi JWT_SECRET trước khi chạy thật
npm i
docker compose up -d postgres api     # database + API (bắt buộc để lưu dữ liệu thật)
npm run dev
```

Mở http://localhost:5173 — trang đăng nhập có nút "Tài khoản demo — đăng nhập nhanh" cho cả 6 vai trò (chỉ hiện ở chế độ phát triển).

## Build

```bash
npm run build        # kiểm tra kiểu TypeScript rồi đóng gói
npm run build:fast   # chỉ đóng gói, bỏ qua bước kiểm tra kiểu
```

## Các mô-đun công nghệ đã tích hợp thật

### OCR Service — PaddleOCR + VietOCR (độ chính xác cao, tự host)

Engine OCR thứ hai chạy trong Docker, hiện thực hóa thiết kế OCR Service (mục 5.6 tài liệu kiến trúc):

- **PaddleOCR (DB detector)** phát hiện vùng chữ — chịu tốt ảnh chụp nghiêng, mờ, nền màu.
- **VietOCR (TransformerOCR)** nhận dạng từng dòng — mô hình chuyên tiếng Việt, chính xác hơn hẳn Tesseract.
- Tự host hoàn toàn: dữ liệu công văn **không rời khỏi hạ tầng của đơn vị** (không gọi dịch vụ đám mây).

```bash
docker compose up -d ocr-service   # build lần đầu tải model, mất vài phút
```

Khi triển khai, dịch vụ này nằm ở đường dẫn `/ocr` của tên miền, ví dụ `https://ocr.example.com/ocr`.

Chất lượng đo bằng script trong kho, không phải con số kể lại — bản gõ tay đối chiếu nằm ở `services/ocr-service/tests/moc_chuan/`:

```bash
docker compose up -d ocr-service
python services/ocr-service/tests/do_cer.py            # tự dò ảnh trong data/congvan
```

| Công văn | Ảnh | CER | WER | Độ tin cậy | Thời gian |
| --- | --- | --- | --- | --- | --- |
| 2653/UBCK-QLCB (Ủy ban Chứng khoán Nhà nước) | **chụp điện thoại** 3024×4032, có bóng đổ, giấy cong | **0,58%** | 3,01% | 93,0% | 18,5s |
| 6082/VPCP-KGVX (Văn phòng Chính phủ) | scan 960×1221, con dấu đỏ đè khu chữ ký | **1,79%** | 3,53% | 91,6% | 16,7s |

Hai con số đó là của **mô hình đã tinh chỉnh** trên công văn hành chính Việt Nam
(xem `training/`). So với mô hình nền của VietOCR, cùng một image Docker chỉ khác
trọng số: 1,35% → 0,58% và 3,44% → 1,79%, tức giảm 57% và 48% số lỗi. Đo thêm ở mức
DÒNG trên 5 văn bản để riêng hẳn, không dòng nào lọt vào huấn luyện: 1,28% → 0,94%.

CER đo trên văn bản **dựng lại theo trình tự đọc của thể thức** — đúng thứ văn thư nhìn thấy và đúng thứ được lưu vào hồ sơ. Không đo trên trường `text` thô, vì trường đó giữ trình tự vật lý nên phần đầu công văn (hai cột cạnh nhau) bị nối thành một dòng: đo kiểu đó ra 8,56% và 5,71%, nhưng phần lớn "lỗi" đếm được là do **thứ tự** chứ không phải đọc sai chữ. Script in cả hai số để thấy rõ khoảng cách này.

Các tham số dưới đây được chọn bằng đo đạc chứ không theo trực giác, nên đừng đổi nếu chưa đo lại:

| Tham số | Giá trị | Vì sao không lấy giá trị "nghe hợp lý hơn" |
| --- | --- | --- |
| `image_max_width` của VietOCR | 512 | Dòng công văn A4 quét ở 3000px có tỉ lệ 38:1, bị ép ngang 2,5 lần. Nới lên 1536 tưởng là sửa được gốc, đo ra thì **tệ hơn**: chuỗi đặc trưng dài hơn lúc huấn luyện nên mô hình cắt cụt dòng |
| Lề nền quanh dòng chữ (`OCR_CROP_MARGIN`) | 0,12 lần chiều cao dòng | **Tham số nặng ký nhất.** Khung dò của DB ôm sát nét chữ: 42% số mép khung có lề mỏng dưới 0,05 chiều cao dòng. Ảnh dòng không lề nằm ngoài phân bố huấn luyện của VietOCR nên bộ giải mã phát token rác ở đầu/cuối ("xãi phòng, chống dịch Covid-19**1**"). Không phải lỗi beam search — giải mã tham lam sai y hệt. Nới tứ giác khung trên **ảnh gốc** (không dán pixel giả, vì phần nét đã bị cắt chỉ ảnh gốc mới có). Quét cả dải rồi mới chốt: đáy nằm ở 0,12-0,16, lề dày hơn lại xấu đi vì đệm bị tính vào lúc co ảnh về chiều cao cố định |
| Cắt dòng dài (`OCR_MAX_CROP_ASPECT`) | 0 = suy từ cấu hình vietocr (`(512-10)/32` ≈ 15,7) | Cách đúng để xử lý dòng dài: cắt thành các đoạn vừa tỉ lệ mô hình quen. Nhát cắt phải rơi vào khe giữa hai **TỪ** — lấy cột ít mực nhất (`argmin`) thì 52% số nhát rơi vào khe giữa hai **chữ cái**, xẻ đôi một từ và bộ giải mã dựng nửa từ mồ côi thành từ khác ("cườn"+"g thực hiện" → "trong thực hiện"). Còn bản thân **con số trần thì gần như không đổi được gì** (bảng dưới) — giữ giá trị suy ra chỉ vì nó tự đổi theo nếu ai chỉnh `VIETOCR_MAX_WIDTH`, chứ đừng kỳ vọng nó cứu lỗi |
| Beam search (`VIETOCR_BEAMSEARCH`) | bật — **nhưng xem mục dưới** | Ban đầu bật để chặn lỗi nặng nhất của seq2seq: vọng lại mảnh từ vừa đọc ("Kỹ Nghệ Lạnh **Lạn**", "Nhà nước **Mớc**"), khi đó lỗi ký tự 7,6% → 6,0%. Sau khi có lề nền thì **hết tác dụng** — xem "Beam search giờ đã thừa" |
| `det_limit_side_len` | 960 | Không có giá trị nào thắng ở mọi ảnh: nâng lên 1920 thì ảnh **chụp điện thoại** 3024px tốt lên (CER 1,35% → 1,03%) còn bản **scan** 960px xấu đi (3,44% → 4,20%) — hợp lý, vì với bản scan thì 1920 là phóng to ảnh lên chứ không thêm được chi tiết nào. Giữ 960 (mặc định PaddleOCR, cũng là mức mô hình DB được huấn luyện quanh đó) và chậm hơn không đáng kể |

Một hướng tưởng chắc ăn nhưng đã thử và loại bỏ: chuẩn hóa độ sáng nền + CLAHE cho ảnh chụp điện thoại làm lỗi ký tự vọt từ 10,2% lên 15,5%, vì ảnh sau xử lý khác hẳn dữ liệu VietOCR từng thấy.

Từ bịa (`thuận`, `thuật`, `Thị`...) mà mô hình sinh ra ở đầu/cuối dòng **không lọc được bằng ngưỡng độ tin cậy** — đo ra chúng có độ tin cậy 0,83-0,87 trong khi dòng thật `- HSX;` chỉ 0,89, đặt ngưỡng là mất dòng thật trước. Chúng nằm lẫn trong chuỗi của một vùng chứ không thành vùng riêng, nên phải chặn từ gốc: **chừa lề nền quanh dòng chữ** (lực đòn bẩy lớn nhất), cắt đúng khe giữa hai từ, rồi mới đến beam search.

Tách riêng công của từng tham số bằng cách chạy cùng một image Docker với biến môi trường khác nhau (`do_cer.py --dich-vu`), nên bảng dưới không lẫn ảnh hưởng của bất cứ thay đổi mã nguồn nào:

| Cấu hình | CER — UBCK (ảnh chụp) | CER — VPCP (scan) |
| --- | --- | --- |
| Mốc: không lề, trần ghim 14 | 2,25% | 8,60% |
| Chỉ đổi trần tỉ lệ | 2,64% | 9,50% |
| **Chỉ thêm lề nền** | **1,35%** | 3,51% |
| Cả hai (đang dùng) | 1,35% | **3,44%** |

Kết luận **ngược với trực giác ban đầu** nên ghi lại cho rõ: gần như toàn bộ cải thiện đến từ **lề nền**, còn con số trần tỉ lệ đứng một mình lại làm *xấu đi* ở cả hai công văn. Nó chỉ hoà vốn khi đã có lề. Đây là lý do mọi tham số ở đây phải đo trước khi tin — nếu đổi cả hai cùng lúc rồi nhìn con số tổng, sẽ kết luận nhầm rằng cả hai đều có công.

#### Beam search: một tham số đổi chiều hai lần

| Cấu hình | CER — UBCK | CER — VPCP | Thời gian |
| --- | --- | --- | --- |
| Mô hình **nền**, beam search | 1,35% | 3,44% | 18,5s · 16,7s |
| Mô hình **nền**, tham lam | 1,35% | 3,44% | 8,5s · 7,8s |
| Đã **tinh chỉnh**, tham lam | 0,58% | 2,27% | 8,5s · 7,8s |
| Đã **tinh chỉnh**, beam search | **0,58%** | **1,79%** | 18,5s · 16,7s |

Với mô hình **nền**, beam search quả thật vô dụng — lề nền đã chữa đúng nguyên nhân sinh ra hiện tượng vọng từ nên nó hết chỗ để bù, và đã định tắt để nhanh gấp đôi.

Với mô hình **đã tinh chỉnh** thì nó có ích trở lại: trên bản scan, 2,27% xuống 1,79%. Hợp lý — mô hình được nắn về đúng miền công văn nên phân bố xác suất sắc hơn, tìm kiếm theo chùm mới có cái để chọn.

Bài học đáng ghi: một tham số **"đã đo là vô dụng" có thể hữu dụng trở lại** sau khi đổi thứ khác. Đo lại sau mỗi lần đổi trọng số, đừng chốt vĩnh viễn.

Con dấu đỏ đóng đè lên khu vực chữ ký gây **hai** hỏng hóc trái ngược nhau, và cả hai đều **không lọc được bằng ngưỡng màu**: chữ trên vành dấu (cần bỏ) cho tỉ lệ mực đỏ 0,117, còn dòng chức danh người ký (cần giữ) cho 0,172 — hạ ngưỡng đủ để bắt cái thứ nhất là mất luôn cái thứ hai. Hỏng hóc nặng hơn nằm sớm hơn nhiều so với chỗ ai cũng nghĩ: nét dấu chạm chân chữ khiến contour dòng chữ **hàn dính** với cung vành dấu, tứ giác bao quanh phình rỗng, DB chấm điểm bằng trung bình xác suất trên chính tứ giác đó nên điểm tụt về xấp xỉ độ đặc — dòng `BỘ TRƯỞNG, CHỦ NHIỆM` của công văn 6082/VPCP-KGVX có độ đặc 0,291, điểm 0,3176 < `box_thresh` 0,60 nên **mất hẳn từ khâu dò vùng**, chưa kịp đến tầng bố cục. Cách chữa xoá cả hai bằng một việc: **khử pixel đỏ trước khi dò vùng** (chỉ để dò — ảnh cắt đưa vào nhận dạng vẫn lấy từ ảnh gốc, vì làm trắng pixel đỏ đục thủng nét chữ bị dấu đè, đọc ra `TRƯỞNG, CHỦ NHIỆM` mất chữ `BỘ`). Độ đặc lên 0,817, điểm 0,819; còn chữ vành dấu thì không tạo nổi contour. Không thêm ngưỡng mới nào — dùng lại đúng điều kiện đỏ bão hoà sẵn có. Trên máy chủ dùng chung, dịch vụ được đặt sau ba lớp bảo vệ để không ảnh hưởng các website khác:

| Biện pháp | Giá trị |
| --- | --- |
| Trần bộ nhớ container | 2.500 MB (thực dùng ~1,2 GB) — Docker kill riêng nó thay vì để kernel chọn nhầm dịch vụ khác |
| Giới hạn CPU | 3 trên 4 nhân, `OMP_NUM_THREADS=3` — luôn chừa trọn một nhân cho nginx và bốn website khác trên cùng máy |
| Swap | 4 GB, `vm.swappiness=10` — đệm cho các đợt tải cao |
| Cổng | Chỉ `127.0.0.1:8001`, ra Internet qua nginx |
| Profile Docker | `--profile ocr`, `docker compose up -d` mặc định không kéo theo |

```bash
./scripts/deploy-vps.sh ocr     # xây và khởi động dịch vụ OCR trên máy chủ
```

Khi service chạy, bước "Tiếp nhận công văn" tự nhận diện và mặc định chọn engine này (có thể chuyển về Tesseract trong UI). Kiểm tra: http://localhost:8000/health · Mã nguồn: `services/ocr-service/`.

### OCR trình duyệt (tesseract.js — Tesseract WASM, tiếng Việt)

- Chạy hoàn toàn trong trình duyệt tại luồng **Tiếp nhận công văn** (`/vtdv/receive`): upload ảnh JPG/PNG hoặc PDF scan → nhận dạng bằng engine Tesseract với dữ liệu ngôn ngữ `vie`.
- PDF được dựng ảnh từng trang bằng `pdfjs-dist` trước khi OCR.
- Bóc tách tự động các trường nghiệp vụ (RQ1): **Số hiệu, Ngày ban hành, Cơ quan gửi, Trích yếu, Loại văn bản** — điền sẵn vào form metadata để văn thư đối soát.
- Độ tin cậy (confidence) hiển thị là số liệu thật do Tesseract trả về và được lưu vào hồ sơ + workflow history.
- Lưu ý: lần OCR đầu tiên cần internet để tải `vie.traineddata` từ CDN; các lần sau dùng cache trình duyệt.
- Mã nguồn: `src/app/services/ocrService.ts`.

### Chữ ký số (Web Crypto API — RSASSA-PKCS1-v1_5 2048 bit / SHA-256)

- Màn **Ký số văn bản** (`/ld/sign`, `/tp/sign`) sinh cặp khóa RSA-2048 thật; khóa bí mật ở chế độ **non-extractable** lưu trong IndexedDB (không thể xuất khỏi trình duyệt — mô phỏng hành vi USB Token).
- Bước "Xác thực khóa ký" là một **challenge mật mã thật**: ký nonce ngẫu nhiên rồi xác minh bằng khóa công khai.
- Khi ký: hệ thống băm SHA-256 payload chuẩn hóa của văn bản và ký RSA; bản ghi chữ ký (hash, chữ ký base64, khóa công khai PEM, serial chứng thư, thời điểm) lưu kèm văn bản.
- Trang chi tiết văn bản có panel **Xác minh chữ ký**: dựng lại payload từ nội dung hiện tại và verify bằng WebCrypto — văn bản bị sửa sau khi ký sẽ cho kết quả **KHÔNG HỢP LỆ** (thể hiện tính toàn vẹn/chống chối bỏ — RQ2). Mỗi lần xác minh đều ghi vào lịch sử xử lý.
- Giới hạn demo cần nêu rõ khi bảo vệ: chứng thư là bản **tự cấp** (không do CA công cộng phát hành) và chữ ký chưa nhúng PAdES vào file PDF. Production cần CA thật (VNPT-CA, Viettel-CA...) + ký PAdES.
- Mã nguồn: `src/app/services/cryptoService.ts`, `src/app/components/documents/SignatureVerificationCard.tsx`.

### Luồng vận hành thật (không còn dữ liệu demo tĩnh)

Mọi màn hình quản trị/thống kê đều đọc dữ liệu sinh ra từ thao tác thật, thay cho các mảng số liệu viết sẵn trước đây:

- **Nhật ký hệ thống** (`/admin/audit`): mỗi thao tác nghiệp vụ (tiếp nhận, OCR, ghi sổ cấp 1/cấp 2, phân công, gửi kết quả, duyệt, trả lại, ký số, xác minh chữ ký, phát hành, đăng nhập/đăng xuất) đều ghi một bản ghi audit — đúng quy tắc số 9 trong `congvan_workflows new.md`. Lần chạy đầu, nhật ký được dựng lại từ chính lịch sử `workflow[]` của các công văn.
- **Thông báo**: sinh tự động theo bảng định tuyến vai trò (ghi sổ cấp 1 → báo Văn thư phòng ban; ghi sổ cấp 2 → báo Trưởng phòng; phân công → báo đúng chuyên viên được giao; duyệt cấp phòng → báo Lãnh đạo; chuyển ký → báo đúng người ký...). Badge chuông đếm số chưa đọc thật, đánh dấu đã đọc được lưu lại.
- **Quản lý OCR** (`/admin/ocr`): lịch sử các lượt OCR thật kèm engine, độ tin cậy, thời gian xử lý và số trường bóc tách được.
- **Chứng thư số** (`/admin/certificates`): đọc trực tiếp chứng thư RSA-2048 do Web Crypto sinh trong IndexedDB; số lần sử dụng đếm từ chữ ký thật của văn bản; thu hồi lưu vào danh sách CRL cục bộ.
- **Dashboard & báo cáo**: biểu đồ theo tháng, theo thứ trong tuần, phân bổ trạng thái/loại văn bản/phòng ban, hoạt động theo giờ, số lượt ký — tất cả tính từ dữ liệu công văn, nhật ký và hàng đợi OCR. Các nút "Xuất báo cáo" xuất CSV thật (kèm BOM cho Excel tiếng Việt).

Mã nguồn: `src/app/context/ActivityContext.tsx`, `src/app/utils/workflowEvents.ts`, `src/app/utils/reportData.ts`.

### Cấu hình vận hành có tác dụng thật

Màn **Cấu hình hệ thống** (`/admin/settings`) đọc và ghi thẳng bảng `system_settings`. Nguyên tắc là chỉ đưa vào đây những tham số hệ thống **thực sự đọc và tuân theo** — mỗi dòng hiển thị luôn vị trí trong mã nguồn dùng đến nó, nên không có công tắc nào để cho đẹp:

| Tham số | Có tác dụng ở đâu |
| --- | --- |
| Tên hệ thống, tên đơn vị | Thanh tiêu đề ứng dụng |
| Thời gian hết phiên | Tự động đăng xuất khi không thao tác đủ lâu |
| Ghi nhật ký kiểm toán | Tắt là máy chủ ngừng nhận bản ghi nhật ký nghiệp vụ |
| Thời gian giữ nhật ký | Nút "Dọn nhật ký cũ" xóa bản ghi quá hạn |
| Ngôn ngữ nhận dạng | Bộ dữ liệu ngôn ngữ nạp vào Tesseract |
| Ngưỡng độ tin cậy OCR | Dưới ngưỡng thì bắt buộc đối soát thủ công, ghi cảnh báo vào nhật ký |
| Cảnh báo chứng thư hết hạn | Mốc chuyển trạng thái "sắp hết hạn" ở màn Chứng thư số |
| Dung lượng tệp tối đa | Giới hạn kiểm ở cả trình duyệt lẫn máy chủ (HTTP 413) |

Chỉ quản trị viên ghi được (403 với vai trò khác), giá trị ngoài khoảng cho phép bị chặn (400), và mọi thay đổi đều vào nhật ký.

### Không còn dữ liệu trình diễn trong luồng nghiệp vụ

Các màn hình trước đây hiển thị số liệu viết sẵn nay đều tính từ dữ liệu thật:

- **Trợ lý tra cứu** (thay panel "AI Assistant" trả lời cứng): so khớp ý định bằng từ khóa tiếng Việt rồi truy vấn thẳng danh sách công văn, nhật ký và hàng đợi OCR — trả lời kèm từng bản ghi và đường dẫn để mở ra đối chiếu. Không dùng mô hình ngôn ngữ. Mã nguồn: `src/app/utils/assistant.ts`.
- **Tóm tắt văn bản** (thay "AI Tóm tắt" ghép chuỗi mẫu): thuật toán trích rút TF-ISF kèm trọng số vị trí và từ khóa hành động. Câu tóm tắt là câu **nguyên văn** của hồ sơ, kèm tỷ lệ nén để kiểm chứng — không có câu nào do máy sinh ra nên không thể bịa nội dung. Mã nguồn: `src/app/utils/textSummary.ts`, kiểm thử: `tests/unit/text-summary.test.mjs`.
- **Bản dự thảo của chuyên viên**: đọc từ bảng `documents` theo người soạn; xóa dự thảo gọi API thật, máy chủ chỉ chấp nhận khi văn bản còn ở trạng thái `DU_THAO` và đúng người soạn.
- **Mẫu nét ký**: vẽ tay hoặc tải ảnh lên rồi lưu vào bảng `user_signatures`, dùng lại được ở máy khác. Đây là phần hình thức; giá trị pháp lý vẫn thuộc về chữ ký số RSA.
- **Quản lý người dùng**: không còn danh sách mô phỏng đệm sẵn; phòng ban lấy từ endpoint `/departments`.
- **Thống kê phòng ban**: số văn bản đã xử lý/phát hành, việc đang chạy và tỷ lệ đúng hạn đếm từ công văn thật (`src/app/utils/departmentStats.ts`). Tỷ lệ đúng hạn để trống khi chưa hồ sơ nào ghi thời hạn, thay vì hiện một con số không dựa trên gì.
- **Badge trên menu**: đếm từ hàng đợi thật của từng vai trò.
- **Nhãn thống kê**: "Công văn đến trong tháng" đếm đúng tháng hiện tại (trước đây gắn nhãn cố định "Tháng 6/2024" cho tổng số toàn hệ thống).

### Hệ thống khởi động rỗng khi triển khai thật

Bộ công văn dùng để trình diễn nằm riêng ở `src/app/context/demoSeedData.ts` và chỉ được nạp khi bật `VITE_SEED_DEMO_DATA=true`. Bản phát hành bị `.env.production` ép về `false`, nên:

- Gói phát hành **không mang theo** dòng dữ liệu trình diễn nào (kiểm tra được bằng `grep` trên `dist/`).
- Đơn vị mới triển khai đăng nhập vào sẽ thấy hệ thống trống kèm hướng dẫn bắt đầu từ "Tiếp nhận công văn"; mọi số liệu hình thành từ chính thao tác nghiệp vụ.

Gỡ bộ trình diễn khỏi một database đã chạy:

```bash
npm run db:reset-documents    # xóa công văn, nhật ký, thông báo, hàng đợi OCR
```

Lệnh này giữ nguyên tài khoản, phòng ban, phân quyền và cấu hình hệ thống; có bước xác nhận trước khi xóa.

### Các bảng nghiệp vụ đều có dữ liệu thật

Lược đồ thiết kế 35 bảng nhưng một thời gian dài chỉ vài bảng được ghi. Nay:

| Bảng | Được ghi khi nào |
| --- | --- |
| `ocr_results`, `ocr_extracted_fields` | Mỗi lượt OCR — lưu **text thô** và các trường **máy** bóc tách, tách bạch với giá trị văn thư đã đối soát để hậu kiểm được. Đây cũng là dữ liệu cho chỉ mục full-text phục vụ tra cứu toàn văn |
| `certificates` | Khóa công khai được đăng ký lên máy chủ khi sinh cặp khóa; khóa bí mật vẫn non-extractable trong trình duyệt |
| `digital_signatures` | Mỗi lần ký, kèm hash và chữ ký base64 |
| `signature_verifications` | Mỗi lần xác minh — lưu thành **lịch sử**, không ghi đè như cột jsonb trước đây |
| `document_book_counters` | Bộ đếm cấp số sổ có khóa tranh chấp |
| `role_permissions` | Ma trận RBAC, máy chủ đọc để chặn |
| `user_signatures` | Mẫu nét ký hiển thị |
| `login_attempts` | Nguồn cho màn "Lịch sử đăng nhập" |

### Lưu trữ dữ liệu

- Nguồn dữ liệu chính là **PostgreSQL** qua API service; `localStorage` chỉ còn là bộ đệm và chế độ dự phòng khi chưa bật backend.
- File đính kèm được **tải lên và lưu thật trên máy chủ** (volume Docker `api_files`), có checksum SHA-256 đối chiếu mỗi lần tải về; blob URL chỉ dùng để xem trước ngay sau khi chọn tệp.

## Backend & Database (PostgreSQL + API service)

```bash
docker compose up -d postgres api     # database + API
docker compose up -d                  # thêm ocr-service và pgAdmin
npm run dev                           # frontend
```

**Dữ liệu được lưu thật trong PostgreSQL**, không còn phụ thuộc localStorage:

- **API service** (`services/api/`, cổng 4000) — Express + `pg`, kiến trúc route → repository → database đúng mẫu Service Layer/Repository trong thuyết minh. Endpoint: `/auth/login`, `/documents`, `/audit-logs`, `/notifications`, `/ocr-jobs`.
- **Đăng nhập thật**: mật khẩu so khớp bằng **bcrypt phía server** (bảng `users.password_hash`), trả về **JWT** hết hạn sau 8 giờ. Mật khẩu thô không còn nằm trong mã nguồn frontend.
- **Mọi thao tác nghiệp vụ ghi thẳng vào database**: công văn (`documents`), lịch sử xử lý (`document_workflow_history`), nhật ký (`audit_logs`), thông báo (`notifications`), hàng đợi OCR (`ocr_jobs`).
- **Phân quyền phía server**: mỗi bước chuyển trạng thái đều được API kiểm tra theo "Bảng trách nhiệm theo đối tượng" (mục 4.3 và 5.3 tài liệu workflow) — gọi thẳng API bằng vai trò sai vẫn bị từ chối 403 và ghi vào nhật ký an ninh. Riêng bước ký số kiểm tra đúng người được giao và ủy quyền còn hiệu lực (quy tắc số 8 và 13). Mã nguồn: `services/api/src/authorization.js`.
- **File đính kèm lưu thật**: bản gốc (PDF/scan) được tải lên máy chủ, lưu vào volume Docker và ghi metadata + **checksum SHA-256** vào bảng `document_files`. Khi mở lại, hệ thống kiểm tra checksum và cảnh báo nếu tệp bị thay đổi. Endpoint tải file yêu cầu JWT.
- **Quản lý người dùng dùng chung bảng `users`**: tài khoản admin tạo trên giao diện được băm bcrypt phía server và **đăng nhập được ngay** với đúng vai trò (trước đây danh sách quản trị và danh sách đăng nhập là hai nguồn tách rời). Khóa tài khoản là soft delete để giữ dấu vết nghiệp vụ.
- **Kiểm chứng**: xóa sạch localStorage rồi đăng nhập lại trên trình duyệt khác — toàn bộ công văn, trạng thái, lịch sử, nhật ký và tệp đính kèm vẫn còn, vì chúng nằm trong PostgreSQL.
- Khi API chưa chạy, ứng dụng tự chuyển về chế độ localStorage để vẫn demo được.

Lần đầu chạy, frontend đẩy bộ dữ liệu nền lên database (`POST /documents/bootstrap`); các lần sau đọc thẳng từ database.

### Khởi động lại database từ đầu

```bash
docker compose down -v && docker compose up -d postgres api
```

Toàn bộ lược đồ nằm trong **một tệp duy nhất** `database/init/01_schema.sql` (35 bảng, schema riêng `qlcv`), chạy tự động khi container PostgreSQL khởi tạo lần đầu. Tệp chia thành 6 phần theo thứ tự phụ thuộc:

| Phần | Nội dung |
| --- | --- |
| 1 | Lược đồ nghiệp vụ cốt lõi: người dùng/tổ chức, danh mục, công văn (documents, versions, files, recipients, book entries), workflow (instances, steps, approvals, assignments, signing_delegations), OCR (jobs, results, extracted_fields + chỉ mục full-text phục vụ RQ3), chữ ký số (certificates, digital_signatures, signature_verifications), thông báo, audit log, outbox messaging |
| 2 | Cột và bảng phục vụ trạng thái nghiệp vụ của ứng dụng + `document_workflow_history` |
| 3 | Dữ liệu nền: tổ chức, phòng ban, 6 tài khoản theo 6 vai trò (mật khẩu bcrypt) |
| 4 | Bảo mật đăng nhập: `password_reset_tokens` (OTP băm bcrypt), `login_attempts` |
| 5 | `system_settings` — tham số vận hành quản trị viên đặt được |
| 6 | `user_signatures` — mẫu nét ký hiển thị của từng người dùng |

Xem `database/README.md` để biết thông tin kết nối và pgAdmin.

## Bảo mật

| Cơ chế | Hiện thực |
| --- | --- |
| Xác thực | bcrypt phía server + JWT hết hạn 8 giờ (`TOKEN_TTL`) |
| Phân quyền | Ba lớp ở máy chủ: **vai trò** (bảng chuyển trạng thái), **phòng ban** (chỉ phòng chủ trì/soạn thảo được thao tác), **trường dữ liệu** (sổ cấp 1 chỉ văn thư đơn vị, sổ cấp 2 chỉ văn thư phòng ban, kết quả xử lý chỉ chuyên viên được giao) — `services/api/src/authorization.js` |
| Phạm vi dữ liệu | `GET /documents` và `/notifications` lọc theo vai trò/phòng ban/người nhận ngay trong truy vấn, không gửi toàn bộ về trình duyệt rồi mới ẩn |
| Bất biến sau khi ký | Văn bản ở `DA_KY_SO`, `DA_PHAT_HANH`, `HOAN_TAT`, `LUU_TRU` không sửa được nội dung; chữ ký số không xoá và không thay được qua API |
| Ma trận RBAC | Lưu bảng `role_permissions`, máy chủ đọc để chặn; giao diện chỉ dùng để ẩn/hiện menu |
| Cấp số sổ | Máy chủ cấp từ `document_book_counters` có khoá tranh chấp; số trùng trong năm bị từ chối 409 |
| Chống dò mật khẩu | Khóa tài khoản sau 5 lần sai trong 15 phút + giới hạn tần suất theo IP (`LOGIN_RATE_LIMIT`) |
| Khôi phục mật khẩu | OTP 6 số sinh bằng `crypto.randomInt`, **chỉ lưu bản băm bcrypt**, hiệu lực 5 phút, tối đa 5 lần thử |
| Header HTTP | `helmet`, tắt `x-powered-by`, CORS giới hạn theo danh sách `CORS_ORIGINS` |
| Toàn vẹn tệp | Checksum SHA-256 lưu trong `document_files`, đối chiếu ở mỗi lần tải về |
| Nhật ký an ninh | Mọi lần từ chối quyền được ghi `ACCESS_DENIED` vào `audit_logs` |

`JWT_SECRET` bắt buộc dài từ 32 ký tự; khi `NODE_ENV=production` mà thiếu hoặc quá ngắn, API **dừng khởi động** thay vì chạy với khóa mặc định.

Đăng nhập nhanh bằng tài khoản mẫu bị chặn ở hai lớp: tệp `.env.production` (đã commit) ép `VITE_ENABLE_DEMO_LOGIN=false` nên mọi bản `vite build` đều loại bỏ danh sách tài khoản và mật khẩu ngay khi biên dịch, bất kể máy người build đang đặt cờ gì trong `.env` cục bộ; CI còn quét lại `dist/` và **đánh trượt** nếu tìm thấy mật khẩu mẫu.

## Biến môi trường

Sao chép `.env.example` thành `.env` rồi chỉnh:

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `JWT_SECRET` | — | Khóa ký JWT, tối thiểu 32 ký tự (bắt buộc đổi khi chạy thật) |
| `TOKEN_TTL` | `8h` | Thời hạn token |
| `CORS_ORIGINS` | `http://localhost:5173,...` | Danh sách origin được phép gọi API |
| `LOGIN_RATE_LIMIT` | `20` | Số lần đăng nhập tối đa từ một IP trong 15 phút |
| `NODE_ENV` | `development` | Đặt `production` để bật kiểm tra cấu hình nghiêm ngặt |
| `VITE_OCR_SERVICE_URL` | `http://localhost:8000` | Địa chỉ OCR Service |
| `VITE_ENABLE_DEMO_LOGIN` | `true` (dev) | Nút đăng nhập nhanh; bản phát hành luôn tắt |
| `VITE_SEED_DEMO_DATA` | `true` (dev) | Nạp bộ công văn trình diễn; bản phát hành luôn tắt |

## Kiểm thử

```bash
npm run typecheck    # TypeScript strict, không lỗi
npm run test:unit    # bộ tách trường OCR — chạy độc lập, không cần hạ tầng
npm run test:e2e     # 8 bộ đầu-cuối bằng Playwright — cần dựng hạ tầng trước:
                     #   LOGIN_RATE_LIMIT=500 docker compose up -d postgres api
                     #   npm run dev
                     # (trần đăng nhập mặc định là 20 lượt/15 phút, cả bộ cần ~25)
npm test             # chạy cả hai
```

Bộ đầu-cuối kiểm chứng những điều không thể khẳng định bằng mắt: dữ liệu thật nằm trong PostgreSQL (xóa sạch localStorage vẫn khôi phục được), API chặn đúng thao tác sai vai trò, tệp trên đĩa khớp checksum, và bản PDF phát hành chứa chữ ký RSA cùng hash SHA-256 đọc lại được. Mỗi bài **tự tạo dữ liệu của mình** nên chạy lại nhiều lần hoặc chạy riêng lẻ đều được.

Trước khi chạy E2E:

```bash
LOGIN_RATE_LIMIT=500 docker compose up -d --build postgres api
npm run dev
npx playwright install chromium     # lần đầu
```

Đặt `PLAYWRIGHT_CHROMIUM_PATH` nếu Chromium nằm ngoài kho mặc định của Playwright.

## Tích hợp liên tục

`.github/workflows/ci.yml` chạy trên mỗi push và pull request vào `develop`/`main`:

1. Kiểm tra kiểu TypeScript ở chế độ strict.
2. Kiểm thử đơn vị bộ tách trường OCR.
3. Đóng gói bản phát hành và **chặn merge nếu mật khẩu tài khoản mẫu lọt vào bundle**.
4. Dựng PostgreSQL + API bằng Docker Compose, chạy web dev server rồi thực thi toàn bộ bộ kiểm thử đầu-cuối.

## Hiệu năng gói phát hành

Mỗi màn hình nghiệp vụ được nạp trễ theo tuyến đường (`src/app/routes.ts`), các thư viện nặng tách thành chunk riêng (`vite.config.ts`). Bộ OCR (`tesseract.js`) và bộ dựng PDF (`pdfjs-dist`) chỉ tải khi người dùng thực sự quét văn bản — xem `src/app/services/ocrLazy.ts`.

Kết quả: gói khởi động giảm từ **2.785 kB xuống 151 kB** (gzip 646 kB → 32 kB); tài khoản Lãnh đạo không còn phải tải mã của màn hình Quản trị hay 1,3 MB engine OCR chỉ để vào ký duyệt.

## Triển khai production

Tên miền trong phần này là ví dụ: **https://ocr.example.com**.

Kiến trúc trên máy chủ — máy chủ này dùng chung với nhiều dịch vụ khác nên bộ triển khai được thiết kế để hoà vào, không chiếm chỗ:

```
Internet ──HTTPS──▶ nginx (đã có sẵn trên máy chủ)
                     ├── /api/*  ──▶ 127.0.0.1:4100  (container API)
                     └── /*      ──▶ /var/www/ocr-qlcv (file tĩnh)

                    Docker (mạng riêng, không mở cổng ra ngoài)
                     ├── qlcv_prod_api       Express + JWT
                     └── qlcv_prod_postgres  PostgreSQL 16
```

- **PostgreSQL không mở cổng ra host** — máy chủ đã có một PostgreSQL khác ở 5432, hai bên không đụng nhau.
- **API chỉ lắng nghe 127.0.0.1** — nginx là lớp duy nhất tiếp xúc Internet.
- **TLS** do Let's Encrypt cấp qua certbot, tự động gia hạn; HTTP chuyển hướng 301 sang HTTPS.
- **Giao diện là file tĩnh** do nginx phục vụ, không chạy thêm container (tiết kiệm RAM).

Tệp cấu hình: [deploy/docker-compose.prod.yml](deploy/docker-compose.prod.yml), [deploy/nginx-site.conf](deploy/nginx-site.conf).

### Phát hành phiên bản mới

```bash
export VPS_PASSWORD='...'          # hoặc cấu hình khóa SSH rồi bỏ dòng này
./scripts/deploy-vps.sh            # cả giao diện lẫn API
./scripts/deploy-vps.sh web        # chỉ giao diện, không khởi động lại API
./scripts/deploy-vps.sh api        # chỉ API + lược đồ database
```

Script tự kiểm tra kiểu TypeScript, đóng gói với `VITE_API_URL` trỏ về tên miền, **chặn phát hành nếu gói chứa mật khẩu mẫu hoặc công văn dựng sẵn**, rồi kiểm tra lại `/api/health` sau khi xong.

### Bí mật production

`deploy/.env.prod` (đã gitignore) chứa `JWT_SECRET` và mật khẩu database sinh ngẫu nhiên khi triển khai; trên máy chủ nằm ở `/root/qlcv-ocr-cks/.env` với quyền 600. Mật khẩu 6 tài khoản nghiệp vụ trên bản production **khác với mật khẩu mẫu trong mã nguồn** — không thể đăng nhập vào hệ thống thật bằng thông tin đọc được từ repo.

## Kiến trúc & tài liệu

- `architecture_congvan_full_defense.md` — kiến trúc tổng thể, thiết kế dữ liệu, sequence diagram.
- `congvan_workflows new.md` — workflow nghiệp vụ chi tiết theo vai trò và state machine.
- `tests/README.md` — mô tả từng bộ kiểm thử và điều kiện chạy.
