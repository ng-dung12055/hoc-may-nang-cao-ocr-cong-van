# Khoanh vùng bỏ qua và xử lý khung giao cắt

Chạy từ gốc repo:

```powershell
python training/khoanh_vung_bo_qua.py --nhan "data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi"
```

Cần PyMuPDF và Pillow. Script xác minh hash nhãn, định vị các phần đã bỏ
trong nhật ký, xuất `vung_bo_qua.json` và `output/pdf/vung_bo_qua_ocr.pdf`.
Tọa độ chuẩn hóa theo ảnh soát; lưu hash ảnh/PDF, kích thước và hướng ảnh.
Không thay đổi nguồn. Tọa độ là bản khoanh của AI, không phải xác nhận của
người thứ hai. Tệp JSON này bổ sung hồ sơ, không thay `pham_vi_nhan.json`.

Chỉ sáu mục đã ghi nhận được khoanh; một ghi chú lề gồm hai hình chữ nhật.
Những con dấu/nét ký khác chưa được phiên âm đầy đủ vẫn cần xác định phạm
vi; không báo phép đo toàn trang là hợp lệ chỉ vì sáu mục đã có tọa độ.

`vung_bo_qua.phan_loai_khung(quad, (width,height), regions)` dùng cho bước
đánh giá sau: khung nằm trọn trong vùng được bỏ; khung ngoài vùng giữ lại;
khung giao một phần trả `can_soat_giao_cat`, không tự loại. Quad phải cùng
hướng ảnh đã ghi. Đây là kiểm tra bounding box bảo thủ, không cố suy ra
ký tự bên trong khung giao cắt. Cần giữ mọi lỗi ở phần vẫn nằm trong phạm
vi. Không sửa threshold sau khi xem dự đoán test.

Kiểm tra quy tắc bằng một lệnh:

```powershell
python -m unittest discover -s training/tests -p test_vung_bo_qua.py
```
