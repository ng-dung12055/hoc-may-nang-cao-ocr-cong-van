# Xuất bảng bài báo từ JSON thật

Một lệnh từ gốc repo, **sau khi có cả hai JSON kết quả thật**:

```powershell
python scripts/xuat_bang_latex.py
```

Script đọc schema `independent-ocr-v1` của `training/danh_gia_test.py` và
JSON của công cụ metadata hiện có, yêu cầu ít nhất 10 văn bản OCR/50 văn
bản metadata, cùng tập và mẫu số giữa hai mô hình. Xuất ba bảng vào
`output/manuscript/independent_benchmark_tables.tex`, dùng lệnh và kiểu
bảng của Springer `sn-jnl`. Mỗi chỉ số là phần trăm tính từ tỷ lệ trong JSON.
95% CI chỉ có cho chỉ số dòng; CI trang chưa đo ghi `\chk{--}`. Không tự
điền kết quả khi thiếu dữ liệu. Giữ chú thích trường người ký chưa hỗ trợ.

Nếu chưa có JSON, script dừng và **không tạo bảng hoặc sửa bài báo**.
Sau khi kiểm tra các bảng, chèn bằng `\input{independent_benchmark_tables}`
vào đúng các mục liên quan của bản hiện tại; không đổi template và phải
cập nhật Abstract, Methods, Discussion, Limitations, Conclusion cho khớp
phạm vi thực nghiệm thật. Không thực hiện bước này với JSON kiểm thử giả.

Mô hình tinh chỉnh trong JSON có thể là `finetuned_run2` (checkpoint lịch sử)
hoặc `clean_retrained` (mẻ huấn luyện lại mới). Bảng ghi tương ứng “Run 2” hoặc
“Clean retraining”; không đổi tên mô hình mới thành lần 2 cũ.
