# Kết quả hoàn thiện đánh giá OCR độc lập và trích xuất metadata

**Tiến độ mới nhất kiểm tra lúc 23:57 ngày 27/09/2026:** đã hoàn tất tạo nhãn
dòng nháp cho **40/40 trang, 1.669 crop**; [trang soát dòng đầy đủ](data/test_ung_vien/nhan_dong_ung_vien/soat_dong.html)
đã được tạo. Chuẩn bị ảnh train đạt **368/1.022 trang (36%), 6.249 dòng giữ**;
huấn luyện 12.000 bước chưa bắt đầu. OCR metadata đang chờ checkpoint. CSV
metadata chính thức vẫn có 0 bản được nhập xác nhận, chưa có hai JSON benchmark.
Các tiến trình chuẩn bị train/giám sát/OCR metadata còn hoạt động, chưa ghi nhận
lỗi. Các mốc thấp hơn bên dưới là snapshot trước đó.

**Trạng thái: đã hoàn thiện công cụ và chuẩn bị dữ liệu; chưa hoàn tất hai thực nghiệm.** Chưa có CER/WER trên tập kiểm tra độc lập hoặc Precision/Recall/F1 metadata mới để đưa vào bài báo. Không dùng kết quả kiểm thử phần mềm hoặc nhãn AI nháp thay cho kết quả thực nghiệm.

Báo cáo chụp trạng thái lúc **21:58:31 ngày 27/09/2026, giờ Việt Nam** (`2026-09-27T14:58:31.8602978Z`). Các con số tiến độ bên dưới thuộc thời điểm này; tiến trình nền có thể tiếp tục thay đổi. Bản chụp dữ liệu nguồn nằm trong [trang_thai_readme.json](output/bao_cao_hoan_thien_danh_gia/trang_thai_readme.json).

**Cập nhật tiếp lúc 22:27:49 ngày 27/09/2026:** đã chọn thêm 41 PDF công khai, tạo trang soát 52 ứng viên metadata và đang cắt nhãn dòng bằng service OCR thật. Xem mục 8 và [bản chụp trạng thái mới](output/bao_cao_hoan_thien_danh_gia/tiep_tuc_20260927.json). Các mốc chuẩn bị train trong mục 4 là snapshot trước đó.

## 1. Mục tiêu và kết quả tổng hợp

| Giai đoạn theo yêu cầu | Đã thực hiện | Trạng thái còn lại |
|---|---|---|
| 1. Hạ tầng tập kiểm tra độc lập | Cấu trúc dữ liệu, kiểm tra trùng lặp, lọc corpus, tạo nhãn dòng và trang soát | Chưa chốt tập test chính thức, phạm vi và nhãn dòng |
| 2. Đánh giá OCR độc lập | Công cụ so sánh mô hình, chỉ số dòng/trang, bootstrap theo văn bản, lưu predictions và nguồn | Chưa chạy benchmark trên tập độc lập đã đóng băng |
| 3. Đánh giá metadata | Mẫu CSV, hướng dẫn gán nhãn, công cụ đánh giá; trang soát 11 nháp cũ + 41 PDF công khai | Có 52 ứng viên; 0 văn bản có nhãn chính thức trong CSV; cần ít nhất 50 bản đã soát |
| 4. Huấn luyện lại sạch | Người dùng đã yêu cầu thực hiện; runtime/GPU hoạt động, corpus và 40.000 ảnh tổng hợp đã chuẩn bị | Đang chuẩn bị ảnh scan thật; chưa bắt đầu mẻ huấn luyện 12.000 bước |
| 5. Cập nhật kết quả vào LaTeX | Công cụ xuất ba bảng từ JSON thật; sửa trình bày bản thảo hiện tại | Chưa có hai JSON thực nghiệm nên chưa cập nhật số liệu khoa học mới |

Không sửa hoặc ghi đè [do-chinh-xac.json](database/moc-do/do-chinh-xac.json). `git diff -- database/moc-do/do-chinh-xac.json` không có thay đổi khi kiểm tra. SHA-256 tại thời điểm báo cáo: `940a511d1a21db47a65e8ffc1d2c80eccacc8da2b27b7a3a1f8718b7f53903b9`.

## 2. Đánh giá OCR trên tập kiểm tra độc lập

### 2.1. Dữ liệu và nhãn đã chuẩn bị

