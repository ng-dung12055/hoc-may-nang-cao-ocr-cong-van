# Mục 4.2.3 — Nhiễu mô phỏng mức 1–5: công cụ và tham số

Tài liệu này thay câu "tạo bằng MuPDF" trong báo cáo. Đo ngày 09/12/2026 trên 19 tệp `_level1`–`_level5` trong `data/OCR/Văn bản nhiễu/`.

## 0. Điều phải nói trước

**Script gốc sinh các bản `_level` không được lưu lại.** Vì vậy không có bản ghi tham số mà người tạo đã đặt. Mọi con số dưới đây được **đo ngược từ chính tệp đầu ra**, bằng hai script có trong kho mã, chạy lại được:

- `training/do_tham_so_nhieu.py`: đọc cấu trúc tệp và đo đặc trưng ảnh của cả 19 tệp.
- `training/khop_cap_nhieu_10_2023.py`: khớp trực tiếp bản sạch với bản `_level3` của Thông tư 10/2023/TT-BLĐTBXH.

Số liệu có ba mức tin cậy khác nhau, phải ghi rõ khi trích dẫn:

| Nhóm | Cách có số | Độ tin cậy |
| --- | --- | --- |
| A. Cấu trúc tệp | Đọc thẳng từ PDF | **Chính xác** |
| B. Khớp cặp sạch – nhiễu | So từng điểm ảnh với bản sạch | **Ước lượng tốt**, nhưng chỉ có cho mức 3, một văn bản |
| C. Đặc trưng ảnh theo mức | Đo không có bản gốc | **Ước lượng thô.** Lẫn cả chất lượng của chính văn bản nguồn |

## A. Công cụ và quy trình chung (đọc thẳng từ tệp)

| Đặc điểm | Giá trị | Ý nghĩa |
| --- | --- | --- |
| Phần mềm ghi PDF | `MuPDF 1.27.2` (trường Producer) | Ghi bằng thư viện MuPDF, thường gọi qua PyMuPDF trong Python. Không phải máy quét |
| Cấu trúc trang | Đúng 1 ảnh/trang, không có lớp chữ | Mỗi trang được vẽ thành ảnh, biến đổi, rồi chèn lại vào trang PDF mới |
| Độ phân giải | 115 dpi (14 tệp) hoặc 144 dpi (5 tệp) | 115 = 1,6 × 72 và 144 = 2,0 × 72: đúng hệ số phóng `Matrix(1.6)` / `Matrix(2.0)` khi vẽ trang bằng PyMuPDF |
| Nén ảnh | JPEG chất lượng **88** (ở 115 dpi) hoặc PNG (ở 144 dpi) | Bảng lượng tử khớp **tuyệt đối** (sai lệch 0) với bảng chuẩn IJG ở chất lượng 88, tức mức mặc định khi lưu bằng thư viện Pillow/libjpeg với `quality=88` |
| Màu | Ảnh RGB nhưng xám trung tính (lệch kênh ≤ 0,4 mức) | Không mô phỏng giấy ngả vàng |
| Khổ trang | Dao động quanh A4, ví dụ 600×845, 601×848 pt | Một số trang bị xoay rồi nới khung, nên khổ lớn hơn A4 vài điểm |

Định dạng theo mức: mức 1 có 4 tệp PNG 144 dpi và 1 tệp JPEG. Mức 2 có 1 tệp PNG và 2 tệp JPEG. Mức 3–5 đều là JPEG 115 dpi.

## B. Phép biến đổi ở mức 3 (khớp với bản sạch)

Bản sạch của Thông tư 10/2023 là PDF in ra từ Foxit PhantomPDF, có lớp chữ, không phải bản quét. Vẽ bản sạch ở hệ số 1,6 ra đúng 980×1268 điểm ảnh, bằng kích thước ảnh của bản `_level3`. Khớp 7 trang rải đều trong 284 trang:

