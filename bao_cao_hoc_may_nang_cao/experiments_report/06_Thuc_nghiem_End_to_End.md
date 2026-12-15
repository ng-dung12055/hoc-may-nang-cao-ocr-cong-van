# 4.6. Đánh giá cả chuỗi OCR và hiệu chỉnh chính tả

## 1. Mục tiêu

Bộ soát phát hiện được nhiều lỗi, nhưng nếu máy **tự sửa** thì văn bản cuối cùng có tốt hơn không? Phát hiện lỗi và sửa đúng là hai việc khác nhau.

## 2. Thiết kế

| | Không sửa chính tả | Tự sửa chính tả |
|---|---|---|
| **VietOCR nền** | P0 | P2 |
| **VietOCR lần 2** | P1 | P3 |

Hai chính sách tự sửa, cố định trước khi chạy:

- **Chỉ đỏ**: thay mỗi lỗi chắc chắn bằng gợi ý đầu tiên.
- **Đỏ + cam**: thay cả lỗi nghi ngờ.

Bộ soát chỉ nhận chữ OCR. Nhãn chuẩn chỉ dùng để chấm điểm **sau khi** đã sửa. Mã chạy là bản biên dịch từ chính mã TypeScript của hệ thống. Kết luận dùng mô hình chính tả sạch.

Mỗi từ của nhãn được xếp vào một trong ba loại: sai → đúng (**sửa đúng**), sai → sai (**chưa sửa**), đúng → sai (**phát sinh**).

## 3. Kết quả

### Tập độc lập A (25.118 từ)

| Cấu hình | Chính sách | CER (%) | WER (%) | Dòng đúng (%) | Sửa đúng | Phát sinh |
|---|---|---|---|---|---|---|
| P0 | – | 0,481 | 1,656 | 82,9 | – | – |
| P2 | Chỉ đỏ | 0,473 | 1,577 | 83,5 | 26 | 6 |
| P2 | Đỏ + cam | 0,458 | 1,417 | 84,9 | 130 | 70 |
| **P1** | – | **0,074** | 0,279 | 97,0 | – | – |
| P3 | Chỉ đỏ | 0,079 | **0,255** | **97,4** | 12 | 6 |
| P3 | Đỏ + cam | 0,141 | 0,458 | 94,9 | 25 | **70** |

### Tập phát triển (15.134 từ)

| Cấu hình | Chính sách | CER (%) | WER (%) | Dòng đúng (%) | Sửa đúng | Phát sinh |
|---|---|---|---|---|---|---|
| P0 | – | 1,281 | 4,156 | 81,3 | – | – |
| P2 | Chỉ đỏ | 1,272 | 4,037 | 80,1 | 90 | 72 |
| P2 | Đỏ + cam | 1,237 | 3,647 | 80,7 | 228 | 151 |
| P1 | – | 0,983 | 3,363 | 81,5 | – | – |
| P3 | Chỉ đỏ | 0,985 | 3,251 | 81,3 | 87 | 70 |
| P3 | Đỏ + cam | **0,953** | **2,821** | **83,9** | 226 | 144 |

![P0–P3](08_Figures/H12_P0_P3.png)

### Hiệu ghép cặp trên tập A, KTC 95% theo văn bản

| So sánh | ΔCER (điểm %) | ΔWER (điểm %) | Đọc là |
|---|---|---|---|
| P1 so với P0 (tinh chỉnh) | −0,41 [−0,53; −0,28] | −1,38 [−1,67; −1,07] | Lợi rõ |
| P2 so với P0 (đỏ + cam) | −0,02 [−0,13; +0,10] | −0,24 [−0,64; +0,16] | Chưa đủ bằng chứng |
| P3 so với P1 (chỉ đỏ) | +0,005 [−0,02; +0,05] | −0,02 [−0,08; +0,05] | Không khác |
| P3 so với P1 (đỏ + cam) | **+0,07 [+0,003; +0,17]** | +0,18 [−0,02; +0,44] | **CER kém đi** |
| P2 so với P1 | +0,38 [+0,26; +0,52] | +1,14 [+0,83; +1,46] | Chính tả không thay được tinh chỉnh, 12/12 văn bản |

## 4. Trả lời các câu hỏi

**Phần cải thiện nào do tinh chỉnh, phần nào do chính tả?** Trên tập A, tinh chỉnh bỏ được 458 lỗi ký tự. Tự sửa chính tả trên OCR nền, ở chính sách tốt nhất, bỏ được 26.

**Vì sao CER và WER của P3 (chỉ đỏ) đi ngược chiều?** Sửa đúng một dấu thanh lợi 1 ký tự. Sửa hỏng "Amôni" thành "Môi" mất 3 ký tự. Vì vậy 12 từ sửa đúng và 6 từ sửa hỏng làm WER giảm mà CER nhích lên.

**Sửa nhầm từ nào?** Chủ yếu là thuật ngữ lặp lại. Trên tập A, đầu ra lần 2: "mô đun" thành "mô đơn" ở 16 dòng của A04, "bào chế" thành "bảo chế" ở 9 dòng của A12, "Amôni" thành "Môi" ở 6 dòng của A01, và các tên hoá chất ở A10. Một thuật ngữ lạ lặp 16 lần thành 16 lỗi mới.

**Tỉ lệ sửa nhầm.** 0,02% số từ đúng với "chỉ đỏ" và 0,28% với "đỏ + cam" trên tập A; 0,47–1,04% trên tập phát triển. Tỉ lệ trông nhỏ, nhưng số từ đúng lớn gấp hàng trăm lần số từ sai nên vẫn đủ xoá hết phần được.

**Thời gian.** Bộ soát tốn khoảng 0,4–5 ms mỗi dòng trên CPU, không đáng kể so với hơn 100 ms mỗi dòng của OCR.

