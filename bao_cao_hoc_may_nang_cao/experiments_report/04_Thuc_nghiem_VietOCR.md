# 4.4. Thực nghiệm nhận dạng VietOCR

## 1. Mục tiêu

Trả lời năm câu hỏi: tinh chỉnh giúp bao nhiêu, giúp ở đâu, có chỗ nào kém đi, bước tiền xử lý và cách giải mã quan trọng tới đâu, và VietOCR đứng ở đâu so với công cụ khác.

## 2. Phương pháp

VGG19-BN đổi ảnh dòng cao 32 điểm thành chuỗi đặc trưng. Bộ mã hoá Transformer xử lý chuỗi đó, bộ giải mã viết ra từng ký tự, mỗi bước nhìn lại ảnh qua cơ chế chú ý:

Attention(Q, K, V) = softmax(QKᵀ / √d) V

Tinh chỉnh tối thiểu hoá entropy chéo có làm mượt nhãn (ε = 0,1). Giải mã tham lam lấy ký tự có xác suất cao nhất ở từng bước; beam search giữ bốn chuỗi tốt nhất.

Cấu hình đầy đủ ở [02](02_Giao_thuc_thuc_nghiem.md). Trừ khi ghi khác, số dưới đây dùng giải mã tham lam, lề 0,12, không cắt đoạn. "A-600" là 600 dòng của tập A, 50 dòng mỗi văn bản, chọn ngẫu nhiên với hạt giống 2026 trước khi chạy.

## 3. Tinh chỉnh giúp bao nhiêu

| Tập | Mô hình | CER (%) | KTC 95% | WER (%) | Dòng đúng (%) |
|---|---|---|---|---|---|
| Độc lập A | Nền | 0,481 | [0,36; 0,60] | 1,66 | 82,9 |
| | Lần 1 | 0,108 | [0,08; 0,15] | 0,37 | 95,9 |
| | **Lần 2** | **0,074** | [0,04; 0,11] | **0,28** | **97,0** |
| Phát triển | Nền | 1,281 | [0,34; 1,91] | 4,16 | 81,3 |
| | Lần 1 | **0,943** | [0,16; 1,47] | **3,20** | **82,5** |
| | Lần 2 | 0,983 | [0,14; 1,56] | 3,36 | 81,5 |

Trên tập A, lần 2 giảm CER 0,41 điểm [0,28; 0,53], tức 85% số lỗi; 281 dòng tốt hơn, 15 dòng xấu hơn, cả 12 văn bản đều tốt hơn. Đây là kết quả chính.

**Lần 2 không hơn lần 1 ở mọi nơi.** Trên tập A nó hơn (−0,03 [−0,06; −0,01]), trên tập phát triển thì không (+0,04 [−0,03; +0,08]). Lý do chọn lần 2 là nó sửa được lỗi của lần 1 ở dòng viết hoa: trên 66 dòng toàn chữ hoa của tập A, số lỗi là 1 (nền), 10 (lần 1), 1 (lần 2). Lần 2 tăng tỉ lệ dòng tổng hợp viết hoa từ 4,0% lên 31,3%.

![So ba mô hình](08_Figures/H03_so_sanh_mo_hinh.png)

![Đường huấn luyện](08_Figures/H06_duong_huan_luyen.png)

Mất mát giảm nhanh trong khoảng 2.000 bước đầu rồi đi ngang quanh 0,75. Mức này không về 0 vì có làm mượt nhãn. Tập theo dõi lấy từ cùng văn bản với tập huấn luyện nên đường này không nói gì về tổng quát hoá.

## 4. Chỗ tinh chỉnh không giúp hoặc kém đi

| Nhóm, tập phát triển | Dòng | CER nền | CER lần 2 |
|---|---|---|---|
| Dòng dưới 20 ký tự | 1.078 | **1,22** | 2,28 |
| Dòng 20–39 ký tự | 660 | 1,17 | 1,24 |
| Dòng 40–59 ký tự | 111 | 2,37 | **1,57** |
| Dòng 60–79 ký tự | 423 | 1,18 | **0,44** |

Dòng ngắn kém đi gần gấp đôi. Phần lớn là ô bảng trong một bản quét nhiễu nặng ("0,5" đọc thành "2,5"). Trên tập A, dòng dưới 20 ký tự lại tốt lên (14 lỗi còn 2 lỗi), nên vấn đề nằm ở **ô bảng ngắn trên bản nhiễu**, không phải dòng ngắn nói chung.

![Theo nhiễu và độ dài](08_Figures/H05_CER_theo_nhieu_va_do_dai.png)

## 5. Lề cắt ảnh

