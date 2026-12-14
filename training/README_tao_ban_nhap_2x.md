# OCR nháp 2x để hỗ trợ soát bản quét

Sau khi chạy `python training/tao_trang_soat_ung_vien.py` để tạo ảnh xem 2x,
chạy từ gốc repo:

```powershell
node training/tao_ban_nhap_2x.mjs
```

Cần `tesseract.js` trong `node_modules`. Script đọc danh sách ưu tiên và ảnh
`anh_soat/`, lưu `ban_nhap_tesseract_2x_CHUA_SOAT.json/.txt` riêng cho từng PDF.
Nó không ghi đè bản OCR nháp ban đầu; lần chạy sau dùng cache có kiểm SHA-256.
Chỉ dùng `--ghi-de` khi chủ ý làm lại cache. Bản 07/2013 đã có OCR 2x nên được
bỏ qua.

Hai bản OCR có thể cùng sai. Chúng chỉ là tài liệu hỗ trợ soát từng
trang, không phải nhãn chuẩn; không dùng chênh lệch độ tin cậy Tesseract để
chọn checkpoint VietOCR hay báo CER/WER.
