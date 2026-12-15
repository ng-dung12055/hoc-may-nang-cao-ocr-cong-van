# Báo cáo kỹ thuật thực nghiệm OCR và trích xuất metadata công văn tiếng Việt

**Đề tài:** Ứng dụng OCR trong số hóa và quản lý công văn điện tử tiếng Việt
**Bản dữ liệu chuẩn:** `jobs/695292828457`
**File đầu vào:** `upload\230927_Thongtu_07_Baibo_QCVN_TY_level5.pdf`
**Số trang:** 2
**Thời điểm hoàn tất job:** 2026-07-14 16:08:46
**Thời điểm lập lại báo cáo:** 2026-07-18 15:37:12

> Phạm vi thực nghiệm là bản chạy local trên Windows, không dùng Docker. Demo chưa triển khai xác minh chữ ký số/PAdES; phần chữ ký số chỉ được nêu như hướng tích hợp, không được tính là tính năng đã chạy.

## 1. Tóm tắt điều hành

Job `695292828457` là lần chạy đầy đủ gần nhất có ground truth và đủ bốn engine đang hoạt động. Mỗi engine được chạy trên ảnh `raw` và `opencv_preprocessed`, tạo thành 8 cấu hình; cả 8/8 cấu hình đều hoàn tất, không có lỗi hoặc lượt bị bỏ qua.

Các kết luận chính:

- **PaddleOCR + VietOCR hybrid / raw** tốt nhất trên tài liệu này: CER 6.68%, WER 16.43%, quality score 89.91/100.
- **Tesseract / OpenCV** nhanh nhất với 2.472 giây, nhưng CER/WER vẫn cao hơn Paddle+VietOCR raw.
- OpenCV cải thiện Tesseract và EasyOCR trên mẫu này, nhưng làm Paddle+VietOCR và PaddleOCR-VL kém hơn. Vì vậy không có một biến thể ảnh tối ưu cho mọi engine.
- GLM không còn là engine của dashboard hiện tại. `2` dòng GLM cũ còn trong `report.json` chỉ để bảo toàn lịch sử; `comparison_summary.json`, lựa chọn best engine và báo cáo này đều loại chúng.
- LayoutLMv3 local đã chạy thật bằng `transformers`, bao phủ đủ 473/473 từ qua 5 cửa sổ và không yêu cầu người dùng duyệt lại kết quả cuối.

## 2. Nguồn dữ liệu và khả năng kiểm chứng

| Thành phần | Nguồn trong project |
|---|---|
| Report đầy đủ | `jobs/695292828457/report.json` |
| Summary dùng cho dashboard | `jobs/695292828457/comparison_summary.json` |
| Bảng CSV | `jobs/695292828457/benchmark_results.csv` |
| File ground truth | `Thongtu_Baibo_QCVN_TY.txt`; path `ground_truth\Thongtu_Baibo_QCVN_TY.txt`; size 4358 bytes; reader `text` |
| Độ dài ground truth | 3372 ký tự |
| Ảnh gốc và OpenCV | `jobs/695292828457/images/` |
| Kết quả LayoutLMv3 | `report.layoutlmv3_postprocess` |
| Lịch sử LayoutLMv3 | 3 phiên bản trước |

Mọi số liệu trong các bảng dưới đây được đọc trực tiếp từ JSON của job. Báo cáo không tự chèn benchmark bên ngoài và không dùng confidence thay thế cho CER/WER.

## 3. Thiết kế pipeline đang chạy

```mermaid
graph TD
    U[Upload PDF/ảnh + ground truth] --> P[Tách trang]
    P --> R[Ảnh raw]
    P --> C[OpenCV adaptive-safe]
    R --> O[4 OCR engine]
    C --> O
    O --> M[CER, WER, runtime, confidence, quality]
    M --> S[Chọn OCR phù hợp]
    S --> L[LayoutLMv3 + field guard + rule consensus]
    L --> A[Lưu report, CSV, DOCX và lịch sử]
```

### 3.1. Engine hoạt động