PaddleOCR vẽ khung sát nét chữ, có khi cắt ngang dấu. Hệ thống nới khung thêm một lề bằng 0,12 chiều cao dòng. Kết quả trên A-600:

| Lề | 0 | 0,04 | 0,08 | **0,12** | 0,20 | 0,30 |
|---|---|---|---|---|---|---|
| CER nền (%) | 7,58 | 2,64 | 1,28 | 0,45 | 0,34 | 0,45 |
| CER lần 2 (%) | 0,69 | 0,37 | 0,19 | 0,10 | 0,09 | 0,12 |

![Lề cắt ảnh](08_Figures/H16_le_cat_dong.png)

- Bỏ lề làm CER tăng 17 lần với mô hình nền và 7 lần với lần 2. **Một dòng tiền xử lý có tác dụng ngang với cả quá trình tinh chỉnh.**
- Từ 0,12 trở lên, kết quả gần như phẳng. Lề 0,20 nhỉnh hơn nhưng khoảng tin cậy chứa 0 ở cả hai mô hình (nền [−0,28; +0,03]; lần 2 [−0,04; +0,02]). Giữ 0,12.
- Lượt quét cũ trên hai công văn kết luận 0,12 là tốt nhất. Trên 12 văn bản, kết luận đúng hơn là "từ 0,12 đến 0,20 tốt ngang nhau".

## 6. Giải mã tham lam và beam search

Đọc từng dòng một trên A-600, GTX 1650:

| Mô hình | Giải mã | CER (%) | WER (%) | Dòng đúng (%) | ms mỗi dòng |
|---|---|---|---|---|---|
| Nền | Tham lam | 0,448 | 1,62 | 83,8 | 656 |
| Nền | Beam 4 | 0,445 | 1,67 | 83,8 | 675 |
| Lần 2 | Tham lam | **0,097** | 0,45 | 96,0 | 689 |
| Lần 2 | Beam 4 | 0,283 | 0,64 | 95,8 | 699 |

Beam không cho lợi ích đo được. Với lần 2, hai cách cho kết quả giống hệt ở 599/600 dòng. Dòng còn lại (`A02_0004_025`) bị beam **cắt cụt**: cả câu "chỉnh cập nhật, trong đó có đơn vị điều độ hệ thống điện khi cần thiết." chỉ còn "chí", mất 69 ký tự. Vì vậy chênh lệch CER do một dòng tạo ra, khoảng tin cậy [0,00; 0,56], và **không được đọc là "beam kém hơn"** nói chung.

Cắt cụt kiểu này phù hợp với một điểm yếu quen thuộc của beam search: cộng log xác suất nên chuỗi ngắn có lợi. Mã của VietOCR gọi beam với `ranker=None`, tức không chuẩn hoá theo độ dài.

Số cũ đo trên hai công văn cho kết quả khác: với mô hình lần 1, beam giảm CER từ 2,27% xuống 1,79% trên một bản quét, chậm hơn 2,2 lần. Hai văn bản là quá ít để kết luận. Về thời gian, khi đọc từng dòng trên GPU thì hai cách gần bằng nhau, còn đọc theo lô thì tham lam nhanh hơn hẳn (khoảng 110 ms mỗi dòng).

## 7. Cắt đoạn dòng dài

Dịch vụ OCR cắt dòng dài thành nhiều mảnh trước khi đọc. Phép đo chính thức thì không cắt. So hai cách trên 1.814 dòng của tập A (1.417 dòng bị cắt):

| Mô hình | Không cắt | Có cắt | ΔCER (điểm %), KTC 95% |
|---|---|---|---|
| Nền | 0,449 | 0,381 | −0,07 [−0,18; +0,05] |
| **Lần 2** | **0,077** | **0,203** | **+0,13 [+0,07; +0,18]** |

Cắt đoạn làm mô hình đã tinh chỉnh sai **gấp 2,6 lần**, 10 trên 12 văn bản kém đi. Xem từng dòng thấy kiểu lỗi lặp lại: ở mảnh cuối, mô hình viết thêm một từ không có trong ảnh ("… nhiệm vụ của **lý**", "… an ninh **vị**"). Cách giải thích hợp lý là lần 2 học chủ yếu trên dòng đầy đủ nên mảnh ngắn trở thành dữ liệu lạ; điều này chưa được kiểm bằng thực nghiệm riêng.

> **Hệ quả:** CER 0,074% là năng lực của mô hình khi đọc cả dòng, không phải CER của dịch vụ đang chạy. Đề xuất tắt cắt đoạn khi dùng trọng số lần 2. Chưa sửa gì trong mã ứng dụng.

## 8. Ảnh bị làm xấu

Mỗi kiểu làm xấu được áp lên ảnh dòng của A-600. CER (%):

