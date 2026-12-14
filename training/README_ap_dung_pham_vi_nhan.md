# Áp dụng phạm vi nhãn đọc được

Chạy từ gốc repo bằng một lệnh:

```powershell
python training/ap_dung_pham_vi_nhan.py --ban-soat "data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab"
```

Script dùng bản soát ngày 27/09/2026 và chỉ đạo tiếp theo của người dùng:
“Phần nào không thấy có thì bỏ qua”. Các dòng chỉ định trong script là các
phần chưa xác minh từ ảnh đã xem, không phải các dòng có lỗi OCR lớn.
Mọi thao tác đều đòi hỏi đoạn nguồn khớp duy nhất; khi người dùng sửa bản
soát cần cập nhật danh sách này theo ảnh, không theo dự đoán mô hình.

Đầu ra ở `nhan_theo_pham_vi/` trong thư mục bản soát: bản chữ mỗi trang,
bản gộp, `pham_vi_nhan.json` có nhật ký loại trừ/gỡ ngoặc chú thích, dấu vân
tay từng bản nhãn, báo cáo trùng lặp và báo cáo Markdown. Không sửa bản nhập,
PDF, HTML, mô hình hoặc JSON kết quả đo cũ. Chạy lại cùng đầu vào tạo lại
cùng nội dung nhãn; nếu đầu vào đổi SHA-256, script dừng.

**Chưa thể chấm điểm toàn trang trực tiếp.** `vung_anh: null` nghĩa là cần
khoanh vùng loại trừ theo nguồn. Khi đánh giá phải bỏ vùng tương ứng ở cả
nhãn và dự đoán, dùng cùng mặt nạ cho mọi mô hình. Không bỏ dòng khó nhưng
vẫn đọc được, không bỏ dòng detector không phát hiện. Báo kết quả trong
phạm vi đọc được cùng số phần loại trừ; không mô tả thành OCR toàn trang.
Các con dấu/nét ký không được phiên âm đầy đủ trong bản soát cũng cần có
quy ước vùng rõ ràng trước khi đóng băng nhãn.
