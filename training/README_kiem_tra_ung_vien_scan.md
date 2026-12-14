# Sàng lọc các bản quét ứng viên

Chạy từ gốc repo:

```powershell
python training/kiem_tra_ung_vien_scan.py
```

Script đọc `data/test_ung_vien/scan_that/danh_sach_uu_tien.json`, PDF nguồn và
`ban_nhap_tesseract_CHUA_SOAT.json` (hoặc bản đã xoay). Nó xác minh SHA-256 của
PDF, so dấu vân tay với PDF cũ trong `data/OCR/`, rồi so từng dòng OCR **nháp**
với 70 TXT, corpus tổng hợp và 5 văn bản phát triển. Kết quả nằm ở
`data/test_ung_vien/scan_that/bao_cao_trung_lap_so_bo.json`, gồm cả trang,
nội dung và kiểu khớp của từng dòng cần soát.

Đây chỉ là bước sàng lọc: OCR nháp có thể bỏ sót chữ, còn câu thể thức pháp lý
chung có thể gây cảnh báo giả. Không dùng báo cáo này làm bằng chứng tập test
độc lập hoặc tính CER. Sau khi có `ban_chuan.txt` đã soát cho từng văn bản,
chạy `python training/kiem_tra_trung_lap.py` trên `data/test_doc_lap/`.