| Kiểu làm xấu | Nền | Lần 2 | Nền sai gấp | Giảm CER (điểm %), KTC 95% |
|---|---|---|---|---|
| Ảnh gốc | 0,45 | **0,10** | 4,6 lần | 0,35 [0,23; 0,49] |
| Mờ, σ = 0,03 chiều cao dòng | 1,31 | **0,12** | 11,0 lần | 1,19 [0,54; 2,02] |
| Mờ, σ = 0,05 chiều cao dòng | 8,07 | **0,33** | 24,3 lần | 7,74 [6,12; 9,39] |
| Mờ, σ = 0,07 chiều cao dòng | 25,41 | **5,78** | 4,4 lần | 19,64 [17,85; 21,38] |
| Nhiễu hạt, độ lệch chuẩn 30 | 0,92 | **0,12** | 7,6 lần | 0,80 [0,50; 1,10] |
| Nhiễu hạt, độ lệch chuẩn 60 | 1,77 | **0,38** | 4,7 lần | 1,39 [0,83; 2,04] |
| Nén JPEG, chất lượng 15 | 0,96 | **0,16** | 6,2 lần | 0,81 [0,49; 1,14] |
| Nén JPEG, chất lượng 7 | 1,75 | **0,39** | 4,5 lần | 1,36 [0,84; 1,95] |
| Hạ phân giải còn cao 16 điểm ảnh | 1,28 | **0,21** | 6,0 lần | 1,07 [0,54; 1,70] |
| Hạ phân giải còn cao 12 điểm ảnh | 4,77 | **0,97** | 4,9 lần | 3,80 [2,70; 4,95] |

![Nhiễu nhân tạo](08_Figures/H15_nhieu_nhan_tao.png)

- Ở cả 10 điều kiện, lần 2 tốt hơn mô hình nền trên cả 12 văn bản và khoảng tin cậy không chứa 0. Mô hình nền sai gấp 4 đến 24 lần.
- Lần 2 gần như không bị ảnh hưởng bởi mờ nhẹ, nhiễu hạt vừa và JPEG chất lượng 15 (CER vẫn dưới 0,16%). Nó có giới hạn: mờ ở σ = 0,07 chiều cao dòng đẩy CER lên 5,78%.
- Phép mờ và nén JPEG **có mặt trong tăng cường dữ liệu** khi huấn luyện lần 2, nên hai kiểu này có lợi thế sẵn cho lần 2.
- Mức nhiễu thật trong tập phát triển không dùng để kết luận được: mức 3, 4, 5 mỗi mức chỉ có một văn bản.

## 9. So với công cụ khác

Cùng 1.814 ảnh dòng của tập A, chỉ đo bước nhận dạng:

| Bộ nhận dạng | CER (%) | WER (%) | Dòng đúng (%) | Chênh CER so với lần 2, KTC 95% |
|---|---|---|---|---|
| Tesseract 5 (vie, chế độ một dòng) | 0,838 | 3,54 | 69,2 | +0,76 [0,56; 1,01] |
| EasyOCR 1.7.2 (vi) | 1,085 | 4,92 | 60,9 | +1,01 [0,67; 1,42] |
| VietOCR nền | 0,449 | 1,63 | 83,2 | +0,37 [0,27; 0,47] |
| **VietOCR lần 2** | 0,077 | 0,28 | 97,0 | – |

VietOCR nền đã hơn Tesseract và EasyOCR khoảng hai lần về số lỗi ký tự; tinh chỉnh giảm tiếp gần sáu lần.

![So công cụ](08_Figures/H17_so_sanh_engine.png)

Hai điều phải ghi kèm: nhãn được lọc bằng VietOCR nền nên bộ dòng này thiên về VietOCR; và lần 2 đã học văn bản hành chính, còn Tesseract và EasyOCR dùng nguyên bản. Vì vậy so công bằng nhất về công cụ là với **VietOCR nền**.

## 10. Kết luận

1. Tinh chỉnh giảm khoảng 85% số lỗi ký tự trên văn bản mới, đúng ở cả 12 văn bản.
2. Lề cắt ảnh quan trọng không kém mô hình.
3. Beam search không đáng dùng trong điều kiện đã thử.
4. Cắt đoạn dòng dài đang làm hại mô hình đã tinh chỉnh.
5. Mô hình còn yếu ở ô bảng ngắn trên bản quét nhiễu.

**Đưa vào báo cáo:** H03 và bảng mục 3 là kết quả chính; H16 và bảng mục 7 ở phần ablation tiền xử lý; H15 ở phần độ bền; H17 ở phần so sánh; H05 ở phần phân tích lỗi.
