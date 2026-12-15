# 4.3. Trùng lặp dữ liệu và khả năng tổng quát hoá

## 1. Câu hỏi

Mô hình đọc tốt vì **biết nhìn chữ**, hay vì **đã thấy sẵn câu chữ đó** lúc huấn luyện?

## 2. Trùng ở những mức nào

| Mức | Tập phát triển | Tập độc lập A | Cách kiểm |
|---|---|---|---|
| Văn bản có ảnh trong huấn luyện | 0/5 | 0/12 | So mã văn bản với 25 văn bản huấn luyện |
| Tệp PDF | Không kiểm được bằng SHA | 0/12 trùng với 195 PDF trên máy | SHA-256 |
| Trang ảnh, ảnh dòng | Không, vì khác văn bản | Không, vì khác văn bản và ban hành sau | Suy từ hai hàng trên |
| Nhãn trùng nguyên văn | 4,3% dòng | 6,1% dòng | So chuỗi sau chuẩn hoá |
| Ảnh tổng hợp chỉ có thể dựng từ văn bản này | **371 ảnh** | **0** | `soat_trung_lap_*.json` |
| Phủ trùng hoàn toàn, n-gram 20 ký tự | **74,3%** dòng | 10,5% dòng | Tính lại, khớp số đã lưu |

**Phân biệt hai loại trùng.** Tập A không thể rò rỉ vì ban hành sau ngày dựng kho chữ, nhưng vẫn có 10,5% dòng phủ trùng. Đó là mức trùng tự nhiên của văn phong hành chính ("Căn cứ Luật…", "Độc lập - Tự do…"). Phần vượt mức đó ở tập phát triển, cùng với 371 ảnh tổng hợp, mới là rò rỉ: bộ sinh ảnh đã lấy chữ từ chính 5 văn bản để riêng. Đây là rò rỉ **chữ**, không phải rò rỉ ảnh.

![Phân bố trùng lặp](08_Figures/H01_phan_bo_trung_lap.png)

## 3. Phương pháp

Với dòng có *L* ≥ 20 ký tự, độ phủ là tỉ lệ cửa sổ 20 ký tự liên tiếp của dòng đã xuất hiện trong 23.214 nhãn huấn luyện:

phủ(dòng) = (số cửa sổ có trong nhãn huấn luyện) / (*L* − 19)

Dòng ngắn hơn 20 ký tự thì hỏi cả dòng có nằm trong nhãn nào không. So sánh không phân biệt hoa thường vì bộ sinh viết hoa một phần số dòng.

Dòng ngắn làm phồng độ phủ ("01", "Chiếc" có ở khắp nơi), nên bảng chính chỉ lấy **dòng dài từ 40 ký tự**. Mã: [01_trung_lap.py](10_Evidence/ma_nguon/01_trung_lap.py), gọi thẳng hàm của `training/soat_trung_lap.py`.

## 4. Kết quả

### Tập độc lập A, dòng từ 40 ký tự

| Nhóm | Dòng | CER nền | CER lần 2 | WER nền → lần 2 | EM nền → lần 2 | Giảm CER (điểm %), KTC 95% | Giảm tương đối |
|---|---|---|---|---|---|---|---|
| Không trùng | 345 | 0,542 | **0,150** | 1,70 → 0,62 | 81,2 → 93,6 | 0,39 [0,18; 0,59] | 72% |
| Dưới 50% | 922 | 0,486 | **0,042** | 1,59 → 0,16 | 81,0 → 97,5 | 0,44 [0,31; 0,60] | 91% |
| 50 đến dưới 100% | 175 | 0,223 | **0,033** | 0,98 → 0,11 | 88,0 → 98,3 | 0,19 [0,11; 0,26] | 85% |
| Phủ hoàn toàn | 34 | 0,184 | **0,000** | 0,84 → 0,00 | 88,2 → 100 | 0,18 [0,00; 0,42] | 100% |

### Tập phát triển, dòng từ 40 ký tự

| Nhóm | Dòng | CER nền | CER lần 2 | EM nền → lần 2 | Giảm tương đối |
|---|---|---|---|---|---|
| Không trùng | 27 | 1,626 | 0,785 | 59,3 → 70,4 | 52% |
| Dưới 50% | 169 | 0,682 | 0,253 | 75,7 → 88,2 | 63% |
| 50 đến dưới 100% | 221 | 1,065 | 0,545 | 70,6 → 82,8 | 49% |
| Phủ hoàn toàn | 161 | 2,479 | 1,075 | 49,7 → 72,0 | 57% |