| Trang | Xoay | σ Gauss | Ánh xạ độ sáng | Trắng giấy → | Nhiễu hạt σ |
| --- | --- | --- | --- | --- | --- |
| 1 | −0,42° | 0,8 px | 1,007·x − 16,1 | 241 | 4,0 |
| 2 | +1,15° | 0,8 px | 0,964·x − 15,2 | 231 | 4,3 |
| 3 | −1,44° | 0,7 px | 0,871·x + 31,1 | 253 | 1,7 |
| 10 | −0,11° | 0,9 px | 0,825·x + 42,8 | 253 | 2,6 |
| 50 | −0,29° | 0,7 px | 0,960·x + 9,1 | 253 | 1,5 |
| 150 | +0,67° | 1,0 px | 0,912·x + 7,5 | 240 | 4,0 |
| 250 | +0,55° | 1,0 px | 0,919·x − 0,0 | 234 | 5,0 |

Đọc bảng:
- **Các phép biến đổi ở mức 3:** xoay quanh tâm trang, làm mờ Gauss, đổi độ sáng và tương phản, cộng nhiễu hạt, rồi nén JPEG chất lượng 88.
- **Tham số được bốc ngẫu nhiên theo từng trang**, trong khoảng:
  - xoay khoảng ±1,5°;
  - σ Gauss 0,7–1,0 px ở 115 dpi;
  - hệ số tương phản 0,82–1,01, độ dịch sáng −16 đến +43;
  - nhiễu hạt σ 1,5–5,0 mức xám (thang 0–255; con số đã gồm sai số nén JPEG).
- Ở bản này không có đốm muối tiêu, không có viền tối và không ngả màu.

Số liệu gốc: `plans/reports/tham-so-nhieu/khop-cap-10-2023.txt`.

## C. Đặc trưng ảnh theo từng mức (đo không bản gốc)

Lấy tối đa 6 trang rải đều mỗi tệp, tổng 93 trang. Mỗi ô ghi trung vị, trong ngoặc là [nhỏ nhất – lớn nhất].

| Mức | Tệp / trang | Góc nghiêng | σ mờ quy đổi | Sáng giấy | Sáng mực | Chiếu sáng không đều | Nhiễu hạt σ | Đốm ở lề / trang | Quầng sáng quanh chữ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 5 / 26 | 0,55° [0–3,0] | 0,98 [0,47–1,32] | 248 [221–253] | 41 [10–151] | 0,2 [0,1–1,0] | 2,6 [1,3–4,6] | 11 [3–64] | 0% |
| 2 | 3 / 13 | 0,50° [0–2,0] | 0,96 [0,64–1,83] | 250 [232–253] | 25 [0–94] | 0,3 [0,1–5,1] | 2,4 [1,3–4,2] | 17 [3–777] | 0% |
| 3 | 3 / 18 | 0,43° [0–1,65] | 0,97 [0,51–1,21] | 243 [222–252] | 83 [33–104] | 0,2 [0,1–0,6] | 3,1 [1,5–5,2] | 1,5 [0–24] | 0% [0–0,5] |
| 4 | 4 / 18 | 0,00° [0–2,1] | 0,81 [0,77–1,20] | 255 [243–255] | 43 [22–87] | 0,15 [0,1–1,2] | 0,4 [0,3–5,1] | 11 [0–51] | 0% |
| 5 | 4 / 18 | 0,00° [0–0] | không tin được* | 223 [223–232] | 61 [32–204] | **40** [21–41] | 0,4 [0,3–0,7] | 7 [0–66] | **5,2%** [0–14,4] |

Định nghĩa từng chỉ số:
- **σ mờ quy đổi:** độ dốc cạnh chữ, quy ra σ Gauss theo bảng hiệu chuẩn. Bảng này lập bằng cách làm mờ bản sạch Thông tư 10/2023 với σ đã biết rồi lưu JPEG chất lượng 88.
- **Chiếu sáng không đều:** chênh lệch độ sáng nền giữa vùng sáng nhất và tối nhất của trang, tính bằng mức xám.
- **Nhiễu hạt σ:** độ lệch chuẩn phần dư sau lọc trung vị 5×5, đo trên vùng giấy trống.
- **Đốm ở lề:** số chấm tối nhỏ (≤ 30 px) nằm trọn trong dải lề 7%.
- **Quầng sáng:** tỉ lệ điểm ảnh sát nét chữ mà sáng hơn giấy ít nhất 12 mức. Đây là dấu hiệu tăng nét quá tay.

\* Ở mức 5, nét chữ có quầng sáng do tăng nét. Cách ước σ dựa trên độ dốc cạnh chữ không đúng với kiểu cạnh này, nên không dùng con số σ của mức 5.