- Thu thập 11 văn bản scan ứng viên, tổng cộng 40 trang. File tiến độ do người dùng cung cấp đánh dấu đã soát cả 40 trang; bản nhập giữ nguyên dữ liệu nguồn và kiểm tra hash PDF.
- Lưu bản soát tại [soat_nguoi/466bc5d28cab](data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/), với hồ sơ nhập ở [bao_cao_nhap.json](data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/bao_cao_nhap.json).
- Chuẩn bị nhãn theo phạm vi chữ đọc được và hồ sơ vùng bỏ qua. Tọa độ do AI đề xuất chưa phải xác nhận đã bao phủ toàn bộ dấu, chữ ký và chữ bị che.
- Công cụ nhãn test giữ các dòng khó, gắn cờ để soát thay vì loại dòng lệch trên 40%. Cờ ít nghi vấn không thay thế việc kiểm tra mọi dòng.
- Thư mục `data/test_doc_lap/` hiện có **0 thư mục văn bản với `thong_tin.json`**. 11 ứng viên đã soát chưa được chuyển thành một tập test chính thức đã đóng băng.

Đã chuẩn bị thư mục dữ liệu ngoài Git và quy ước:

```text
data/test_doc_lap/
  <ma_van_ban>/
    ban_quet.pdf              # hoặc anh_*.jpg
    ban_chuan.txt
    thong_tin.json
    ban_chuan_trang/
      trang_0001.txt
  nhan_dong.tsv
  dong_bang.json
```

Chi tiết đầu vào và điều kiện đóng băng: [README tập dữ liệu](data/test_doc_lap/README.md), [README tạo nhãn](training/README_tao_nhan_test.md), [README đánh giá OCR](training/README_danh_gia_test.md).

### 2.2. Kiểm tra trùng lặp

Đối chiếu với TXT trong `data/OCR`, các TXT ghép với PDF scan, corpus tổng hợp hiện có và năm văn bản phát triển. Dùng bộ lọc hiện có: chuẩn hóa NFKC, giữ dấu, khớp chính xác hoặc 8-gram với ngưỡng 0,8; cảnh báo khi tỷ lệ dòng trùng vượt 5%.

Kết quả kiểm tra dữ liệu:

| Nội dung kiểm tra | Kết quả | Nguồn |
|---|---:|---|
| Văn bản có cảnh báo chồng lấp trên ít nhất một nguồn | 10/11 | `output/phan_tich_trung_lap/BAO_CAO_TRUNG_LAP.md` |
| PDF trùng byte với các PDF cũ | 0/11 | Cùng báo cáo và JSON truy nguồn |

**Chưa kết luận tập ứng viên không có rò rỉ dữ liệu.** Không trùng byte không chứng minh không trùng nội dung. Quốc hiệu, tiêu ngữ, viện dẫn và các gram rải rác trong đoạn dài có thể gây cảnh báo; cần đọc từng đối chiếu trước khi kết luận. Không đổi ngưỡng hoặc tự xóa dòng test để làm giảm tỷ lệ trùng.

Mở [doi_chieu_trung_lap.html](output/phan_tich_trung_lap/doi_chieu_trung_lap.html) để xem các dòng nguồn cạnh nhãn. Bằng chứng chi tiết: [trung_lap_tung_dong.json](output/phan_tich_trung_lap/trung_lap_tung_dong.json).

### 2.3. Công cụ đánh giá đã hoàn thiện

[training/danh_gia_test.py](training/danh_gia_test.py) và thư viện chỉ số dùng chung hỗ trợ:

- Mức dòng: CER, WER, exact-line accuracy; tổng hợp theo mẫu số và macro theo văn bản.
- Khoảng tin cậy 95% bằng bootstrap lấy mẫu lại **theo văn bản**, 1.000 lần.
- Mức trang: CER theo trình tự đọc, dùng lại `theo_trinh_tu_doc` của công cụ hiện có.
- CER không phụ thuộc thứ tự: ghép các dòng bằng Hungarian để tối thiểu tổng khoảng cách Levenshtein ký tự; đệm dòng rỗng để tính cả lỗi dòng thừa và thiếu. Mẫu số là tổng ký tự dòng chuẩn, không tính newline.
- Bảng theo từng văn bản và hồ sơ gồm commit, ngày chạy, cấu hình, hash nguồn/trọng số/script và predictions.
- Cấu hình đo: detector side 960, crop margin 0,12, beam search; phạm vi loại trừ áp dụng giống nhau ở các mô hình. Khung giao cả vùng giữ và vùng bỏ gây dừng để tránh bỏ nhầm lỗi.

