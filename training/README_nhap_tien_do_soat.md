# Nhập tiến độ soát trang

Chạy từ gốc repo bằng một lệnh:

```powershell
python training/nhap_tien_do_soat.py --tien-do "C:\Users\nguoi-dung\Downloads\tien_do_soat.json" --kiem-tra-trung-lap
```

Script xác minh định dạng, danh sách văn bản/trang, chữ không rỗng, cờ xác nhận
và SHA-256 của PDF so với tiến độ, bản AI và hồ sơ nguồn. Sau đó lưu nguyên
file đầu vào vào `data/test_ung_vien/scan_that/soat_nguoi/<12 ký tự SHA-256>/`.
File có nội dung mới tạo thư mục mới; chạy lại đúng file chỉ tạo lại cùng bản
xuất. Thư mục dữ liệu được bỏ qua bởi Git theo cấu hình hiện có.

Mỗi văn bản có bản chữ gộp và bản chữ từng trang **CHUA_DONG_BANG**. Script
giữ nguyên chữ và ngoặc vuông, không tự sửa nội dung hay coi các đoạn mới điền
là đã xác minh. `bao_cao_nhap.json` giữ cả ghi chú AI trước soát, dòng từng
chưa đọc chắc và danh sách đoạn còn ngoặc vuông. `BAO_CAO_NHAP.md` là tóm tắt.

Tùy chọn `--kiem-tra-trung-lap` dùng lại thuật toán của
`kiem_tra_trung_lap.py`, đối chiếu bản chữ mới với TXT cũ, corpus và năm văn
bản phát triển. Kết quả ở `bao_cao_trung_lap_ban_soat.json`; chưa phải xác nhận
tập độc lập vì phạm vi nhãn chưa đóng băng. Không tự loại văn bản và không
sửa corpus, mô hình, bộ trích xuất, bản nháp, HTML hoặc kết quả đo cũ.

Trước bước đánh giá cần xử lý nguồn chữ bị dấu che/bị cắt, xác nhận cách ghi
ngoặc vuông, phạm vi dấu/chữ viết tay, mức suy giảm và cách thu nhận. Cờ
`reviewed` trong file là lời xác nhận của người cung cấp, không chứng minh
đã có người thứ hai gán nhãn. Không dùng bản chưa đóng băng để báo CER/WER.