Đủ các nhóm, cả ba mô hình, cả khi lấy mọi dòng hoặc bỏ cụm thể thức: [cer_theo_nhom_trung_lap.csv](02_Data_Leakage/cer_theo_nhom_trung_lap.csv).

![CER theo nhóm](08_Figures/H02_CER_theo_nhom_trung_lap.png)

## 5. Ý nghĩa

1. **Mô hình đọc được chữ mới.** Trên 345 dòng dài không có cụm 20 ký tự nào từng thấy, CER vẫn giảm 72% và khoảng tin cậy không chứa 0. Cải thiện không phải do thuộc lòng câu chữ.
2. **Có thể có một phần lợi từ văn phong quen.** Trên tập A, mức giảm tương đối ở nhóm không trùng (72%) nhỏ hơn nhóm trùng một phần (85–91%). Nhưng không được quy hết cho ghi nhớ: mô hình nền chưa từng học dữ liệu này mà CER cũng thấp dần theo độ trùng (0,54 → 0,18). Câu chữ quen thì vốn dễ đọc hơn. Nhóm không trùng còn chứa nhiều ngoặc kép cong và mã hiệu lạ, là thứ mô hình không có ký tự để viết ra.
3. **Trùng chữ không bảo đảm đọc đúng.** Ở tập phát triển, nhóm phủ hoàn toàn lại có CER cao nhất vì 76% số dòng thuộc một bản quét nhiễu nặng. Ví dụ rõ nhất: "thị trường" có 99 lần trong nhãn huấn luyện và "thị trưởng" 0 lần, vậy mà lần 2 vẫn đọc "trường" thành "trưởng" 75 lần ở 343 dòng (nền: 31 lần). Nếu mô hình thuộc lòng chữ thì lỗi này đã không tăng.
4. **Số của tập phát triển không dùng để nói về văn bản mới.** Lý do không phải vì nó đẹp hơn (nó xấu hơn), mà vì nó đã dùng để chọn mô hình và bị lọt chữ.

## 6. Độ dài dòng, nhiễu và thiên lệch chọn mẫu

- Dòng dưới 20 ký tự của tập phát triển: CER **tăng** từ 1,22% lên 2,28% sau tinh chỉnh. Phần lớn là ô bảng trong một văn bản. Xem [04](04_Thuc_nghiem_VietOCR.md).
- 218 trong 2.032 khung chữ của tập A (10,7%) không vào tập đánh giá. Xem lại từng khung: 90 khung ở các trang phụ lục, bìa và 77 khung ở trang có mục "Nơi nhận" và khối chữ ký. Phần còn lại, 51 khung, gồm thể thức đầu trang và các dòng mô hình nền đọc lệch hơn 10%. Danh sách: [khung_khong_co_nhan.json](10_Evidence/chay_lai/khung_khong_co_nhan.json).
- Hệ quả: tập A **gần như không có chữ nhỏ ở "Nơi nhận"**, và thiếu những dòng khó nhất. CER 0,074% chỉ nói về thân văn bản. Nếu CER ở phần bị bỏ là 5%, CER chung sẽ vào khoảng 0,6%. Con số 5% là giả định để thấy độ nhạy, không phải số đo. Muốn biết số thật phải gõ tay nhãn cho 218 khung này.
- Không bỏ dòng khó nào thêm trong giai đoạn này.

## 7. Hạn chế

- N-gram 20 ký tự chỉ bắt trùng nguyên văn, không bắt diễn đạt gần giống.
- Nhóm không trùng của tập phát triển chỉ có 27 dòng dài, không đủ để kết luận riêng.
- Trùng ảnh ở mức trang suy từ việc khác văn bản, chưa so ảnh bằng hàm băm cảm nhận.

## 8. Kết luận

Tập A sạch về văn bản, ảnh và thời gian. Cải thiện của tinh chỉnh còn nguyên trên phần chữ chưa từng thấy. Tập phát triển bị lọt chữ và chỉ được gọi là tập phát triển.

**Đưa vào báo cáo:** H01 ở phần dữ liệu; H02 và bảng tập A ở phần tổng quát hoá.