Chỉ số mức dòng trên ảnh crop cố định không đánh giá đầy đủ lỗi detector bỏ sót chữ. Đánh giá mức trang cần bản chuẩn riêng từng trang và phạm vi đã chốt.

### 2.4. Kết quả thực nghiệm hiện có và chưa có

| Chỉ số | Kết quả cũ trên tập phát triển | Tập độc lập mới |
|---|---:|---|
| CER mức dòng của mô hình lần 2 lịch sử | 0,98% | Chưa đo — `\chk{--}` |
| WER mức dòng của mô hình lần 2 lịch sử | 3,36% | Chưa đo — `\chk{--}` |
| Số dòng của phép đo cũ | 2.316 | Chưa chốt |
| Số văn bản của phép đo cũ | 5 | Chưa chốt tập chính thức |
| CER nền mức dòng trong hồ sơ cũ | 1,28% | Chưa đo — `\chk{--}` |

Các số cũ được đọc từ `database/moc-do/do-chinh-xac.json`, **không phải phép đo chạy lại trong công việc này**. Dù ghi chú cũ nói văn bản được để riêng khi huấn luyện, chúng đã dùng trong chọn mô hình và chưa có kiểm toán toàn bộ chồng lấp corpus; bài báo cần gọi đây là **development set**. Kết quả trang lưu trữ cũ thiếu predictions và thủ tục tái lập đầy đủ nên không dùng làm kết luận định lượng mới.

File kết quả độc lập dự kiến: `database/moc-do/do-chinh-xac-test-doc-lap.json`. **File chưa tồn tại tại thời điểm báo cáo.**

## 3. Đánh giá trích xuất metadata theo từng trường

### 3.1. Dữ liệu gán nhãn

Đã tạo [nhan_truong.csv](data/metadata_nhan/nhan_truong.csv), [HUONG_DAN_GAN_NHAN.md](data/metadata_nhan/HUONG_DAN_GAN_NHAN.md) và `phan_nhom.csv`. Các cột nhãn gồm mã văn bản, số/ký hiệu, ngày ban hành, cơ quan ban hành, trích yếu, loại văn bản, người ký và ghi chú.

Có **11 nhãn nháp AI** tại [nhan_truong_AI_CHUA_XAC_NHAN.csv](data/metadata_nhan/nhan_truong_AI_CHUA_XAC_NHAN.csv), với hồ sơ nguồn riêng. Đã bổ sung **41 PDF công khai** và metadata do portal công bố, hợp thành **52 ứng viên** trên trang soát. CSV chính thức hiện có **0 dòng dữ liệu**. Không dùng nhãn nháp như nhãn được người gán nhãn xác nhận.

Mỗi văn bản cần đầu ra OCR thật trong `data/metadata_nhan/ocr/<ma_van_ban>.txt`. Không chép bản chuẩn vào đây để giả đầu ra OCR. Quy ước ô trống là trường không có; ngày ban hành dùng `dd/mm/yyyy` và không lấy ngày trong dấu ĐẾN thay ngày ban hành.

### 3.2. Công cụ và định nghĩa chỉ số

[scripts/danh_gia_metadata.mjs](scripts/danh_gia_metadata.mjs) tái sử dụng extractor TypeScript hiện tại, không chỉnh luật dựa trên kết quả test:

- Chuẩn hóa NFKC, gộp khoảng trắng, không phân biệt hoa/thường, **giữ dấu tiếng Việt**.
- Exact-match accuracy từng trường và record exact match.
- TP là giá trị trích đúng và nhãn có giá trị. Trích sai giá trị tính **cả FP và FN**; trích khi nhãn trống tính FP; bỏ sót khi nhãn có tính FN.
- Precision = TP/(TP+FP); Recall = TP/(TP+FN); F1 = 2PR/(P+R). Trường hợp không có mẫu số xử lý theo quy ước trong công cụ, không diễn giải như đạt tuyệt đối.
- CER ký tự bổ sung cho trường trích yếu; phân nhóm sạch/suy giảm/ảnh chụp.
- Đồng thuận từng trường nếu ít nhất 20% văn bản có nhãn độc lập của người thứ hai.

**Giới hạn extractor:** hiện chỉ xuất năm trường còn lại, chưa hỗ trợ `nguoi_ky`; báo cáo giữ trạng thái này, không gán một tỷ lệ thành công giả cho trường chưa hỗ trợ.