| Engine | Vai trò | Cơ chế bảo vệ chính |
|---|---|---|
| Tesseract | Baseline local nhanh | Tự dò binary/tessdata, hỗ trợ `vie+eng` |
| EasyOCR | Kênh deep-learning đối chiếu | Chạy worker riêng, trả box và confidence |
| PaddleOCR + VietOCR | Detector/geometry của Paddle, recognizer tiếng Việt | Tách crop dài tại khoảng trắng; kiểm định từng crop; fallback về Paddle khi VietOCR bất thường |
| PaddleOCR-VL | OCR/document parsing có layout | Chuẩn hóa output; loại chuỗi đánh số lặp/hallucination |

LayoutLMv3 là tầng hậu OCR để gán trường nghiệp vụ; nó không phải engine thứ năm và không thay thế bước nhận dạng chữ.

### 3.2. Hai nhánh ảnh

- `raw`: giữ dữ liệu ảnh gốc sau render.
- `opencv_preprocessed`: chuỗi `adaptive_safe_preprocess, grayscale, denoise_fastNlMeans, deskew_minAreaRect, CLAHE_contrast, adaptive_threshold_safe, morph_close`.

OpenCV dùng quality gate theo trang. Báo cáo luôn giữ cả hai nhánh vì threshold, morphology hoặc tăng tương phản có thể giúp ảnh nhiễu nhưng cũng có thể làm dày nét hoặc mất dấu tiếng Việt trên ảnh vốn đã sạch.

## 4. Thiết lập thực nghiệm

| Thuộc tính | Giá trị |
|---|---|
| Job | `695292828457` |
| Tài liệu | `upload\230927_Thongtu_07_Baibo_QCVN_TY_level5.pdf` |
| Số trang | 2 |
| Ground truth hợp lệ | `True` |
| Tổng lượt / thành công | 8 / 8 |
| OpenCV workers | 4 |
| Tesseract workers | 4 |
| GPU workers | 1 |
| Engine được pipeline chọn | `paddle_vietocr / raw` |

CER và WER được tính sau khi chuẩn hóa text bằng khoảng cách chỉnh sửa. Hai chỉ số càng thấp càng tốt. Quality score là điểm tổng hợp dùng cho dashboard; khi có ground truth, CER/WER là bằng chứng chính. Confidence chỉ phản ánh độ tự tin nội bộ của từng engine và không thể so sánh tuyệt đối giữa các kiến trúc khác nhau.

## 5. Kết quả benchmark đầy đủ

| Engine | Biến thể | Trạng thái | Runtime (s) | Text length | Confidence TB | Quality score | CER | WER |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| tesseract | raw | ok | 3.864 | 3311 | 77.24 | 69.78 | 20.18% | 48.88% |
| tesseract | opencv_preprocessed | ok | 2.472 | 3317 | 82.35 | 77.56 | 14.41% | 37.36% |
| easyocr | raw | ok | 67.907 | 3318 | 10.14 | 34.90 | 50.17% | 92.84% |
| easyocr | opencv_preprocessed | ok | 58.959 | 3242 | 12.15 | 40.09 | 45.35% | 86.94% |
| paddle_vietocr | raw | ok | 159.618 | 3357 | 86.92 | 89.91 | 6.68% | 16.43% |
| paddle_vietocr | opencv_preprocessed | ok | 165.510 | 3256 | 86.83 | 85.86 | 8.21% | 25.14% |
| paddleocr_vl | raw | ok | 260.392 | 3484 | N/A | 85.04 | 14.02% | 16.71% |
| paddleocr_vl | opencv_preprocessed | ok | 676.431 | 3444 | N/A | 80.23 | 17.71% | 23.60% |

### 5.1. Kết quả nổi bật

| Hạng mục | Cấu hình | Giá trị |
|---|---|---:|
| CER thấp nhất | `paddle+vietocr hybrid / raw` | 6.68% |
| WER thấp nhất | `paddle+vietocr hybrid / raw` | 16.43% |
| Quality score cao nhất | `paddle+vietocr hybrid / raw` | 89.91/100 |
| Nhanh nhất | `tesseract / opencv_preprocessed` | 2.472 giây |
| Confidence cao nhất | `paddle+vietocr hybrid / raw` | 86.92% |

