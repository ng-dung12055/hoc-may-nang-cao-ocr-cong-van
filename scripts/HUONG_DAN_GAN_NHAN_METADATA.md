# Hướng dẫn gán nhãn metadata để đánh giá OCR

Mỗi hàng của `data/metadata_nhan/nhan_truong.csv` là **một văn bản**, mã không lặp. Hai người gán nhãn độc lập từ bản scan/ảnh gốc, không xem kết quả của `ocrFieldExtractor.ts` trước khi hoàn thành. Người phụ trách hòa giải khác biệt để tạo file nhãn chính; giữ bản gốc của người thứ hai trong `nhan_truong_nguoi_2.csv` để tính đồng thuận. Không sửa luật trích xuất sau khi xem kết quả tập đánh giá rồi đo lại trên chính tập đó.

Các cột bắt buộc theo thứ tự: `ma_van_ban,so_ky_hieu,ngay_ban_hanh,co_quan_ban_hanh,trich_yeu,loai_van_ban,nguoi_ky,ghi_chu`. Dùng UTF-8 CSV chuẩn; nếu một giá trị có dấu phẩy hoặc xuống dòng, đặt trong dấu nháy kép. **Ô trống trong nhãn chính thức** nghĩa là trường thực sự vắng mặt; không dùng `N/A`, dấu gạch hoặc giá trị suy đoán. Nếu trường có trên ảnh nhưng bị che/cắt nên chưa đọc được, giữ văn bản ở tập nháp và ghi lý do; chưa đưa vào benchmark này. Không biến giá trị không biết thành trường vắng mặt, vì làm vậy có thể tính nhầm TN/FP.

- `so_ky_hieu`: ghi đầy đủ phần số và ký hiệu của **chính** văn bản, không lấy số của tài liệu được dẫn trong thân bài. Bỏ tiền tố “Số:”, giữ dấu `/` và `-` như bản gốc, gộp khoảng trắng thừa.
- `ngay_ban_hanh`: ngày ban hành của chính văn bản, chuẩn hóa duy nhất thành `dd/mm/yyyy` với hai chữ số ngày/tháng. Không lấy ngày của văn bản tham chiếu hoặc ngày ký được ghi ở phụ lục.
- `co_quan_ban_hanh`: tên cơ quan ban hành ghi ở phần đầu văn bản; giữ đầy đủ cấp cơ quan, dấu tiếng Việt và chữ viết tắt được in; không tự mở rộng từ viết tắt.
- `trich_yeu`: nội dung tóm tắt ở đầu văn bản (`V/v`, `Trích yếu`, hoặc tiêu đề có cùng chức năng), không gồm tiền tố đó, số hiệu, địa danh, ngày hay dòng “Kính gửi”. Gộp dòng tiếp diễn thành một ô, một khoảng trắng giữa các từ. Không tự viết lại câu.
- `loai_van_ban`: loại ghi trên văn bản, ví dụ `Công văn`, `Quyết định`, `Thông báo`. Viết hoa chữ cái đầu, các chữ còn lại theo chính tả thông thường; không suy ra loại nếu bản gốc không nêu rõ.
- `nguoi_ky`: họ tên người ký được in ở khối ký, bỏ chức vụ và ký hiệu `KT.`, `TL.`. Nếu chỉ có chữ ký tay không đọc được họ tên, để trống và giải thích ở `ghi_chu`.
- `ghi_chu`: ghi trường khó đọc, nhiều cách hiểu hoặc bản scan thiếu trang; không đưa nhận xét đó vào ô nhãn.

Khi đối chiếu, script dùng Unicode NFKC, gộp khoảng trắng, không phân biệt hoa/thường và **giữ dấu tiếng Việt**. Người gán nhãn nên ghi dấu đúng, không bỏ dấu để chạy theo OCR. `nguoi_ky` hiện chưa được `ocrFieldExtractor.ts` trích; script sẽ ghi rõ là trường chưa được hỗ trợ, không tự đoán tên từ chỗ khác.

Tạo `data/metadata_nhan/phan_nhom.csv` gồm `ma_van_ban,muc_suy_giam,cach_thu_nhan`. Mức suy giảm là 0–5; cách thu nhận là `scan` hoặc `ảnh chụp`. Ba nhóm báo cáo không giao nhau: ảnh chụp ưu tiên vào nhóm ảnh chụp, các bản scan còn lại chia sạch (0) và suy giảm (>0).

Lưu **đúng đầu ra OCR của cùng văn bản** ở `data/metadata_nhan/ocr/<ma_van_ban>.txt`, giữ xuống dòng và trình tự đọc như hệ thống sử dụng. Không dùng bản gõ chuẩn thay cho OCR. Lưu ảnh/PDF nguồn và mã liên kết để có thể soát lại; không đưa tài liệu nhạy cảm vào Git.

Chạy từ gốc repo:

```powershell
node scripts/danh_gia_metadata.mjs
```

Script dừng trước khi ghi JSON nếu chưa có ít nhất 50 văn bản có nhãn, nếu thiếu nhóm hoặc OCR của bất cứ văn bản nào. Nếu có ít nhất 20% văn bản được gán nhãn bởi người thứ hai, nó thêm tỷ lệ đồng thuận từng trường. Kết quả thật, khi đủ điều kiện, ghi vào `database/moc-do/metadata-theo-truong.json`; không sửa `do-chinh-xac.json`.