![Sửa đúng và phát sinh](08_Figures/H13_sua_dung_va_phat_sinh.png)

## 5. Khi nào tự sửa có lợi

Áp bộ soát lên đầu ra OCR của ảnh bị làm xấu (600 dòng, chính sách đỏ + cam):

| Đầu ra OCR | Từ sai ban đầu | Sửa đúng | Phát sinh | WER trước → sau | ΔWER, KTC 95% |
|---|---|---|---|---|---|
| Ảnh gốc, lần 2 | 35 | 11 | 27 | 0,45 → 0,64 | +0,19 [−0,06; 0,52] |
| Nhiễu hạt, độ lệch chuẩn 30, lần 2 | 43 | 18 | 28 | 0,53 → 0,65 | +0,12 [−0,15; 0,44] |
| Hạ phân giải còn cao 16 điểm ảnh, lần 2 | 73 | 35 | 27 | 0,91 → 0,81 | −0,10 [−0,35; 0,20] |
| Mờ, σ = 0,05 chiều cao dòng, lần 2 | 120 | 64 | 28 | 1,47 → 1,03 | −0,44 [−0,80; −0,05] |
| Ảnh gốc, nền | 122 | 41 | 27 | 1,62 → 1,45 | −0,17 [−0,51; 0,19] |
| Nhiễu hạt, độ lệch chuẩn 30, nền | 167 | 74 | 26 | 2,46 → 1,88 | −0,58 [−0,96; −0,16] |
| Nén JPEG, chất lượng 7, nền | 266 | 124 | 28 | 4,11 → 2,94 | −1,16 [−1,72; −0,67] |
| Hạ phân giải còn cao 12 điểm ảnh, lần 2 | 319 | 197 | 23 | 3,91 → 1,80 | −2,11 [−2,59; −1,67] |
| Hạ phân giải còn cao 12 điểm ảnh, nền | 571 | 316 | 24 | 9,59 → 6,06 | −3,54 [−4,16; −2,89] |
| Mờ, σ = 0,07 chiều cao dòng, nền | 1.269 | 482 | 30 | 32,95 → 27,47 | −5,47 [−6,31; −4,78] |

Đủ 20 điều kiện: [tu_sua_theo_do_nhieu.csv](05_End_to_End/tu_sua_theo_do_nhieu.csv).

![Tự sửa theo độ nhiễu](08_Figures/H18_tu_sua_theo_do_nhieu.png)

**Số từ bị sửa hỏng gần như là hằng số**: từ 19 đến 30 từ ở cả 20 điều kiện, trong khi số từ sai ban đầu đi từ 35 đến 1.269, còn số từ sửa đúng đi từ 11 đến 482. Lý do: phát sinh đến từ các thuật ngữ đã đọc đúng, và số thuật ngữ trong văn bản không phụ thuộc chất lượng ảnh.

Từ đó có một quy tắc đơn giản. Gọi *E* là số từ OCR đọc sai, *r* là tỉ lệ sửa đúng, *F* là số từ phát sinh. Tự sửa có lợi khi r · E > F. Với r khoảng 0,3–0,6 và F khoảng 27 trên 600 dòng, điểm hoà vốn nằm quanh 50–90 từ sai, tức **WER khoảng 0,6–1,2%**. Số đo khớp với ước lượng này: ở bốn điều kiện có WER dưới 0,6%, tự sửa làm WER tăng; ở 16 điều kiện còn lại (từ 0,9% trở lên), WER giảm. Khoảng tin cậy tách hẳn khỏi 0 ở mọi điều kiện có WER từ 2,39% trở lên.

Đầu ra lần 2 trên ảnh rõ có WER 0,45%, nằm dưới điểm hoà vốn. Đây là lý do P3 với "đỏ + cam" kém hơn P1.

Điểm hoà vốn này tính trên tập A để **giải thích**. Muốn dùng nó làm luật bật/tắt tự sửa thì phải kiểm trên văn bản khác.

## 6. Mô hình "triển khai"

Với mô hình chính tả đang chạy trong hệ thống, P3 đỏ + cam trên tập phát triển đạt CER 0,561% và chỉ 8 từ phát sinh. **Không dùng số này làm kết luận**: kho chữ của mô hình đó chứa chính văn bản đang đánh giá. Chênh lệch giữa 8 và 144 từ phát sinh cho thấy rò rỉ làm kết quả đẹp lên bao nhiêu. Số đầy đủ: [P0_P3.csv](05_End_to_End/P0_P3.csv).

## 7. Hạn chế

- Đo ở mức dòng, bỏ qua lỗi tìm khung và thứ tự đọc.
- Phần ảnh xấu dùng nhiễu nhân tạo.
- Chưa đo việc người duyệt dùng gợi ý, gồm thời gian tiết kiệm và số lỗi bỏ sót.

## 8. Kết luận

Tinh chỉnh VietOCR tạo gần như toàn bộ cải thiện. Tự động sửa chính tả trên đầu ra đã tốt **không có lợi và có thể gây hại**. Cách dùng hợp lý là để bộ soát tô màu và gợi ý, còn người duyệt quyết định. Hệ thống hiện tại làm đúng như vậy với lỗi cam. Riêng nút "Sửa nhanh" thay hàng loạt các lỗi đỏ: trên tập A nó sửa đúng 12 từ và làm hỏng 6 từ, cả 6 đều là "Amôni", nên người dùng vẫn cần nhìn lại danh sách từ đã sửa.

**Đưa vào báo cáo:** H12 và hai bảng mục 3 là kết quả chính; H18 ở phần thảo luận, vì nó giải thích **tại sao**; H13 bổ trợ.