### 3.3. Kết quả thực nghiệm

**Chưa có exact-match, Precision, Recall, F1, CER trích yếu hoặc record exact match trên dữ liệu thật.** Công cụ dừng khi chưa đủ 50 văn bản có nhãn/phân nhóm/đầu ra OCR. File `database/moc-do/metadata-theo-truong.json` chưa tồn tại tại thời điểm báo cáo.

Ngưỡng 50 văn bản là yêu cầu của kế hoạch đánh giá này, không phải quy định nộp bài bắt buộc của Springer.

## 4. Huấn luyện lại sạch: đã khởi động bước chuẩn bị

Checkpoint lần tinh chỉnh thứ hai lịch sử chưa tìm thấy dưới dạng tệp trọng số đầy đủ. Theo yêu cầu tiếp theo của người dùng, đã chuẩn bị **mẻ huấn luyện lại mới**, không gọi đó là khôi phục mô hình lần 2 lịch sử.

| Hạng mục | Kết quả chuẩn bị | Nguồn |
|---|---:|---|
| Corpus riêng sau lọc | 2.112.192 ký tự | `training/du_lieu/huan_luyen_sach_20260927/bao_cao_corpus_sach.json` |
| Dòng nguồn bị loại theo bộ lọc | 4.706 | Cùng hồ sơ corpus |
| Ảnh tổng hợp đã sinh | 40.000 | `tong_hop/bao_cao_loai_tru.json` trong thư mục mẻ sạch |
| Nhãn đề xuất bị loại | 2.271/42.271 | Cùng hồ sơ sinh ảnh |
| Nhãn tổng hợp còn khớp nguồn dành riêng theo bộ lọc | 0/40.000 | `kiem_tra_nhan_sinh.json` trong thư mục mẻ sạch |
| Trang scan train đã xử lý tại snapshot | 123 | Bản chụp `trang_thai_readme.json` |
| Dòng scan train giữ tại snapshot | 2.432 | Cùng bản chụp; chưa phải số cuối mẻ |

Nguồn train scan gồm 25 văn bản cũ, loại năm văn bản phát triển. Các ảnh của 11 ứng viên mới không đưa vào train. Lọc nhãn train trùng nguồn dành riêng không đồng nghĩa toàn bộ tập test đã được chứng minh độc lập.

Đã dựng môi trường Python riêng tại `training/.venv`, tải trọng số nền và chạy service OCR trên ảnh thử riêng. GPU GTX 1650 thực hiện được một bước `Trainer.step` với batch 24, width 512. Đây là bằng chứng runtime/bộ nhớ, **không phải kết quả chất lượng mô hình**: [kiem_tra_runtime.json](output/runtime_ocr/kiem_tra_runtime.json), [thu_lo_24.json](output/runtime_ocr/thu_lo_24.json).

Pipeline tại snapshot: **`WAITING_FOR_TRAINING_IMAGES`**. Khi chuẩn bị đủ ảnh thật và các hash đầu vào khớp, tiến trình giám sát sẽ chạy cấu hình 12.000 bước, batch 24, max LR `3e-5`, seed `20260811`. Chưa có hồ sơ hoàn tất `hoan_tat_huan_luyen.json`.

Checkpoint đích sau khi hoàn tất thực sự:

```text
training/ket_qua/sach_20260927/vgg_transformer_hanhchinh_sach_final.pth
```

Theo dõi [tien_do_pipeline.json](output/huan_luyen_sach/tien_do_pipeline.json) và [tien_do_anh_that.json](training/du_lieu/huan_luyen_sach_20260927/tien_do_anh_that.json). Giữ máy hoạt động cho tiến trình nền; không khởi động thêm mẻ trùng. Không hứa tự phục hồi đầy đủ sau khi tắt máy. Chi tiết: [README huấn luyện sạch](training/README_huan_luyen_sach.md).

## 5. Kiểm thử và cập nhật bài báo

### 5.1. Kiểm thử đã ghi nhận

| Kiểm thử | Kết quả đã lưu | Bằng chứng |
|---|---|---|
| Python research tests | 27 test PASS | [python_research_tests.log](output/bao_cao_hoan_thien_danh_gia/evidence/python_research_tests.log) |
| Logic metadata: CSV, chuẩn hóa, FP/FN | PASS | [metadata_metrics_tests.log](output/bao_cao_hoan_thien_danh_gia/evidence/metadata_metrics_tests.log) |
| `npm run test:unit` | PASS | [npm_unit.log](output/bao_cao_hoan_thien_danh_gia/evidence/npm_unit.log) |

