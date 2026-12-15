# 4.1. Kiểm kê thực nghiệm

Trạng thái: **A** đủ minh chứng · **B** có kết quả, thiếu minh chứng · **C** có công cụ, chưa có kết quả · **D** chưa làm · **E** không đủ điều kiện.

## 1. Tổng quan

| Mã | Thực nghiệm | Lúc bắt đầu | Bây giờ | Đã làm gì trong giai đoạn 4 |
|---|---|---|---|---|
| E01 | VietOCR nền và sau tinh chỉnh | A | **A** | Tính lại, thêm WER, EM, khoảng tin cậy |
| E02 | So các lần tinh chỉnh | B | **B** | Tính lại từ dự đoán cũ. Không chạy lại được vì mất trọng số lần 1 |
| E03 | Tập độc lập | A | **A** | Chạy lại từ PDF gốc trên máy khác, khớp 99,8% dòng |
| E04 | Lề cắt ảnh (crop margin) | B (2 trang) | **A** | Chạy lại 6 mức trên 600 dòng, 12 văn bản |
| E05 | Greedy và beam search | B (2 trang) | **A** | Chạy lại trên 600 dòng |
| E06 | Theo mức độ nhiễu | B (mỗi mức 1 văn bản) | **A** cho nhiễu nhân tạo, **B** cho nhiễu thật | Thêm thử mờ, nhiễu hạt, JPEG, hạ phân giải |
| E07 | Unigram và bigram | A | **A** | Không chạy lại |
| E08 | Ablation mô hình chính tả | A | **A** | Không chạy lại |
| E09 | Lưới siêu tham số | A | **A** | Không chạy lại |
| E10 | Bộ soát trên lỗi OCR thật | A | **A** | Thêm phân tích theo kiểu lỗi |
| E11 | Rò rỉ và trùng lặp | A | **A** | Tính lại, khớp; thêm CER theo nhóm |
| E12 | CER/WER trước và sau hiệu chỉnh | C | **A** | Mới làm: P0–P3 |
| E13 | Tỉ lệ sửa nhầm từ đúng | C | **A** | Mới làm |
| E14 | Tesseract và VietOCR | B (2 trang) | **A** ở mức dòng | Mới làm trên 1.814 dòng, thêm EasyOCR |
| E15 | Huấn luyện lại sạch, đánh giá trên tập đóng băng | D | **D** | Chờ kết quả bỏ 562 ảnh hỏng; tập A giữ làm tập đóng băng |

Ba thực nghiệm bổ sung ngoài danh sách: **cắt đoạn dòng dài** (cấu hình của dịch vụ khác cấu hình khi đo), **tự sửa theo mức nhiễu**, **soi tay 54 dòng còn sai**.

## 2. Chi tiết

Dữ liệu viết tắt: **A** = 12 văn bản độc lập, 1.816 dòng (1.814 dòng khi chạy lại); **PT** = 5 văn bản phát triển, 2.316 dòng; **A-600** = 50 dòng mỗi văn bản của A, hạt giống 2026. Chi phí là thời gian đo được trên GTX 1650, trừ khi ghi khác.

