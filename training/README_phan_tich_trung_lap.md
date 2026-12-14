# Truy nguồn từng dòng trùng

Chạy một lệnh từ gốc repo:

```powershell
python training/phan_tich_trung_lap.py
```

Đọc nhãn trang đã soát theo phạm vi tại `data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi/`,
70 TXT trong `data/OCR`, TXT của các cặp scan ghép được, corpus hiện có và năm văn bản phát triển.
Không dùng kết quả OCR để tạo nhãn. Không sửa nguồn hoặc loại bất kỳ dòng nào.

Kết quả tại `output/phan_tich_trung_lap/`: JSON truy nguồn và hash, bảng Markdown,
HTML có bộ lọc dấu hiệu để xem dòng nhãn cạnh dòng cũ. JSON lưu ba chuỗi khớp đầu,
số lượng tất cả chuỗi khớp, và tất cả vị trí của các chuỗi đã lưu.
Mỗi chuỗi khớp được lưu có thêm đoạn chữ liên tiếp dài nhất (SequenceMatcher,
`autojunk=False`) và cờ cả dòng test nằm nguyên trong chuỗi nguồn. Đây là
thông tin giải thích: phủ tập 8-gram có thể do gram nằm rải rác trong đoạn dài,
không tương đương sao chép cả dòng. Không đổi ngưỡng/cờ của bộ lọc.

Tái sử dụng nguyên `BoLocDong`, `chuan_hoa_dong`, `gram`, `nguon_phat_trien` và
`cap_pdf_txt`. Mỗi dòng đều kiểm tra rằng kết quả có/không trùng giống bộ lọc cũ.
Giữ ngưỡng cảnh báo >5% và ngưỡng 8-gram 0.8. Nhóm exact dài từ 60 ký tự chỉ
để đọc mức độ chồng lấp, không tạo một tiêu chí chọn test mới.

Dấu hiệu thể thức, viện dẫn và chuỗi ngắn là gợi ý tự động, **chưa phải** xác nhận
trùng lặp vô hại. Không dùng gợi ý này để gọi test sạch hay xóa dòng khó.
Corpus trên máy chưa chứng minh toàn bộ lịch sử huấn luyện của checkpoint vắng mặt.

Kiểm tra giữ nguyên phép so và truy nguồn bằng một lệnh:

```powershell
python -m unittest discover -s training/tests -p test_phan_tich_trung_lap.py
```