Đây là kết quả các lần chạy đã lưu trước khi tạo README; không chạy lại mô hình hoặc bộ test chỉ để tạo báo cáo này. Các test chỉ số dùng chuỗi minh họa, không sinh số liệu thực nghiệm cho bài báo. Các nhánh dừng do thiếu dữ liệu được lưu tại [guards.json](output/bao_cao_hoan_thien_danh_gia/evidence/guards.json).

### 5.2. Bài báo đã thay đổi gì

Bản hiện tại: `C:\Users\nguoi-dung\Downloads\Article_Title_hoan_thien.tex`; PDF cùng tên. Đã sửa trực tiếp trình bày năm bảng và ngắt một công thức, giữ template Springer `sn-jnl`. Lần kiểm tra đã lưu ghi nhận PDF 42 trang, không có cảnh báo tràn hộp hoặc tham chiếu `[?]`; đã xem các trang chỉnh sửa. Bằng chứng: [latex_layout_changes.json](output/bao_cao_hoan_thien_danh_gia/evidence/latex_layout_changes.json) và [latex_compile.log](output/bao_cao_hoan_thien_danh_gia/evidence/latex_compile.log).

**Chưa thay số liệu OCR/metadata trong bài bằng kết quả mới.** Công cụ [xuat_bang_latex.py](scripts/xuat_bang_latex.py) chỉ xuất bảng khi có cả hai JSON thật, đủ dữ liệu và vai trò checkpoint rõ ràng. Mô hình mới được ghi “Clean retraining”, không ghi “Run 2”.

Sau khi có kết quả, cần cập nhật mục tập phát triển và tập độc lập, mục metadata, phương pháp gán nhãn/kiểm tra trùng lặp, Abstract, trả lời RQ1, Limitations và Conclusion. Các mục không liên quan và template giữ nguyên. Chỉ xóa những giới hạn thực sự đã được giải quyết.

## 6. Lệnh chạy từ thư mục gốc repo

### Kiểm tra đầu vào OCR, không chạy benchmark

```powershell
& 'training/.venv/Scripts/python.exe' training/danh_gia_test.py --kiem-tra
```

Hiện lệnh dừng do chưa đủ văn bản test đã chốt. Đây là kiểm tra điều kiện đầu vào, không phải lỗi chất lượng OCR.

### Kiểm tra trùng lặp và truy nguồn

```powershell
& 'training/.venv/Scripts/python.exe' training/kiem_tra_trung_lap.py
```

```powershell
& 'training/.venv/Scripts/python.exe' training/phan_tich_trung_lap.py
```

Lệnh thứ nhất dành cho cấu trúc test chính thức; lệnh thứ hai đọc bản soát ứng viên hiện có. Xem [README truy nguồn](training/README_phan_tich_trung_lap.md).

### Tạo nhãn dòng sau khi có tập chính thức và service OCR đang chạy

```powershell
& 'training/.venv/Scripts/python.exe' training/tao_nhan_test.py --dich-vu http://127.0.0.1:8020
```

Soát mọi dòng trong HTML sinh ra và sửa TSV; không xóa dòng khó. Chốt cả nhãn trang, phạm vi, nguồn và hash trước khi đo.

### Đo OCR sau khi tập đã đóng băng và mẻ huấn luyện đã hoàn tất

```powershell
& 'training/.venv/Scripts/python.exe' training/danh_gia_test.py --trong-so-nen training/du_lieu/trong_so_nen/vgg_transformer.pth --vai-tro-tinh-chinh clean_retraining --trong-so-tinh-chinh training/ket_qua/sach_20260927/vgg_transformer_hanhchinh_sach_final.pth
```

Không chạy như phép đo hoàn chỉnh khi thiếu điều kiện. Công cụ yêu cầu hồ sơ hoàn tất 12.000 bước và hash checkpoint sạch khớp. Nếu JSON đích đã tồn tại, chọn `--ra` khác để giữ kết quả cũ.

### Đo metadata sau khi đủ nhãn và đầu ra OCR thật

```powershell
node scripts/danh_gia_metadata.mjs
```

Hướng dẫn: [README metadata](scripts/README_danh_gia_metadata.md).