| Mã | Mục tiêu | Phương pháp, cấu hình | Dữ liệu | Mô hình | Kết quả chính | Minh chứng | Còn thiếu | Chạy lại? | Chi phí | Giá trị với báo cáo |
|---|---|---|---|---|---|---|---|---|---|---|
| E01 | Tinh chỉnh có ích không | Giải mã tham lam, lề 0,12, không cắt đoạn | A, PT | Nền, lần 2 | CER A 0,481 → 0,074% | `03_VietOCR/so_sanh_mo_hinh` | Nhiều hạt giống | Không | 5 phút mỗi mô hình | **Rất cao** |
| E02 | Lần 2 có hơn lần 1 | Như E01 | A, PT | Lần 1, lần 2 | A: hơn; PT: không hơn | Dự đoán từng dòng | Trọng số, cấu hình, log lần 1 | Không được | – | Trung bình |
| E03 | Đo trên văn bản mới | Danh mục khoá trước khi chạy | A | Nền, lần 2 | ΔCER −0,41 [−0,53; −0,28] | `kiem_tai_lap_tap_A`, `danh_muc.json` | Nhãn phần "Nơi nhận" | Không | 60 phút quét + 10 phút đọc | **Rất cao** |
| E04 | Lề ảnh hưởng ra sao | 0; 0,04; 0,08; 0,12; 0,2; 0,3 | A-600 | Nền, lần 2 | Xem [04](04_Thuc_nghiem_VietOCR.md) | `03_VietOCR/le_cat_dong` | – | Không | 12 phút | Cao |
| E05 | Beam có đáng thêm thời gian | Beam 4, từng dòng một | A-600 | Nền, lần 2 | Xem [04](04_Thuc_nghiem_VietOCR.md) | `03_VietOCR/giai_ma` | – | Không | 10 phút | Trung bình |
| E06 | Chịu nhiễu tới đâu | Bốn kiểu làm xấu ảnh; mức nhiễu thật của PT | A-600, PT | Nền, lần 2 | Xem [04](04_Thuc_nghiem_VietOCR.md) | `03_VietOCR/nhieu_nhan_tao`, `theo_dac_diem` | Bản quét xấu thật có nhãn | Không | 18 phút | Cao |
| E07 | Ngữ cảnh có ích không | λ = 0 so với 0,95 | Kho chữ | Chính tả | Độ hỗn loạn 482,9 → 43,9 | `luoi_sieu_tham_so.json` | – | Không | Có sẵn | Cao |
| E08 | Thành phần nào có ích | A, B₁, B, B₂ | Mô phỏng, A, PT | Chính tả sạch | A nền: F1 0,293 → 0,732 | `ablation_chinh_ta.json` | – | Không | Có sẵn | **Rất cao** |
| E09 | Chọn γ, θ | Lưới trên tập kiểm định | 1.500 câu, 419 lỗi mô phỏng | Chính tả | γ = 4, θ = 3 | `luoi_sieu_tham_so.json` | – | Không | Có sẵn | Trung bình |
| E10 | Trên lỗi thật ra sao | Precision, recall theo từ | A, PT | Chính tả sạch | F1 0,732 (nền), 0,415 (lần 2) | `04_Spelling_Correction/` | Nhiều lỗi hơn ở A lần 2 | Không | Có sẵn | **Rất cao** |
| E11 | Số đẹp có do lộ dữ liệu | N-gram 20 ký tự, CER theo nhóm | A, PT, 23.214 nhãn | Ba mô hình | Nhóm không trùng vẫn giảm 72% | `02_Data_Leakage/` | So ảnh bằng hàm băm | Không | 2 phút | **Rất cao** |
| E12 | Cả chuỗi có tốt hơn | P0–P3, hai chính sách sửa | A, PT | Nền, lần 2 × chính tả | Xem [06](06_Thuc_nghiem_End_to_End.md) | `05_End_to_End/P0_P3` | – | Không | 1 phút | **Rất cao** |
| E13 | Sửa nhầm bao nhiêu | Căn từ trước và sau | A, PT | như E12 | 6 đến 151 từ tuỳ cấu hình | `05_End_to_End/P0_P3` | – | Không | 1 phút | Cao |
| E14 | So công cụ khác | Tesseract 5 một dòng, EasyOCR | A (1.814) | – | Tesseract CER 0,838% | `03_VietOCR/so_sanh_engine` | Nhãn không lọc bằng VietOCR | Không | 5 phút | Cao |
| E15 | Ảnh hỏng hại tới đâu | Bỏ 562 ảnh, giữ nguyên phần khác | Như lần 2 | Lần 2 sạch | Chưa có | – | Trọng số mới | Đang chờ | ~30 phút trên RTX 4070 SUPER | Cao |

## 3. Vấn đề bắt buộc phải nêu trong báo cáo

| Ưu tiên | Vấn đề | Xử lý |
|---|---|---|
| 1 | 562 ảnh huấn luyện hỏng do trang đã xoay mà ảnh dòng cắt trên trang chưa xoay | Nêu rõ. Đo ảnh hưởng ở E15 |
| 1 | Bộ soát chính tả đang chạy học từ kho chữ có văn bản đánh giá | Chỉ kết luận bằng mô hình "sạch" |
| 1 | Nhãn dòng được lọc bằng chính VietOCR nền | Luôn ghi kèm khi báo CER |
| 2 | Lần 1 mất trọng số; hạt giống lần 2 không ghi lại | Ghi là hạn chế |
| 2 | Cấu hình dịch vụ có cắt đoạn, cấu hình khi đo thì không | Đã đo, xem [04](04_Thuc_nghiem_VietOCR.md) |
| 3 | Ảnh hưởng riêng của ảnh thật và ảnh tổng hợp chưa biết | Cần huấn luyện, xem [09](09_Han_che_va_Huong_phat_trien.md) |

## 4. Kết luận

13 trong 15 thực nghiệm đã đủ minh chứng (E06 còn phần nhiễu thật ở mức B). Còn E02, không cứu được, và E15, đang chờ huấn luyện.
