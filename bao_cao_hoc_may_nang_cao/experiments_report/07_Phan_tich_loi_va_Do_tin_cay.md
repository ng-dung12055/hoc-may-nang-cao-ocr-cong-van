# 4.7. Phân tích lỗi và độ tin cậy thống kê

## 1. Lỗi nằm ở tầng nào

| Tầng | Biểu hiện tìm thấy | Bằng chứng | Đo được định lượng? |
|---|---|---|---|
| Tìm khung (detection) | Bỏ sót số trang "5"; khung ôm sát, cắt ngang dấu phía trên | H19, A05 trang 5 | Gián tiếp: thử lề ở [04](04_Thuc_nghiem_VietOCR.md) |
| Chia khung (segmentation) | Một dòng "Số: … Hà Nội, ngày … tháng …" tách thành 5 khung; cắt dòng dài tạo mảnh ngắn | H19, A08 trang 1; V9 | Có: cắt đoạn làm CER lần 2 tăng từ 0,077% lên 0,203% |
| Thứ tự đọc | CER trang phát triển 2,89%, còn 0,61% nếu bỏ qua thứ tự dòng | Số cũ, 43 trang | Có, nhưng dự đoán từng trang không còn lưu nên **không kiểm lại được** |
| Nhận dạng | Dấu thanh, sinh thừa cuối dòng, nhầm chữ | Mục 2, 3 | Có |
| Bảng ký tự | Không viết được “ ” – | V1 | Có: 17/83 lỗi của lần 2 trên tập A |
| Khác miền (domain shift) | Bản quét nhiễu nặng, ô bảng ngắn, mã hiệu có ngoặc vuông | V6, V10, V11 | Có, qua mức nhiễu và độ dài dòng |
| Từ ngoài từ điển (OOV) | Amôni, Azo, Formaldehyt, mô đun | V7 | Có: 1,12% từ trong kho chữ kiểm tra |
| Mô hình ngôn ngữ, sửa quá tay | Từ đúng bị thay bằng từ phổ biến hơn | V7, V8 | Có, ở [06](06_Thuc_nghiem_End_to_End.md) |
| Nhãn chuẩn | Bốn dòng nhãn sai, mô hình đọc đúng | V5 | Có: 10/83 lỗi |

![Lỗi tầng tìm khung](08_Figures/H19_vi_du_loi_tim_khung.png)

## 2. Loại lỗi ký tự trước và sau tinh chỉnh

Tập độc lập A, 1.816 dòng:

| Loại lỗi | Nền | Lần 2 |
|---|---|---|
| Thừa ký tự | 153 | 13 |
| Dấu thanh | 152 | 21 |
| Dấu câu, ký hiệu | 83 | 30 |
| Thiếu ký tự | 47 | 0 |
| Thừa khoảng trắng | 40 | 10 |
| Hoa/thường | 34 | 0 |
| Thiếu khoảng trắng | 22 | 1 |
| Dấu mũ, móc | 0 | **5** |
| Khác | 10 | 3 |
| **Tổng** | **541** | **83** |

Trên tập phát triển, lỗi dấu thanh **không giảm** (181 → 184). Một lỗi còn tăng: ờ đọc thành ở, từ 36 lên 84 lần. Phần lớn là chữ "trường" đọc thành "trưởng" trong một bản quét nhiễu nặng.

![Loại lỗi ký tự](08_Figures/H14_loai_loi_ky_tu.png)

## 3. 54 dòng lần 2 còn đọc sai trên tập A

Soi từng ảnh:

| Nguyên nhân | Dòng | Lỗi ký tự | Tỉ lệ lỗi |
|---|---|---|---|
| Sai dấu thanh, dấu mũ/móc, đ–d | 24 | 26 | 31% |
| Ngoài bảng ký tự (“ ” –) | 12 | 17 | 20% |
| Nhãn sai so với bản in | 4 | 10 | 12% |
| Mã hiệu có ngoặc vuông | 1 | 8 | 10% |
| Sinh thừa ở cuối dòng | 3 | 7 | 8% |
| Nhầm chữ cái, chữ số, dấu câu | 5 | 6 | 7% |
| Vết bẩn đọc thành dấu | 3 | 6 | 7% |
| Khoảng cách quanh số viết tay | 2 | 3 | 4% |

Một phần ba số lỗi còn lại (27/83) **không phải do mô hình nhìn sai**: 17 lỗi vì bảng ký tự không có dấu đó và 10 lỗi vì nhãn sai. Nếu sửa bốn nhãn, CER là 0,473% (nền), 0,099% (lần 1) và 0,065% (lần 2). Số chính thức vẫn giữ 0,074%, vì chưa có người thứ hai xác nhận.

> **Cần người xác nhận.** Cột `nguoi_xac_nhan` trong [soat_54_dong_sai_lan2.csv](06_Error_Analysis/soat_54_dong_sai_lan2.csv) đang trống. Việc phân loại do công cụ AI soi ảnh làm; một thành viên nhóm cần xem lại 54 dòng trước khi đưa bảng này vào báo cáo.

## 4. Ví dụ điển hình

![Ví dụ lỗi](08_Figures/H20_vi_du_loi_dong.png)