### Xuất bảng LaTeX sau khi có cả hai JSON thực nghiệm thật

```powershell
& 'training/.venv/Scripts/python.exe' scripts/xuat_bang_latex.py
```

Đích dự kiến: `output/manuscript/independent_benchmark_tables.tex`. Hướng dẫn: [README xuất bảng](scripts/README_xuat_bang_latex.md). Không có bảng kết quả mới tại thời điểm báo cáo.

### Cập nhật báo cáo tiến độ

```powershell
& 'training/.venv/Scripts/python.exe' scripts/bao_cao_tien_do_danh_gia.py
```

Lệnh này cập nhật báo cáo tổng hợp riêng, không tự cập nhật bản chụp hoặc README này. Muốn chạy lại kiểm thử có chủ đích, thêm `--chay-kiem-thu`; kiểm thử ứng dụng riêng dùng `npm run test:unit`.

## 7. Việc còn cần hoàn tất

1. Rà soát chồng lấp của 11 ứng viên; ghi rõ nhóm thể thức/viện dẫn và mọi chồng lấp nội dung còn lại. Không tự coi cảnh báo vô hại.
2. Chốt phạm vi chữ được tính, nhãn từng trang và mọi ảnh dòng; lưu tập chính thức và `dong_bang.json` với hash thật. Chỉ xác nhận các cờ sau khi công việc tương ứng đã hoàn tất.
3. Hoàn tất mẻ huấn luyện mới, giữ checkpoint bước cuối và hồ sơ cấu hình/hash. Không dùng tập test để chọn checkpoint, chỉnh tham số hoặc chỉnh luật.
4. Chuẩn bị ít nhất 50 văn bản metadata có nhãn chính thức, phân nhóm và OCR thật; nếu có hai người gán nhãn, giữ bản độc lập để tính đồng thuận.
5. Chạy hai phép đo, lưu JSON và predictions, rồi cập nhật đúng các mục bài báo và biên dịch kiểm tra lại.

**Kết quả bàn giao hiện tại là hạ tầng, dữ liệu ứng viên đã soát, dữ liệu train mới và hồ sơ kiểm thử. Hai kết quả thực nghiệm chính chưa hoàn tất.** Chỉ số chưa đo phải giữ `\chk{--}`; không thay bằng 0, ước lượng hoặc kết quả unit test.

## 8. Công việc thực hiện tiếp sau yêu cầu hoàn thiện

### 8.1. Đã bổ sung dữ liệu thực

Lần thu thập đầu tải 60 PDF ứng viên. Sau đó, trước khi chạy bất kỳ phép đo nào,
đã giới hạn tối đa 15 văn bản/cổng để giảm việc lấy gần hết mẫu từ một cơ quan.
Danh sách đang dùng có **41 PDF duy nhất theo SHA-256**, từ bốn cổng:

