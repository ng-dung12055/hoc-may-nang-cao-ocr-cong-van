# Lọc dòng tập độc lập khỏi corpus

Hai lệnh tạo corpus hiện có nhận thêm `--loai-tru`; tùy chọn này **chuẩn bị khả năng tạo corpus sạch**, không tự huấn luyện lại:

```powershell
python training/bo_du_lieu_chuan.py corpus --loai-tru data/test_doc_lap --ra training/du_lieu/corpus-sach.txt
```

Hoặc:

```powershell
python training/gom_corpus.py --thu-muc data/OCR --loai-tru data/test_doc_lap --ra training/du_lieu/corpus-sach.txt
```

Nguồn loại trừ có thể là thư mục chứa `*/ban_chuan.txt` hoặc một TXT, lặp `--loai-tru` để thêm nguồn. Khi dùng tùy chọn, công cụ **luôn thêm năm TXT phát triển** trong `data/OCR` và báo lỗi nếu thiếu bất kỳ bản nào. Nó bỏ từng dòng trùng chính xác, có Jaccard 8-gram ≥ 0,8 hoặc độ phủ 8-gram của chuỗi ngắn hơn ≥ 0,8 sau chuẩn hóa NFKC, giữ dấu tiếng Việt; log số dòng bị loại. So khớp gần đúng cần ít nhất 8 gram ở mỗi chuỗi; dòng ngắn hơn chỉ so khớp chính xác. Nên xuất ra đường dẫn mới như ví dụ để giữ corpus cũ và có thể truy vết.

Không chạy lệnh huấn luyện lại nếu chưa có xác nhận riêng cho Giai đoạn 4. Không dùng kết quả trên tập kiểm tra độc lập để sửa quy tắc lọc hay chọn mô hình.
