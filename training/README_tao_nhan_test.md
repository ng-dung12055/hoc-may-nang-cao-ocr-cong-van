# Tạo và soát nhãn dòng tập kiểm tra độc lập

Sau khi thêm văn bản theo `README_kiem_tra_trung_lap.md` và chạy báo cáo trùng lặp, khởi động OCR service với checkpoint/cấu hình cố định. Từ gốc repo, chạy **một lệnh**:

```powershell
python training/tao_nhan_test.py --dich-vu http://127.0.0.1:8020
```

Cần `pymupdf` cho PDF, `opencv-python` và `numpy` để cắt ảnh dòng. Công cụ dùng `/ocr?debug=1` và logic căn mốc của `gom_dong_that.py`, lưu cache OCR, tạo `data/test_doc_lap/nhan_dong.tsv` gồm `anh_dong`, `nhan`, `co_can_soat`, cùng `soat_nhan.html` chứa **toàn bộ** ảnh dòng và `trang_can_soat.tsv` cho trang không có khung OCR. Dòng lệch >40%, không căn được hoặc bị bộ lọc hình học từ chối vẫn được giữ với cờ `1` và nhãn rỗng khi cần. Cờ `0` chỉ là ít nghi vấn hơn, **không phải đã được xác nhận**.

Hai người nên soát **mọi dòng** trong HTML so với bản scan và `ban_chuan.txt`; sửa cột `nhan` ở TSV, không xóa các dòng khó. Sau khi sửa/kiểm tra, đặt cờ 0. TSV là bản nháp, không đưa trực tiếp vào tính CER khi còn cờ hoặc nhãn rỗng. Chạy lại mặc định không ghi đè TSV đã sửa; `--ghi-de` mới cho phép chủ ý làm lại. Giữ nguyên dữ liệu, mô hình và luật trích xuất sau khi mở kết quả tập test.

Để đo CER **mức trang** hợp lệ, còn cần bản chuẩn đã soát riêng cho từng trang ở `<ma_van_ban>/ban_chuan_trang/trang_0001.txt`, `trang_0002.txt`, v.v. Bản `ban_chuan.txt` toàn văn và ảnh dòng do detector cắt không cho biết chắc ranh giới trang hoặc những dòng detector bỏ sót. Không suy ra chỉ số mức trang từ `nhan_dong.tsv`; làm vậy sẽ bỏ mất lỗi phát hiện vùng chữ.