![Dashboard benchmark](assets/dashboard_benchmark.png)

### 5.2. Nhận xét theo engine

**Tesseract.** OpenCV giảm CER từ 20.18% xuống 14.41% và WER từ 48.88% xuống 37.36%. Đây là engine nhanh nhất, phù hợp preview hoặc fallback, nhưng độ chính xác trên mẫu này chưa bằng Paddle+VietOCR.

**EasyOCR.** OpenCV cũng cải thiện CER/WER, nhưng mức lỗi còn cao: CER 45.35% và WER 86.94% ở biến thể tốt hơn. Vì vậy EasyOCR nên giữ vai trò đối chiếu, không nên là nguồn production mặc định cho kiểu công văn này.

**PaddleOCR + VietOCR hybrid.** Nhánh raw thắng toàn bộ benchmark về CER, WER và quality. Hybrid nhận 73 crop, chấp nhận 71 kết quả VietOCR và fallback về text Paddle cho 2 crop có tăng độ dài bất thường; geometry Paddle được giữ nguyên. OpenCV làm CER tăng từ 6.68% lên 8.21% và WER tăng từ 16.43% lên 25.14%.

**PaddleOCR-VL.** Nhánh raw đạt WER 16.71%, gần Paddle+VietOCR raw, nhưng CER 14.02% và runtime 260.392 giây cao hơn. Ở nhánh OpenCV, hallucination guard đã loại 1 box bất thường, tương đương 5303 ký tự lặp; điều này ngăn chuỗi đánh số giả làm phình text và làm sai metric.

## 6. Tác động của OpenCV

| Engine | Raw status | OpenCV status | Delta time OpenCV - raw (s) | Delta text length | Delta CER | Delta WER | Khuyến nghị | Nhận xét |
|---|---:|---:|---:|---:|---:|---:|---|---|
| tesseract | ok | ok | -1.392 | 6 | -5.77 | -11.52 | OpenCV | OpenCV cải thiện ít nhất một metric lỗi. |
| easyocr | ok | ok | -8.948 | -76 | -4.82 | -5.9 | OpenCV | OpenCV cải thiện ít nhất một metric lỗi. |
| paddle_vietocr | ok | ok | 5.892 | -101 | 1.53 | 8.71 | raw | OpenCV làm metric lỗi xấu hơn. |
| paddleocr_vl | ok | ok | 416.039 | -40 | 3.69 | 6.89 | raw | OpenCV làm metric lỗi xấu hơn. |

Kết quả cho thấy routing phải theo engine:

- Ưu tiên `opencv_preprocessed` cho Tesseract và EasyOCR trên tài liệu này.
- Trên đúng job này, ground truth chọn `raw` cho Paddle+VietOCR và PaddleOCR-VL. Trong chế độ Auto, trang bị OpenCV thay đổi vẫn được OCR ở cả hai nhánh; hệ thống không bỏ OpenCV chỉ vì xu hướng của một mẫu cũ.
- Không suy rộng kết luận này cho mọi tài liệu. Cần lưu cả hai nhánh và chọn bằng metric theo từng job.

### 6.1. Ảnh trang 1

![Ảnh gốc công văn trang 1](assets/input_raw_page1.png)

![Ảnh OpenCV trang 1](assets/input_opencv_page1.png)

## 7. Biểu đồ định lượng

### 7.1. CER và WER

![CER theo OCR engine](assets/cer_bar.png)

![WER theo OCR engine](assets/wer_bar.png)

### 7.2. Quality score và runtime

![Quality score OCR](assets/quality_score_bar.png)

![Runtime OCR](assets/runtime_bar.png)

### 7.3. Confidence, độ dài text và radar

![Confidence OCR](assets/confidence_bar.png)

![Text length OCR](assets/text_length_bar.png)

![Radar tổng hợp OCR](assets/radar_summary.png)

## 8. LayoutLMv3 robust-v4

![LayoutLMv3 extracted fields](assets/layoutlmv3_extracted_fields.png)

### 8.1. Trạng thái chạy model

