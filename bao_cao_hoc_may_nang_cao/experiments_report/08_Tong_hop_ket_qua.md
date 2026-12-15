# 4.8. Tổng hợp kết quả

## 1. Kết quả chính

| Câu hỏi | Trả lời | Bằng chứng | Độ chắc |
|---|---|---|---|
| Tinh chỉnh VietOCR có ích không? | Có. CER 0,481% → 0,074% trên 12 văn bản mới, giảm 85% số lỗi | ΔCER −0,41 [−0,53; −0,28], 12/12 văn bản | **Chắc** |
| Có phải do lộ dữ liệu? | Không. Trên dòng không có cụm chữ nào từng thấy, CER vẫn giảm 72% | KTC [0,18; 0,59] không chứa 0 | **Chắc** |
| Lần 2 tốt hơn lần 1? | Trên tập A có, trên tập phát triển không | −0,03 [−0,06; −0,01] và +0,04 [−0,03; +0,08] | Một phần |
| Tiền xử lý quan trọng không? | Rất. Bỏ lề làm CER tăng 17 lần (nền), 7 lần (lần 2) | 600 dòng, 12 văn bản | **Chắc** |
| Beam search có ích không? | Không đo được lợi ích; có một dòng bị cụt | 599/600 dòng giống hệt | Vừa |
| Cắt đoạn dòng dài có ích không? | Có hại với lần 2: 0,077% → 0,203% | +0,13 [+0,07; +0,18] | **Chắc** |
| Chịu ảnh xấu ra sao? | Lần 2 tốt hơn mô hình nền ở cả 10 điều kiện, mô hình nền sai gấp 4–24 lần | Nhiễu nhân tạo, 600 dòng | Vừa |
| Ngữ cảnh bigram có ích cho soát chính tả không? | Có khi OCR còn nhiều lỗi (F1 0,29 → 0,73). Chưa rõ khi OCR đã tốt | [+0,26; +0,60] và [−0,16; +0,21] | **Chắc** / chưa |
| Tự động sửa chính tả có lợi không? | Không với mô hình đã tinh chỉnh; sửa cả đỏ lẫn cam còn làm CER xấu đi | +0,07 [+0,003; +0,17] | Vừa |
| So với công cụ khác? | CER: Tesseract 0,84%, EasyOCR 1,09%, VietOCR nền 0,45%, lần 2 0,08% | 1.814 dòng; nhãn thiên về VietOCR | Vừa |

## 2. Câu chuyện của báo cáo

1. Mô hình có sẵn đọc văn bản hành chính khá tốt nhưng còn sai nhiều dấu thanh, thừa ký tự.
2. Học chuyển giao trên 23.214 ảnh dòng giảm 85% lỗi. Kiểm tra trùng lặp cho thấy đây là khả năng đọc, không phải thuộc lòng.
3. Bộ soát chính tả tự xây tìm được phần lớn lỗi còn lại, và ngữ cảnh bigram là thành phần quyết định.
4. Nhưng khi OCR đã tốt, số từ bị sửa hỏng vẫn giữ nguyên còn số lỗi để sửa thì ít đi. Vì vậy máy chỉ nên **gợi ý**, con người quyết định.

Ý 4 là phần đáng nói nhất. Nó giải thích được bằng xác suất (tỉ lệ nền) và có số liệu ở nhiều mức chất lượng ảnh để chứng minh.

## 3. Đóng góp của từng thành phần

| Thành phần | Bỏ đi thì sao | Đo ở |
|---|---|---|
| Tinh chỉnh | CER 0,074 → 0,481% | [04](04_Thuc_nghiem_VietOCR.md) |
| Lề cắt ảnh | CER 0,10 → 0,69% (lần 2) | [04](04_Thuc_nghiem_VietOCR.md) |
| Cắt đoạn dòng dài | Bỏ đi thì **tốt hơn**: 0,203 → 0,077% | [04](04_Thuc_nghiem_VietOCR.md) |
| Beam search | Không đổi ở 599/600 dòng | [04](04_Thuc_nghiem_VietOCR.md) |
| Ngữ cảnh bigram | F1 0,73 → 0,29 (OCR nền) | [05](05_Thuc_nghiem_Chinh_ta.md) |
| Chi phí sửa đặt tay | Không đổi đáng kể: 0,732 và 0,725 | [05](05_Thuc_nghiem_Chinh_ta.md) |
| Ảnh tổng hợp | **Chưa đo** | [09](09_Han_che_va_Huong_phat_trien.md) |

## 4. Câu không được viết trong báo cáo

| Không viết | Vì sao | Viết thay |
|---|---|---|
| "Hệ thống đạt độ chính xác 99,93%" | Số đó là mức dòng, trên thân văn bản in rõ, đã lọc, không cắt đoạn | "CER 0,074% ở mức dòng trên 12 văn bản quy phạm mới" |
| "Ảnh tổng hợp giúp giảm lỗi" | Chưa tách riêng | "Huấn luyện trên cả ảnh thật và ảnh tổng hợp" |
| "Lần 2 tốt hơn lần 1" | Chỉ đúng trên tập A | Nêu cả hai tập |
| "Chi phí sửa có trọng số giúp tăng độ chính xác" | Ablation không thấy lợi ích | "Lựa chọn thiết kế, không có lợi ích đo được" |
| "Bộ soát đạt F1 0,94" | Đó là lỗi mô phỏng | F1 0,73 (OCR nền) và 0,42 (OCR lần 2) |
| "Beam search kém hơn tham lam" | Chênh lệch do một dòng | "Không có lợi ích đo được" |
| Số của mô hình chính tả triển khai làm số chính | Có rò rỉ | Dùng mô hình sạch |

## 5. Đối chiếu tiêu chí hoàn thành

| Tiêu chí | Đạt |
|---|---|
| Số liệu được kiểm chứng | Đạt. CER mức trang là số lịch sử, không kiểm lại được |
| Có so sánh với baseline | Đạt |
| Đánh giá đóng góp từng thành phần | Đạt, trừ ảnh thật và ảnh tổng hợp |
| Phân tích rò rỉ | Đạt |
| Khả năng tổng quát hoá | Đạt trong phạm vi văn bản quy phạm |
| Dữ liệu thực tế | Đạt, bản quét thật của 17 văn bản |
| Tác động của hiệu chỉnh | Đạt |
| Lỗi và hạn chế | Đạt; cần người xác nhận 54 dòng |
| Hướng dẫn tái lập | Đạt, đã chạy thử Mức 1 |
| Không còn mâu thuẫn chưa giải thích | Đạt, xem [02](02_Giao_thuc_thuc_nghiem.md) mục 8 |
| Thực nghiệm chưa làm được ghi rõ | Đạt, xem [09](09_Han_che_va_Huong_phat_trien.md) |
