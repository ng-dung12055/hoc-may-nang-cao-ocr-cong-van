# Kiểm tra trùng lặp tập độc lập

Đặt mỗi văn bản mới trong `data/test_doc_lap/<ma_van_ban>/` với `ban_chuan.txt`, `thong_tin.json` và **một trong hai**: `ban_quet.pdf` hoặc `anh_*.jpg`. `thong_tin.json` cần đủ các khóa sau:

```json
{
  "ma_van_ban": "MA_VAN_BAN",
  "co_quan_ban_hanh": "Tên cơ quan",
  "loai_van_ban": "Công văn",
  "nguon": "https://dia-chi-ban-chu-chinh-thuc.example/",
  "muc_suy_giam": 0,
  "cach_thu_nhan": "scan",
  "ghi_chu": ""
}
```

`muc_suy_giam` là số nguyên 0–5; `cach_thu_nhan` là `scan` hoặc `ảnh chụp`. Thay URL mẫu bằng nguồn bản chữ chính thức thật và giữ mã trùng tên thư mục. Không sử dụng lại năm văn bản phát triển.

Chạy từ gốc repo bằng **một lệnh**:

```powershell
python training/kiem_tra_trung_lap.py
```

Script đối chiếu mỗi dòng bản chuẩn với toàn bộ TXT ở `data/OCR` (bao gồm 30 cặp scan), `training/du_lieu/corpus.txt` và riêng năm văn bản phát triển trong `training/chia_tap.py`. Dòng trùng khi văn bản chuẩn hóa NFKC/không phân biệt hoa thường/khoảng trắng khớp hẳn, Jaccard 8-gram ký tự ≥ 0,8, hoặc độ phủ 8-gram của chuỗi ngắn hơn ≥ 0,8 (để phát hiện một dòng nằm trong đoạn corpus dài). So khớp gần đúng đòi hỏi mỗi chuỗi có ít nhất 8 gram. Báo tỷ lệ **số dòng trùng / số dòng không rỗng** và cảnh báo nếu vượt 5%; không tự loại văn bản. Báo cáo JSON ở `data/test_doc_lap/bao_cao_trung_lap.json`. Nếu thiếu bất kỳ nguồn đối chiếu bắt buộc nào, script dừng, không báo nhầm là “không trùng”.

Sau khi xử lý cảnh báo trùng lặp, đóng băng danh sách văn bản và không dùng tập này để chọn checkpoint, điều chỉnh OCR hay luật trích xuất.
