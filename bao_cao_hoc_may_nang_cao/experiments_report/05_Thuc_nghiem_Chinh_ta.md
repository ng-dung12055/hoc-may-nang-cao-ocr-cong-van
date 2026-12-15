# 4.5. Phát hiện và gợi ý sửa lỗi chính tả

## 1. Mục tiêu

Đo xem bộ soát tìm được bao nhiêu lỗi OCR, báo nhầm bao nhiêu, gợi ý đúng bao nhiêu, và phần nào của thuật toán tạo ra kết quả đó. Ba việc **phát hiện**, **gợi ý** và **sửa được** được đếm riêng.

## 2. Thuật toán

Bộ soát chạy theo ba lớp:

| Lớp | Điều kiện báo | Mức |
|---|---|---|
| Ký tự lạ, số lẫn chữ, sai luật ghép âm tiết | Không thể là âm tiết tiếng Việt | Đỏ (riêng từ không dấu viết hoa đầu: cam) |
| Ngoài từ điển | Đúng luật ghép nhưng kho chữ chưa có | Đỏ nếu có từ quen cách một lần sửa, còn lại cam |
| Lỗi từ thật | Từ có trong từ điển nhưng ngữ cảnh hợp với từ khác hơn hẳn | Cam |

Từ gợi ý được xếp hạng theo mô hình kênh nhiễu:

điểm(w) = log P(w | trước) + log P(sau | w) − γ · d(w, từ đang có)

với P(b | a) = λ · đếm(a, b)/đếm(a) + (1 − λ) · P₁(b) và P₁ làm trơn Laplace. *d* là khoảng cách Levenshtein có trọng số: lệch dấu thanh 0,5; lệch dấu mũ/móc 0,5; nhầm hai chữ gần nét 0,7; còn lại 1. Lớp thứ ba chỉ báo khi điểm của từ thay thế hơn từ đang có quá θ.

Siêu tham số: λ = 0,95, γ = 4, θ = 3. Cả ba chọn trên tập kiểm định của kho chữ (19.955 câu), không đụng vào tập A.

**Mô hình "sạch" và "triển khai".** Mô hình đang chạy trong hệ thống học từ kho chữ có chứa một số văn bản đánh giá. Vì vậy mọi kết luận dưới đây dùng mô hình sạch, học lại sau khi bỏ các văn bản đó.

## 3. Mô hình ngôn ngữ

| | Unigram (λ = 0) | Bigram nội suy (λ = 0,95) |
|---|---|---|
| Độ hỗn loạn, tập kiểm định | 482,9 | **43,9** |
| Độ hỗn loạn, tập kiểm tra (26.571 câu) | 545,7 | **58,4** |

Ngữ cảnh một từ phía trước làm mô hình bớt "phân vân" khoảng 10 lần. Tỉ lệ từ ngoài từ điển trên tập kiểm tra là 1,12%.

![Độ hỗn loạn theo λ](08_Figures/H07_perplexity_theo_lambda.png)

![Lưới γ–θ](08_Figures/H08_heatmap_gamma_theta.png)

λ = 0,95 và γ = 4 đều nằm ở **biên lưới** tìm kiếm ban đầu. Đã mở rộng γ tới 8: F1 cao nhất 0,836 ở γ = 5, so với 0,831 ở γ = 4. Chênh 0,005 nên giữ nguyên cấu hình.

## 4. Kết quả trên lỗi OCR thật

Cấu hình đầy đủ, mô hình sạch:

| Tập | Đầu ra OCR | Từ sai | Bắt được | Cảnh báo | Precision | Recall | F1 | Cảnh báo sai / 1.000 từ |
|---|---|---|---|---|---|---|---|---|
| Độc lập A | Nền | 167 | 140 | 223 | 0,650 | 0,838 | **0,732** | 3,2 |
| Độc lập A | Lần 2 | 28 | 27 | 106 | 0,264 | 0,964 | **0,415** | 3,2 |
| Phát triển | Nền | 411 | 290 | 452 | 0,653 | 0,706 | 0,678 | 11,1 |
| Phát triển | Lần 2 | 380 | 290 | 442 | 0,661 | 0,763 | 0,708 | 10,6 |

Trên tập A, số cảnh báo sai gần như không đổi (3,2 trên 1.000 từ) dù OCR tốt hay kém. Khi OCR tốt lên, số lỗi thật giảm từ 167 còn 28, nên precision tụt từ 0,65 xuống 0,26. Đây là **hiệu ứng tỉ lệ nền**: bộ soát không kém đi, chỉ là còn ít lỗi để tìm.

## 5. Phần nào của thuật toán có ích

| Biến thể | F1 mô phỏng | A, nền | A, lần 2 | Phát triển, nền | Phát triển, lần 2 |
|---|---|---|---|---|---|
| A. Chỉ luật âm tiết và từ điển | 0,866 | 0,293 | 0,399 | 0,443 | 0,471 |
| B₁. Thêm ngữ cảnh unigram | 0,904 | 0,432 | 0,270 | 0,476 | 0,498 |
| B. Thêm ngữ cảnh bigram (đang dùng) | **0,942** | **0,732** | 0,415 | **0,678** | 0,708 |
| B₂. Như B nhưng mọi phép sửa giá 1 | 0,943 | 0,725 | **0,463** | 0,672 | **0,712** |

