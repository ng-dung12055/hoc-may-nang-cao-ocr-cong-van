# Hướng dẫn tái lập

Có hai mức. Mức 1 tính lại mọi bảng và hình từ dự đoán đã lưu. Mức 2 chạy lại mô hình trên ảnh.

## Mức 1: tính lại bảng và hình (khoảng 5 phút, không cần GPU)

Cần Python 3.12 với `numpy`, `matplotlib`, `openpyxl`, và Node.js. Đã chạy với numpy 2.4.4, matplotlib 3.10.8.

```bash
cd experiments_report/10_Evidence/ma_nguon
python 01_trung_lap.py            # 02_Data_Leakage   (cần repo nằm cạnh thư mục báo cáo)
python 02_vietocr.py              # 03_VietOCR, 06, 07
node   03_sua_tu_dong.mjs         # áp bộ soát chính tả lên đầu ra OCR
python 04_end_to_end.py           # 05_End_to_End, 07
node   05_loai_loi_chinh_ta.mjs   # 04_Spelling_Correction
python 08_du_lieu.py              # 01_Dataset, bảng SHA-256
python 09_nguyen_nhan_54_dong.py  # 06_Error_Analysis
python 10_phan_tich_chay_lai.py --chinhta
python 11_vi_du_dien_hinh.py
python 07_ve_hinh.py              # 08_Figures
python 12_bang_excel_va_goi_cuoi.py  # 09_Tables, 11_Final_Report, chạy sau cùng
```

Trên Windows, thêm `-X utf8` sau `python` nếu màn hình báo lỗi mã hoá.

## Mức 2: chạy lại mô hình (khoảng 2,5 giờ trên GTX 1650 4 GB)

Trọng số không nằm trong git vì quá lớn. Cần Python 3.10, PyTorch 2.3.1+cu121, VietOCR 0.3.13, PaddleOCR 2.7.3, PaddlePaddle 2.6.2, EasyOCR 1.7.2, và hai tệp trọng số có SHA-256 đúng như [sha256.csv](10_Evidence/sha256.csv). `A` là thư mục làm việc trống, nên đặt ngoài repo.

| Bước | Lệnh | Việc |
|---|---|---|
| 1 | `python 06a_tai_pdf_tap_A.py A` | Tải 12 PDF, đối chiếu SHA-256 với danh mục đã khoá |
| 2 | `python 06b_quet_trang.py A` | Tìm khung chữ 60 trang (~55 giây mỗi trang) |
| 3 | `python 06c_ghep_dong.py A` | Ghép khung với nhãn đã lưu; đúng thì ra 1.814/1.816 |
| 4 | `python 06d_chay_vietocr.py A tai_lap` | Nền và lần 2. Đúng thì ra khoảng 0,449% và 0,077% |
| 5 | `python 06d_chay_vietocr.py A <bộ>` | `<bộ>` là `le`, `beam`, `dai`, `nhieu` |
| 6 | `python 06g_xuat_anh.py A` | Xuất ảnh từng dòng ra `A/anh` |
| 6b | `node 06e_tesseract.mjs <repo> A/anh A/dong.json A/kq/tesseract.json <thư mục chứa vie.traineddata.gz>` | Tesseract 5 |
| 6c | `python 06f_easyocr.py A A/anh` | EasyOCR |
| 7 | Chép `A/kq` và `A/dong.json` vào `10_Evidence/chay_lai/` rồi làm lại Mức 1 | |

## Sai khác được chấp nhận

Chạy trên GPU khác sẽ lệch vài dòng do phép tính dấu phẩy động. Lần chạy lại này lệch 3 dòng với mô hình lần 2 và 32 dòng với mô hình nền, trên 1.814 dòng. Lệch nhiều hơn khoảng 2% số dòng là có vấn đề, nên kiểm SHA-256 của trọng số trước.

Chuỗi ngẫu nhiên: bootstrap và chọn mẫu 600 dòng đều dùng hạt giống 2026, nên phải ra đúng từng chữ số.

## Không tái lập được

- **Tinh chỉnh lần 1**: mất trọng số.
- **Huấn luyện lần 2 đúng từng bit**: hạt giống không được ghi. Chạy lại với cùng cấu hình sẽ cho trọng số khác.
- **CER mức trang 2,89% / 0,61%**: dự đoán từng trang không còn lưu.
