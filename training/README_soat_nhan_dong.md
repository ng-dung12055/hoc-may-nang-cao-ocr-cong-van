# Sửa nhãn dòng ngay trong HTML

Sau khi mẻ crop dòng hoàn tất (hoặc chỉ xem một snapshot partial), chạy:

```powershell
& 'training/.venv/Scripts/python.exe' training/soat_nhan_dong.py tao
```

Mở `data/test_ung_vien/nhan_dong_ung_vien/soat_dong.html`. Đối chiếu mọi nhãn với
ảnh crop, sửa chữ và đánh dấu từng dòng. Nhãn rỗng không được xác nhận; không có
nút xóa dòng khó. Điền người soát rồi tải `nhan_dong_soat.json`. Dữ liệu trình
duyệt được lưu theo hash phiên bản; tải JSON để tránh mất khi xóa localStorage.

Nhập kết quả vào TSV phiên bản mới:

```powershell
& 'training/.venv/Scripts/python.exe' training/soat_nhan_dong.py nhap --tep 'C:/Users/nguoi-dung/Downloads/nhan_dong_soat.json' --ra data/test_ung_vien/nhan_dong_ung_vien/nhan_dong_SOAT_01.tsv
```

Giữ đủ dòng, kiểm hash ảnh/TSV và mã phiên bản; không ghi đè TSV nguồn. Nhập
partial giữ cờ 1 cho dòng chưa soát. Không tự tạo hồ sơ đóng băng hoặc chỉ số
CER. Mẻ partial không phải tập test đầy đủ. Cần chốt nhãn toàn trang/phạm vi
vùng bỏ qua và rà soát trùng lặp trước khi chuyển sang đánh giá.