| Mã | Loại | Tầng gây lỗi | Lỗi trước → sau hiệu chỉnh | Nguyên nhân | Cách khắc phục |
|---|---|---|---|---|---|
| V1 | Ngoài bảng ký tự | Nhận dạng | 1 → 1 | Dấu ” không có trong 229 ký tự | Mở rộng bảng ký tự, huấn luyện lại |
| V2 | "chỉnh" → "chinh" | Nhận dạng | 1 → **0** | Dấu hỏi nhỏ, mờ sau khi co ảnh về cao 32 | Ảnh vào cao hơn; giữ bộ soát |
| V3 | Viết thêm "và" ở cuối | Nhận dạng | 3 → 3 | Bộ giải mã viết tiếp theo thói quen câu chữ | Kiểm vùng chú ý cuối dòng |
| V4 | "quy-hoạch, kèm-theo" | Ảnh đầu vào | 3 → 3 | Hạt bẩn giữa hai từ | Lọc hạt nhỏ; thêm hạt bẩn vào tăng cường |
| V5 | Nhãn mất "g)" | Nhãn chuẩn | 3 → 3 | Thuật toán gán nhãn cắt mất đầu dòng | Người thứ hai soát lại |
| V6 | CNCL.[TT/ĐH].[XXX] | Khác miền | 8 → 8 | Chỉ 10/23.214 nhãn huấn luyện có ngoặc vuông | Sinh thêm ảnh có mã hiệu |
| V7 | "Amôni" → "Môi" | Sửa quá tay | 0 → **3** | Thuật ngữ không phải âm tiết tiếng Việt | Danh sách thuật ngữ; để người duyệt |
| V8 | "cố phần" → "có phần" | Mô hình ngôn ngữ | 2 → 1 | "có" được chấm cao hơn "cổ" ở vị trí này | Ngữ cảnh dài hơn bigram |
| V9 | Viết thêm "lý" khi bị cắt đoạn | Chia khung | 3 (chưa chạy bộ soát) | Mảnh cuối ngắn | Không cắt với mô hình tinh chỉnh |
| V10 | "0,5" → "2,5" | Khác miền | 1 → 1 | Ô bảng rất ngắn, bản nhiễu | Thêm ảnh ô bảng |
| V11 | "trường" → "trưởng" | Nhận dạng | 7 → 6 | Dấu huyền đọc thành dấu hỏi | Thêm bản quét nhiễu |
| V12 | "III" → "117" | Nhận dạng, không báo được | 3 → 3 | "117" là số hợp lệ | Để người kiểm |

V10 đến V12 thuộc tập phát triển, chỉ có chữ, không trích ảnh. Nhãn, dự đoán của mô hình nền và lần 2, kết quả sau sửa: [vi_du_dien_hinh.csv](06_Error_Analysis/vi_du_dien_hinh.csv).

Nguyên nhân ở cột "Nguyên nhân" là nhận định khi soi ảnh. Riêng V1, V6, V7, V8 kiểm được trực tiếp từ bảng ký tự, dữ liệu huấn luyện hoặc điểm của mô hình.

## 5. Khoảng tin cậy

Bootstrap 10.000 lượt, lấy lại theo văn bản, ghép cặp. Âm là giảm lỗi.

| So sánh | Tập | ΔCER (điểm %) | ΔWER (điểm %) | Văn bản tốt hơn |
|---|---|---|---|---|
| Nền → lần 2 | A | **−0,41 [−0,53; −0,28]** | −1,38 [−1,67; −1,07] | 12/12 |
| Nền → lần 2, theo cơ quan | A | −0,41 [−0,50; −0,27] | −1,38 [−1,68; −1,01] | 6/6 |
| Lần 1 → lần 2 | A | −0,03 [−0,06; −0,01] | −0,09 [−0,16; −0,04] | 9/12 |
| Nền → lần 2 | Phát triển | −0,30 [−0,69; −0,16] | −0,79 [−2,12; −0,42] | 5/5 |
| Lần 1 → lần 2 | Phát triển | +0,04 [−0,03; +0,08] | +0,16 [−0,04; +0,29] | 1/5 |

Đọc bảng này thế nào:

- Cải thiện của tinh chỉnh so với mô hình nền là chắc chắn trong phạm vi văn bản quy phạm: khoảng tin cậy không chứa 0, cả 12 văn bản và cả 6 cơ quan đều tốt hơn.
- Lần 2 hơn lần 1 trên tập A nhưng không hơn trên tập phát triển. **Không nên nói "lần 2 tốt hơn lần 1" mà không kèm tên tập.**
- Tập phát triển chỉ có 5 văn bản. Bootstrap trên 5 cụm không đáng tin, chỉ để tham khảo.

![CER từng văn bản](08_Figures/H04_CER_tung_van_ban.png)

## 6. Điều khoảng tin cậy không nói được

1. Mỗi cấu hình huấn luyện một lần. Không biết kết quả dao động bao nhiêu nếu đổi hạt giống.
2. Tập A toàn văn bản quy phạm in máy của sáu cơ quan trung ương. Không suy ra cho công văn viết tay, ảnh chụp điện thoại hay văn bản của doanh nghiệp.
3. Nhiều phép so được làm trên cùng tập A và chưa hiệu chỉnh cho so sánh nhiều lần. Những kết luận có khoảng tin cậy sát 0 chỉ nên xem là gợi ý.

**Đưa vào báo cáo:** H20 và bảng mục 3 là trọng tâm của phần phân tích lỗi; H04 và bảng mục 5 ở phần kết quả; H19 ở phần hạn chế của hệ thống.
