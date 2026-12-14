# Tạo gói soát tay bản quét ứng viên

Sau khi đã có OCR nháp và chạy `kiem_tra_ung_vien_scan.py`, từ gốc repo chạy:

```powershell
python training/tao_trang_soat_ung_vien.py
```

Cần `pymupdf` và `Pillow`. Lệnh tạo `soat_tay.html` với ảnh quét và OCR nháp cạnh
nhau, cùng `output/scan_doc_lap_<so_van_ban>_ung_vien_CHUA_SOAT.zip`. Chỉ các mã trong
`danh_sach_uu_tien.json` được đóng gói; tài liệu 116 của Sở Văn hóa Quảng Ngãi
bị loại vì PDF chứa trang của một đơn vị khác với thông tin cá nhân. Script không
chỉnh PDF nguồn, không sửa OCR nháp và không tự gắn nhãn vàng.
Nếu đã chạy `node training/tao_ban_nhap_2x.mjs`, HTML hiện thêm bản OCR 2x
trong mục mở rộng để đối chiếu; vùng sửa vẫn giữ bản nháp gốc cho người soát.

Trong HTML, soát hết từng trang rồi tải bản chuẩn. Lưu/nạp tiến độ bằng JSON
để không mất phần sửa khi đóng trình duyệt. Hai người nên soát độc lập,
đối chiếu lại các bất đồng và lưu người/ngày soát. Sau đó điền
`data/test_doc_lap/<ma_van_ban>/thong_tin.json`, chạy
`training/kiem_tra_trung_lap.py`, rồi mới chạy OCR và đánh giá trên tập khóa.