| Cổng chính thức | Số PDF trong danh sách hiện tại |
|---|---:|
| [Sơn Hạ](https://sha.quangngai.gov.vn/van-ban) | 9 |
| [Ba Tô](https://bto.quangngai.gov.vn/van-ban) | 15 |
| [Kon Plông](https://konplong.quangngai.gov.vn/van-ban) | 15 |
| [Trà Bồng](https://trabong.quangngai.gov.vn/tra-cuu-van-ban) | 2 |

Hai cổng khác không có mục PDF phù hợp với bộ đọc bảng hiện tại; các lỗi tải và
tệp ngoài phạm vi đã ghi trong [nguon.json](data/metadata_ung_vien_cong_khai/nguon.json).
Hồ sơ lần đầu vẫn lưu riêng, không tự xóa những tệp đã tải. Con số 41 là danh sách
hiện được chọn, không phải toàn bộ PDF còn trên máy và không phải 41 nhãn gold.

Đã lưu PDF thật, URL, hash, snapshot portal, metadata portal và ảnh trang đầu/cuối.
Không dùng lớp chữ PDF làm đầu ra OCR. Tệp có lớp chữ không tự được gọi là scan
thật; cần phân biệt PDF số trong ghi chú và mô tả phạm vi bộ dữ liệu khi viết bài.
Số mẫu tập trung vào một tỉnh và các cơ quan cấp xã vẫn là giới hạn đại diện.

### 8.2. Trang soát metadata có thể sử dụng

Mở [soat_metadata.html](data/metadata_nhan/soat_metadata.html): **52 ứng viên = 11 cũ + 41 mới**.
Trang cho sửa từng trường cạnh ảnh, mở toàn bộ PDF, chọn mức suy giảm/nhóm,
đánh dấu đã soát và tải `nhan_metadata_soat.json`. Không hiển thị dự đoán extractor
để tránh ảnh hưởng việc gán nhãn. Sửa một trường hủy dấu xác nhận cũ.

Nhập kết quả bằng [soat_metadata.py](training/soat_metadata.py) vào một thư mục
phiên bản mới. Công cụ kiểm hash nguồn, ngày hợp lệ và mã trùng/lạ; không ghi đè
CSV chính thức và không tự nhận 52 bản nháp là 52 bản đã được xác nhận.
Hướng dẫn: [README soát metadata](training/README_soat_metadata.md).

### 8.3. Nhãn dòng chạy bằng OCR thật

[chuan_bi_nhan_dong_ung_vien.py](training/chuan_bi_nhan_dong_ung_vien.py) đang chạy
PaddleOCR + VietOCR nền thật, CPU, beam search, detector 960 và margin 0,12.
Đọc bản chuẩn từng trang đã được người dùng soát; cache kiểm hash. Tại snapshot
mới có **5 trang / 218 crop dòng**, tất cả nhãn crop vẫn cần đối chiếu.

Đã sửa lỗi `tao_hang` chưa chuyển ảnh nguồn sang hướng ảnh mà service dùng khi
trả quad cho trang xoay 90/270 độ. Test kiểm bằng vùng màu cố định xác nhận crop
đúng tọa độ; góc chưa hỗ trợ gây dừng, không âm thầm cắt sai.

- Tiến độ: [tien_do.json](data/test_ung_vien/nhan_dong_ung_vien/tien_do.json).
- Trang soát dòng: [soat_dong.html](data/test_ung_vien/nhan_dong_ung_vien/soat_dong.html).
- Hiện trang này còn là **snapshot một trang, 41 dòng** từ lần thử đầu, chưa phải
  218 dòng hoặc cả 40 trang. Bước giám sát sẽ tạo lại trang đầy đủ sau khi mẻ xong.
- Hồ sơ tự tạo trang đầy đủ: [tu_dong_trang_soat_dong.json](output/bao_cao_hoan_thien_danh_gia/tu_dong_trang_soat_dong.json).

Không bỏ dòng khó, không dùng căn mốc tự động làm đáp án đã xác nhận. Import
giữ mọi dòng, giữ cờ cho dòng chưa soát và kiểm hash; không tự đóng băng test.
Hướng dẫn: [README nhãn ứng viên](training/README_chuan_bi_nhan_dong_ung_vien.md),
[README soát dòng](training/README_soat_nhan_dong.md).

### 8.4. Các tiến trình đã thiết lập

| Công việc | Trạng thái tại 22:27:49 | Bước tiếp theo tự động |
|---|---|---|
| Chuẩn bị ảnh train từ 25 văn bản cũ | 210 trang, 3.448 dòng giữ; mẻ chưa xong | Pipeline hiện có chuyển sang train 12.000 bước khi đủ dữ liệu/hash |
| Chuẩn bị nhãn dòng từ 40 trang đã soát | 5 trang, 218 crop; đang chạy | Khi đủ 40 trang, tạo trang soát dòng đầy đủ |
| OCR 52 PDF metadata bằng mô hình sạch mới | Chờ checkpoint hoàn tất | Chạy OCR thật mọi trang, lưu predictions và TXT từng văn bản |

OCR metadata chỉ chạy khi checkpoint sạch có hồ sơ đủ 12.000 bước, đúng vai trò
và hash. Theo dõi [ocr_huan_luyen_sach/tien_do.json](data/metadata_nhan/ocr_huan_luyen_sach/tien_do.json).
Các tiến trình cần máy hoạt động; không hứa tiếp tục sau khi tắt máy. Mẻ này tạo
dự đoán thật nhưng không tự tính F1 trước khi có đủ nhãn.

### 8.5. Kiểm tra mới và file thay đổi

- **38 Python research tests PASS**, gồm chặn nguồn thay đổi, bỏ/trùng dòng,
  xác nhận nhãn rỗng, ngày không tồn tại, checkpoint chưa hoàn tất và crop trang xoay.
  Log: [python_research_tests_tiep_tuc.log](output/bao_cao_hoan_thien_danh_gia/evidence/python_research_tests_tiep_tuc.log).
- Kiểm thử thao tác HTML bằng Node PASS: chọn nhóm, sửa nhãn hủy xác nhận,
  chặn nhãn rỗng và xuất JSON có binding. Kiểm tra JavaScript syntax và Python
  compile PASS. Đây là kiểm thử logic tương tác, không phải kiểm tra trực quan
  trên trình duyệt hoặc số liệu nghiên cứu.
  Log: [annotation_review_pages.log](output/bao_cao_hoan_thien_danh_gia/evidence/annotation_review_pages.log).
- Đã chạy lại `npm run test:unit`: **PASS**. Windows cần thêm
  `C:\Program Files\Git\usr\bin` vào PATH của lệnh chạy để các test ký số tìm
  được OpenSSL; lần chạy không có đường dẫn này dừng vì `ENOENT`, không phải
  lỗi assertion. Không đổi PATH hệ thống hoặc code ứng dụng/extractor.
  Log: [npm_unit_tiep_tuc.log](output/bao_cao_hoan_thien_danh_gia/evidence/npm_unit_tiep_tuc.log).
  Test HTML mới chạy riêng, không thêm dữ liệu ngoài Git vào yêu cầu của bộ
  test ứng dụng.
- JSON accuracy cũ và số liệu LaTeX giữ nguyên. Hai JSON benchmark độc lập/metadata
  vẫn chưa có ở snapshot mới.

Các file mới: `training/chuan_bi_nhan_dong_ung_vien.py`, `thu_thap_metadata_cong_khai.py`,
`soat_metadata.py`, `soat_nhan_dong.py`, `chuan_bi_ocr_metadata.py`,
`scripts/hoan_tat_trang_soat_dong.py` và README tương ứng; hai file kiểm thử Python,
một file kiểm thử thao tác HTML. File sửa: `training/tao_nhan_test.py` (tọa độ khi xoay),
`training/tests/test_test_doc_lap.py` và README kết quả này.

**Phần còn cần xác nhận là nhãn/phạm vi thực tế, không phải thiếu PDF ứng viên.**
Tối thiểu 50 trong 52 bản metadata phải được soát theo quy ước; nhãn crop và phạm
vi trang cần chốt trước phép đo OCR độc lập. Không tự đánh dấu công việc này đã
hoàn tất thay người gán nhãn. Sau khi có hai JSON thật mới cập nhật các bảng và
kết luận của bài báo.

## 9. Hạng mục OCSP responder validation bổ sung ngày 28/09/2026

Đã bổ sung xác thực chữ ký OCSP, quyền của CA/responder, ResponderID, CertID,
thời hạn phản hồi và cache vào `services/api/src/ocsp.js`. Luồng PDF trả thêm
thông tin xác thực/mốc thời gian, giữ cảnh báo khi chưa kiểm được thu hồi.

Bộ OCSP mới đã đạt **51/51 ca**, dùng chữ ký mật mã thật và giả lập truyền HTTP;
có đối chứng OpenSSL. Phép tái hiện trên parser cũ nhận sai phản hồi có chữ ký
sai và phản hồi cho chứng thư khác; bản sửa từ chối cả hai, vẫn nhận đối chứng
hợp lệ. Không diễn giải kết quả này là thành công với CA sản xuất hoặc kiểm
định toàn bộ RFC 6960/PAdES.

Hướng dẫn và giới hạn chính sách:
[README_OCSP_VALIDATION.md](services/api/README_OCSP_VALIDATION.md).
Lệnh kiểm tra từ thư mục gốc: `npm run test:ocsp`; đã đưa vào `npm run test:unit`.
Windows cần OpenSSL trong PATH như hướng dẫn ở README.

Đã cập nhật trực tiếp các đoạn OCSP và kết luận liên quan trong
`C:\Users\nguoi-dung\Downloads\Article_Title_hoan_thien.tex`, giữ template Springer.
Các số OCR cũ và hai thực nghiệm đang chờ không được thay bằng kết quả OCSP.
**Hoàn tất hạng mục OCSP không có nghĩa hai đánh giá OCR/metadata đã hoàn tất.**

`npm run test:unit` và `npm run typecheck` đã chạy lại đạt. PDF sau chỉnh sửa
OCSP đã biên dịch thành công, không có trích dẫn `[?]`, đã kiểm tra các trang
có nội dung mới. Hồ sơ JSON:
`ocsp_tests.json` (lưu cục bộ, không kèm trong kho).