| Thuộc tính | Giá trị |
|---|---|
| Postprocess version | `2026-07-14-robust-v4` |
| Mode / extractor | `layoutlmv3_model / layoutlmv3` |
| Runtime / thiết bị | `transformers / cuda` |
| Model local | `D:\ocr_full_demo_v2_latest\ocr_full_demo_v2_latest\models\layoutlmv3-congvan-token-classification` |
| Model ran | `True` |
| Schema field tương thích | `True` |
| OCR nguồn | `paddle_vietocr / raw` |
| Box nguồn / từ được chấp nhận | 41 / 473 |
| Cửa sổ inference | 5 (overflow: 4) |
| Bao phủ từ | 473/473 |
| Từ bị tokenizer cắt | 0 |
| Số engine độc lập dùng ổn định field | 4 |
| Chính sách merge | `validated_field+dynamic_ocr_quality+independent_engine_consensus` |
| Cần duyệt thủ công | `False` |

Model xử lý trang đầu qua nhiều cửa sổ chồng lấn thay vì cắt cứng ở 512 token. Dự đoán trùng lặp được hợp nhất theo confidence, vì vậy toàn bộ 473 từ đã chọn đều có dự đoán.

### 8.2. Kiểm định field do model dự đoán

| Trường | Dự đoán của model | Confidence model | Quyết định guard |
|---|---|---:|---|
| Số ký hiệu | 07/2023/TT-BNNPTNT | 98.19% | Chấp nhận |
| Ngày ban hành | 27/09/2023 | 98.55% | Chấp nhận |
| Cơ quan ban hành | BỘ NÔNG NGHIỆP VÀ PHÁT TRIỂN NÔNG THÔNG | 98.73% | Từ chối |
| Loại văn bản | THÔNG TƯ | 98.92% | Chấp nhận |
| Trích yếu | Chính phủ quy định chỉ tiển thi trị hành một số điều của Luật Tiêu chuẩn và Quy chuẩn kỹ | 96.06% | Từ chối |

Ba field `số ký hiệu`, `ngày ban hành` và `loại văn bản` vượt guard. Dự đoán cơ quan ban hành có lỗi “NÔNG THÔNG”, còn trích yếu model bị ngắn và nhiễu nên bị loại dù confidence token cao. Điều này cho thấy confidence của model không đủ để quyết định nghiệp vụ; field phải qua kiểm tra định dạng và đối chiếu OCR độc lập.

### 8.3. Metadata cuối và nguồn gốc

| Trường | Giá trị cuối | Nguồn cuối | Trạng thái |
|---|---|---|---|
| Số ký hiệu | 07/2023/TT-BNNPTNT | paddle_vietocr / raw | valid |
| Ngày ban hành | 27/09/2023 | paddle_vietocr / raw | valid |
| Cơ quan ban hành | BỘ NÔNG NGHIỆP VÀ PHÁT TRIỂN NÔNG THÔN | paddle_vietocr / raw | valid |
| Loại văn bản | THÔNG TƯ | paddle_vietocr / raw | valid |
| Nơi gửi | N/A | missing | missing |
| Nơi nhận | Thủ tướng Chính phủ | paddle_vietocr / raw | valid |
| Trích yếu | Bãi bỏ một phần Thông tư số 71/2011/TT-BNNPTNT ngày 25/10/2011 của Bộ trưởng Bộ Nông nghiệp và Phát triển nông thôn ban hành quy chuẩn kỹ thuật quốc gia lĩnh vực thú y | paddleocr_vl / opencv_preprocessed | valid |

Kết quả cuối dùng `layoutlmv3+best_ocr_rule`: field hợp lệ từ model được giữ, field không đạt guard được thay bằng ứng viên OCR/rule có đồng thuận. `noi_gui` để trống với trạng thái `missing`, thay vì tự suy đoán một giá trị không có bằng chứng.

## 9. Output, lưu trữ và khả năng kiểm toán

Mỗi job lưu `report.json`, `comparison_summary.json`, `benchmark_results.csv`, ảnh raw/OpenCV, text OCR và metadata. Khi một output được refresh, bản cũ được đưa vào history trước khi thay; archive đồng bộ cả TXT, JSON và DOCX. Cơ chế này giúp truy vết vì sao kết quả thay đổi mà không làm mất dữ liệu đã chạy.

