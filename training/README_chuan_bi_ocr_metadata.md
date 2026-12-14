# Tự chạy OCR metadata khi checkpoint sạch hoàn tất

Sau khi tạo trang soát và chốt danh sách PDF ứng viên:

```powershell
& 'training/.venv/Scripts/python.exe' training/chuan_bi_ocr_metadata.py
```

Chờ tối đa 48 giờ để có checkpoint sạch đủ 12.000 bước, đúng hash/vai trò; mẻ
train lỗi thì dừng và ghi nguyên nhân. Không chạy model dở hoặc gọi model mới
là lần 2 lịch sử. Không mở predictions cho người gán nhãn trong trang soát.

Sau khi có checkpoint, chạy service thật CPU, detector 960, margin .12, beam
search trên **mọi trang** PDF trong manifest `nguon_trang_soat.json`. Lưu cache
JSON từng trang có hash và ghép trường `text` thật thành TXT từng văn bản trong
`data/metadata_nhan/ocr_huan_luyen_sach/`. Không lấy lớp chữ PDF để giả OCR.
Giữ nguyên nguồn; manifest hoặc ảnh/PDF đổi thì dừng. Có cache để chạy tiếp sau
khi bị ngắt. Không chạy mẻ trùng, không ghi đè TXT khác nội dung.

Tiến độ là `ocr_huan_luyen_sach/tien_do.json`. Mẻ này chỉ tạo đầu ra OCR, không
tính F1 hoặc xác nhận nhãn field gold. Khi đủ >=50 nhãn thực sự đã soát:

```powershell
node scripts/danh_gia_metadata.mjs --nhan data/metadata_nhan/phien_ban_01/nhan_truong.csv --phan-nhom data/metadata_nhan/phien_ban_01/phan_nhom.csv --ocr data/metadata_nhan/ocr_huan_luyen_sach
```

Giữ máy hoạt động; không đảm bảo tiến trình tiếp tục sau khi tắt máy. Nguồn và
luật trích xuất không được chỉnh sau khi xem kết quả rồi đo lại cùng tập.
