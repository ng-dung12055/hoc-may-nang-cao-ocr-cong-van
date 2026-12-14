# Nhãn metadata nháp từ bản soát

Một lệnh từ gốc repo:

```powershell
python training/tao_nhan_metadata_nhap.py --ban-nhan "data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi"
```

Xuất 11 bản nháp ở `data/metadata_nhan/nhan_truong_AI_CHUA_XAC_NHAN.csv`
và hồ sơ hash nguồn. Giá trị do trợ lý phiên âm từ đầu văn bản/khối ký,
không dùng `ocrFieldExtractor.ts` để tạo nhãn. Bản chữ đã được người dùng
soát; quyết định quy ước từng trường mới là nháp AI. Không coi là đã có
người thứ hai gán nhãn metadata. Chưa đổi `nhan_truong.csv` chính thức.

Giữ khoảng trắng trong ký hiệu như nguồn sau gộp; không mở rộng viết tắt
cơ quan, bỏ tiền tố V/v khỏi trích yếu, không tự viết lại tiêu đề. Không
suy ra loại Công văn khi nguồn không ghi rõ loại. Hai thư CDC không có
số ký hiệu nhìn thấy. Thư tháng 7 không có trích yếu riêng; ô đó để trống
và ghi lý do. Ngày 03/11/2025 của thư CDC tháng 11 khác ngày trong mã
thư mục. Nhãn này cần duyệt theo hướng dẫn metadata trước khi chốt.

Đánh giá chỉ khi có ít nhất 50 văn bản với nhãn đã chốt, nhóm đã xác nhận
và **đầu ra OCR thật**. Không dùng bản chuẩn làm dự đoán OCR. Thiếu mức
suy giảm hoặc cách thu nhận thì không tự điền; ảnh PDF dạng ảnh không
tự chứng minh nó là bản scan thay vì ảnh chụp điện thoại.