Số liệu gốc từng trang: `plans/reports/tham-so-nhieu/do-tung-trang.csv`. Tóm tắt: `tom-tat-theo-muc.json`.

## D. Mô tả từng mức (nhìn ảnh 1:1)

Hình: `plans/reports/tham-so-nhieu/vung-chu-5-muc.png`, mỗi mức một vùng chữ, phóng 2 lần.

| Mức | Thấy trên ảnh |
| --- | --- |
| 1 | Mờ nhẹ, hạt mịn, nghiêng nhẹ ở một số trang |
| 2 | Như mức 1, thêm vài dòng mực nhạt |
| 3 | Mờ và hạt rõ hơn, nền xám, độ sáng đổi theo trang (xem mục B) |
| 4 | **Méo hình học**: dòng chữ cong vênh, chữ lệch khỏi đường kẻ. Nền trắng tuyệt đối, gần như không có hạt |
| 5 | **Kiểu bản photocopy**: nét chữ đậm, lấm tấm, có quầng sáng. Nền loang sáng tối theo một hướng (chênh khoảng 40 mức xám). Có đốm bụi. Không nghiêng |

## E. Hạn chế khi diễn giải

1. **Các mức không phải một thang tăng dần của cùng một loại nhiễu.** Mỗi mức dùng một tổ hợp phép biến đổi khác nhau. Mức 4 và 5 thậm chí ít hạt hơn mức 1–3. Vì vậy không nên đọc bảng CER theo mức như quan hệ "nhiễu càng mạnh, lỗi càng nhiều". Bài báo cũng đã ghi rằng đây không phải thí nghiệm có kiểm soát.
2. **Bảng C lẫn chất lượng của văn bản nguồn.** Mỗi mức gồm những văn bản khác nhau. Một số văn bản nguồn vốn đã là bản quét, ví dụ tên tệp `08_2023_TT_BXD_0001_20231013035339331330` là kiểu tên do máy quét đặt. Chỉ mục B tách được phần do biến đổi gây ra.
3. **Tham số là ước lượng, không phải tham số gốc.** Cách duy nhất để có con số gốc là tìm lại script đã sinh các tệp này. Thời điểm sinh là 05–06/06/2026.

## F. Đoạn đề xuất đưa vào báo cáo (thay câu "tạo bằng MuPDF")

> Bộ "văn bản nhiễu" gồm 19 tệp được tạo bằng phần mềm từ văn bản gốc, không phải quét lại trên giấy. Mỗi trang được vẽ thành ảnh bằng thư viện PyMuPDF (MuPDF 1.27.2) ở hệ số phóng 1,6 (115 dpi) hoặc 2,0 (144 dpi), qua các phép biến đổi ảnh, rồi lưu lại dưới dạng JPEG chất lượng 88 hoặc PNG, mỗi trang một ảnh, không có lớp chữ. Script sinh dữ liệu không được lưu lại, nên tham số được đo ngược từ tệp đầu ra (`training/do_tham_so_nhieu.py`, `training/khop_cap_nhieu_10_2023.py`).
>
> Trên văn bản duy nhất có cả bản gốc lẫn bản nhiễu (Thông tư 10/2023/TT-BLĐTBXH, mức 3), các phép biến đổi khớp được gồm: xoay quanh tâm trang trong khoảng ±1,5°, làm mờ Gauss σ = 0,7–1,0 px, đổi độ tương phản (hệ số 0,82–1,01) và độ sáng (−16 đến +43 mức xám), cộng nhiễu hạt σ = 1,5–5,0 mức xám. Tham số được chọn ngẫu nhiên theo từng trang.
>
> Các mức khác mang những kiểu suy giảm khác nhau, quan sát được trên ảnh:
> - mức 1–2: mờ nhẹ, hạt mịn, mực nhạt;
> - mức 4: méo hình học khiến dòng chữ cong vênh;
> - mức 5: nét chữ đậm có quầng sáng do tăng nét, nền chiếu sáng không đều (chênh khoảng 40 mức xám), đốm bụi.
>
> Do đó, nhãn mức không phải một thang cường độ đơn điệu, và kết quả theo mức chỉ có ý nghĩa mô tả.