![OCR output preview](assets/ocr_output_preview.png)

## 10. Độ ổn định kỹ thuật

| Engine | OK | Skipped | Error | Tổng lượt | Tỷ lệ OK |
|---|---:|---:|---:|---:|---:|
| tesseract | 2 | 0 | 0 | 2 | 100% |
| easyocr | 2 | 0 | 0 | 2 | 100% |
| paddle_vietocr | 2 | 0 | 0 | 2 | 100% |
| paddleocr_vl | 2 | 0 | 0 | 2 | 100% |

Bộ regression test hiện bao phủ lọc GLM khỏi kết quả active, đủ 8 cấu hình raw/OpenCV, Auto routing theo trang, pixel/output equivalence, quyết định biến thể theo ground truth, guard của Paddle+VietOCR, hallucination guard của PaddleOCR-VL, reading order, lịch sử archive và các trường hợp lỗi/overflow của LayoutLMv3. Lệnh kiểm tra chuẩn:

```powershell
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Tại lần kiểm tra gần nhất, 91/91 test đạt.

## 11. Giới hạn của thực nghiệm

1. Kết luận định lượng chính dựa trên một job chuẩn gồm 2 trang; chưa đại diện cho toàn bộ loại công văn, chất lượng scan và bố cục.
2. Runtime phụ thuộc GPU/CPU, phiên bản package, cache model và số trang; không nên so trực tiếp với máy khác.
3. Ground truth đánh giá text toàn văn, chưa tách riêng độ chính xác từng field nghiệp vụ.
4. LayoutLMv3 vẫn cần guard/rule vì model có thể rất tự tin với chuỗi sai.
5. Demo chưa có module xác minh chữ ký số, nên không được tuyên bố đã kiểm tra tính pháp lý của tài liệu.

## 12. Khuyến nghị triển khai

1. Dùng `auto_accuracy` làm mặc định: chạy raw trên toàn bộ trang; chỉ tái sử dụng trang OpenCV khi pixel giống và raw dùng được, còn trang bị thay đổi hoặc raw lỗi vẫn chạy OpenCV mới.
2. Chọn raw/OpenCV theo từng engine và metric của đúng job; khi có ground truth dùng CER/WER cùng phạm vi, khi chỉ có tín hiệu nội tại phải giữ cả hai và đặt `needs_review`.
3. Mở rộng tập test khóa theo cơ quan, năm, loại văn bản, số trang và mức nhiễu; báo cáo trung bình, trung vị và phân vị thay vì chỉ một mẫu.
4. Tiếp tục huấn luyện LayoutLMv3 bằng dữ liệu gán nhãn thật, nhưng giữ field guard, provenance và trạng thái `missing`.
5. Giữ output history và model fingerprint để mọi lần refresh có thể tái lập và kiểm toán.
6. Nếu tích hợp chữ ký số, đặt module xác minh sau bước nhận file và tách biệt kết quả pháp lý khỏi chất lượng OCR/LayoutLMv3.

## 13. Kết luận

Trong job chuẩn `695292828457`, PaddleOCR + VietOCR hybrid trên ảnh raw là lựa chọn chính xác nhất; Tesseract OpenCV là lựa chọn nhanh nhất; PaddleOCR-VL có giá trị cho layout nhưng tốn thời gian và cần hallucination guard; EasyOCR phù hợp làm kênh đối chiếu. OpenCV có tác động khác nhau theo engine nên Auto phải giữ khả năng chạy nhánh OpenCV trên mọi trang thực sự bị preprocessing thay đổi, đồng thời không được mặc định coi OpenCV luôn tốt hơn raw.

LayoutLMv3 robust-v4 đã chạy model thật, xử lý overflow đầy đủ và chỉ nhận field sau kiểm định. Kiến trúc kết hợp OCR đa engine, metric có ground truth, field-level guard, provenance và history tạo ra một demo có thể giải thích và kiểm toán, phù hợp hơn cho công văn tiếng Việt so với việc tin tuyệt đối vào một model duy nhất.
