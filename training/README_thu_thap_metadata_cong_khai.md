# Bổ sung PDF và metadata từ cổng chính thức

```powershell
& 'training/.venv/Scripts/python.exe' training/thu_thap_metadata_cong_khai.py
```

Tải các bảng văn bản của sáu cổng chính thức Quảng Ngãi, tối đa 60 PDF chính,
không chọn theo độ đúng của OCR. Mặc định tối đa 15 văn bản/cổng để tránh dồn
gần hết mẫu vào một cơ quan; `--so-moi-nguon` điều chỉnh trước khi chốt tập.
Có thể lặp `--nguon URL` để chỉ định nguồn khác.
Giới hạn tải 15 MiB/tệp và 1–20 trang; bỏ mục/phụ lục danh sách và tài khoản theo
quy tắc lưu trong manifest. Ghi lỗi tải, không thay URL lỗi bằng dữ liệu tự tạo.

Đích `data/metadata_ung_vien_cong_khai/` có PDF thật, hash, snapshot trang nguồn,
metadata portal, ảnh trang đầu/cuối và CSV `nhan_portal_CHUA_XAC_NHAN.csv`.
Tên `ban_quet.pdf` không xác nhận tệp thực sự là scan: xem lớp chữ và ảnh nguồn
để phân biệt scan, PDF số và ảnh chụp khi gán nhóm. Không tự gán mức suy giảm.

Đây là **ứng viên**, chưa phải nhãn gold. Trích yếu/loại/người ký trên portal có
thể khác PDF hoặc bị thiếu. Phải soát từng trường trên PDF và theo hướng dẫn
gán nhãn trước khi dùng. Lớp chữ PDF được lưu để đối chiếu, không đưa vào thư mục
OCR để giả dự đoán. Không ghi đè CSV nhãn chính thức, không tạo chỉ số F1.

Cần kiểm tra trùng lặp và chốt danh sách trước benchmark. Nếu chạy lại, công cụ
dùng tệp PDF đã tải, nhưng lấy snapshot mới của portal; manifest lần này không
thay thế việc giữ hồ sơ phiên bản của lần đã đóng băng.
