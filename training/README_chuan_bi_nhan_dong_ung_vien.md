# Cắt dòng bằng OCR thật từ bản soát 11 văn bản

Chạy từ gốc repo bằng một lệnh:

```powershell
& 'training/.venv/Scripts/python.exe' training/chuan_bi_nhan_dong_ung_vien.py
```

Đọc 40 trang từ bản soát đã nhập của người dùng. Dùng service PaddleOCR + VietOCR
nền thật, detector 960, margin 0.12, beam search; nhận dạng CPU để không tranh VRAM
với mẻ train. Cache mỗi trang kiểm hash PDF/ảnh/nhãn/model/code. Chạy lại sau khi
bị ngắt tiếp tục từ cache khớp, không sửa corpus/model/nhãn nguồn.

Đầu ra riêng tại `data/test_ung_vien/nhan_dong_ung_vien/`: ảnh trang, OCR JSON có
khung, crop dòng, `nhan_dong_NHAP.tsv`, `soat_nhan.html` và `tien_do.json`.
Mọi dòng đều còn cờ cần soát, kể cả khi OCR giống bản chuẩn. Không bỏ dòng khó,
không chấm CER/WER từ nhãn căn mốc tự động. Nhãn theo phạm vi còn thiếu con dấu/nét
ký; phải chốt phạm vi trước phép đo. Trang không phát hiện khung vẫn được ghi nhận.

`--so-trang 1` chỉ thử một trang, báo trạng thái partial. Không dùng mẻ partial
như tập test hoàn chỉnh. Không tạo `dong_bang.json`, không ghi kết quả benchmark
hoặc ghi đè `data/test_doc_lap/nhan_dong.tsv`. Khi soát xong cần nhập nhãn đã xác
nhận vào cấu trúc test chính thức và kiểm tra điều kiện bằng công cụ đánh giá.
