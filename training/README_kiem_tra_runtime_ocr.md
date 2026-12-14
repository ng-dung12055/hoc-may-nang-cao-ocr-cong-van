# Kiểm tra môi trường OCR thật

Sau khi cài môi trường riêng ở `training/.venv`, chạy một lệnh từ gốc repo:

```powershell
& 'training/.venv/Scripts/python.exe' training/kiem_tra_runtime_ocr.py
```

Dùng trọng số nền tải từ URL trong cấu hình chính thức đang được repo sử dụng;
`training/du_lieu/trong_so_nen/vgg_transformer.nguon.json` lưu nguồn/ngày tải/hash.
Tệp này **không phải** checkpoint lần tinh chỉnh thứ hai.

Script nhập thẳng OCR service của repo (PaddleOCR detector và VietOCR), tạo ảnh
riêng có câu “Kiểm tra môi trường OCR”, và gọi đúng hàm xử lý trang. Không mở
tập kiểm tra, không điều chỉnh luật hay mô hình theo kết quả trên tập đó.
Lần đầu service có thể tải các trọng số phụ trợ của PaddleOCR/torchvision.

JSON ở `output/runtime_ocr/kiem_tra_runtime.json` ghi dự đoán thật, phiên bản,
cấu hình, hash trọng số/ảnh/mã nguồn; `requirements_thuc_te.txt` lưu môi trường.
Không tính CER/WER/F1, không đưa ảnh thử này vào bài báo hoặc gọi là benchmark.
Nếu thiếu phụ thuộc/trọng số hoặc service lỗi, script dừng, không ghi kết quả giả.

Môi trường được chuẩn bị theo `services/ocr-service/Dockerfile`:
Python 3.10, torch 2.3.1 CPU, torchvision 0.18.1, và nguyên `requirements.txt`.
Phiên bản Python patch/các phụ thuộc gián tiếp được ghi trong hồ sơ thực tế.
Không thay Python/thư viện toàn máy. Môi trường Windows để chuẩn bị/kiểm tra;
không tự coi số đo trên nó giống máy chủ Linux đang triển khai.
