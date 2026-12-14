# Trang soát nhãn theo trường

Tạo trang bằng một lệnh từ gốc repo:

```powershell
& 'training/.venv/Scripts/python.exe' training/soat_metadata.py tao
```

Mở `data/metadata_nhan/soat_metadata.html`. Trang có bản nháp 11 văn bản đã soát
chữ và thêm các PDF công khai đã tải nếu CSV portal đã sẵn sàng. Đối chiếu mọi
trường với PDF gốc, kể cả ô trống; chọn mức suy giảm/cách thu nhận, điền người
gán nhãn và đánh dấu từng bản sau khi soát. Chỉnh một trường hủy dấu đã soát của
bản đó. Dữ liệu lưu trong localStorage; nút tải JSON là cách bàn giao chắc chắn.

Với PDF số, quy ước nhóm `scan` gộp đầu vào PDF; ghi rõ “PDF số” trong ghi chú
để không mô tả bộ dữ liệu là toàn bộ scan thật. Thang 0–5 hiện mang tính thứ bậc
chủ quan; nên chốt tiêu chí gán nhóm và giữ cùng quy ước giữa người gán nhãn.
Các trường trên portal chưa được xem là đáp án, không tự xác nhận loại/cơ quan
hoặc người ký vắng mặt chỉ vì portal không có dữ liệu.

Nhập JSON tải về vào một thư mục phiên bản mới:

```powershell
& 'training/.venv/Scripts/python.exe' training/soat_metadata.py nhap 'C:/Users/nguoi-dung/Downloads/nhan_metadata_soat.json' --ra data/metadata_nhan/phien_ban_01
```

Kiểm hash nguồn, mã trùng/lạ, ngày hợp lệ, người gán nhãn, cờ xác nhận và phân
nhóm. Không ghi đè CSV chính thức hoặc phiên bản cũ. Nhập dưới 50 bản được nhưng
hồ sơ ghi rõ chưa đủ benchmark. Sau khi đủ 50 bản và OCR thật:

```powershell
node scripts/danh_gia_metadata.mjs --nhan data/metadata_nhan/phien_ban_01/nhan_truong.csv --phan-nhom data/metadata_nhan/phien_ban_01/phan_nhom.csv
```

Không dùng PDF text layer làm OCR. Muốn hai người gán nhãn độc lập, tạo trang
riêng từ cùng nguồn trước khi xem nhãn của người kia và giữ hai JSON/CSV riêng.