Với mỗi biến thể, γ và θ được chọn lại trên tập kiểm định, để không biến thể nào bị thiệt vì dùng tham số của biến thể khác.

Khoảng tin cậy 95% của mức tăng F1 từ A lên B (ghép cặp theo văn bản):

| | Mức tăng F1 | Kết luận |
|---|---|---|
| Mô phỏng | [+0,05; +0,10] | Có lợi |
| A, nền | [+0,26; +0,60] | Có lợi, lớn |
| Phát triển, nền | [+0,22; +0,56] | Có lợi, lớn |
| A, lần 2 | [−0,16; +0,21] | **Chưa đủ bằng chứng** |
| Phát triển, lần 2 | [−0,13; +0,38] | **Chưa đủ bằng chứng** |

![Ablation](08_Figures/H10_ablation_chinh_ta.png)

Ba điều rút ra:

1. **Ngữ cảnh bigram là phần quan trọng nhất** khi OCR còn nhiều lỗi. Unigram không thay được nó.
2. **Bảng chi phí đặt tay không cho lợi ích đo được.** Đặt mọi phép sửa giá 1 cho kết quả ngang bằng. Nên nói đây là lựa chọn thiết kế, không phải đóng góp.
3. Lỗi mô phỏng làm mọi thứ trông đẹp hơn thực tế (F1 0,94 so với 0,42–0,73). Không dùng số mô phỏng làm số kết luận.

## 6. Theo kiểu lỗi

Số bắt được / số lỗi, mô hình sạch:

| Kiểu lỗi | A, nền | Phát triển, nền | A, lần 2 | Phát triển, lần 2 |
|---|---|---|---|---|
| Dấu thanh | 135/152 | 110/166 | 21/21 | 137/178 |
| Dấu mũ, móc | 1/2 | 51/66 | 5/5 | 37/52 |
| Nhầm chữ cái | 1/5 | 109/146 | 1/2 | 100/122 |
| Dính, tách, thừa từ | **6/36** | **6/42** | 1/6 | 2/25 |
| Hoa/thường | **0/34** | **0/38** | – | – |
| Lỗi từ thật (từ sai vẫn có trong từ điển) | 108/132 | 141/256 | 14/14 | 137/222 |
| Từ sai không có trong từ điển | 32/35 | 149/155 | 13/14 | 153/158 |

Các hàng "lỗi từ thật" và "không có trong từ điển" là cách chia khác của cùng các lỗi, không cộng với các hàng trên.

Gợi ý đầu tiên đúng, tính trên số lỗi thanh đã bắt được: 127/135 (A, nền), 126/137 (phát triển, lần 2).

![Theo kiểu lỗi](08_Figures/H11_phat_hien_theo_kieu_loi.png)

Bộ soát được thiết kế cho từng từ một nên không thấy lỗi dính hoặc tách từ, và bỏ qua hoa/thường. Đây là giới hạn của thiết kế.

## 7. Ngưỡng θ

![Precision–recall theo θ](08_Figures/H09_precision_recall_theo_nguong.png)

Trên tập A, F1 tốt nhất rơi vào θ = 5 (0,761 với mô hình nền; 0,55 với lần 2). Đây chỉ là phân tích độ nhạy. Nếu đổi θ sang 5 vì thấy tập A đẹp hơn thì tập A không còn là tập kiểm tra nữa, nên θ vẫn là 3.

## 8. Hạn chế

- A, lần 2 chỉ còn 28 từ sai, nên F1 0,415 dao động mạnh. Chưa kết luận được cấu hình nào hơn ở đây.
- Kho chữ là văn bản quy phạm, ít tên người, tên hoá chất, từ mượn. Đây là nguồn báo nhầm chính (xem [07](07_Phan_tich_loi_va_Do_tin_cay.md)).
- Chưa so với mô hình sửa lỗi nơ-ron. Đây là hướng phát triển, không phải kết quả.

## 9. Kết luận

Mô hình ngôn ngữ bigram giúp phát hiện lỗi rõ rệt trên đầu ra OCR còn nhiều lỗi, và chưa đủ bằng chứng là có ích trên đầu ra của mô hình đã tinh chỉnh. Bộ soát phù hợp để **gợi ý cho người duyệt**.

**Đưa vào báo cáo:** công thức ở phần phương pháp; H10 và bảng mục 5 là hình chính của phần kết quả; H11 ở phần phân tích lỗi; H07, H08, H09 ở phụ lục hoặc phần chọn siêu tham số.

Nguồn số: [ablation_chinh_ta.json](10_Evidence/dau_vao/ablation_chinh_ta.json), [luoi_sieu_tham_so.json](10_Evidence/dau_vao/luoi_sieu_tham_so.json), [theo_kieu_loi.json](04_Spelling_Correction/theo_kieu_loi.json).
