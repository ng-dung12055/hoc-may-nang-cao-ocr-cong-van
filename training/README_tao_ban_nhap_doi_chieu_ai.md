# Tạo bản nháp đã được trợ lý AI đối chiếu ảnh

Chạy từ gốc repo, không cần OCR service:

```powershell
python training/tao_ban_nhap_doi_chieu_ai.py
python training/tao_trang_soat_ung_vien.py
```

Script đầu áp dụng ghi chép đối chiếu trong `doi_chieu_ai.json`, tạo
`ban_nhap_AI_DOI_CHIEU_CHUA_XAC_NHAN.json/.txt` và báo cáo từng trang.
Script thứ hai hiển thị bản này trong ô sửa, ghi chú ở cạnh ảnh và đóng ZIP.
Mọi trang có `human_reviewed=false`. OCR gốc và PDF giữ nguyên. Script kiểm
SHA-256 PDF, số trang và các mốc sửa; báo mọi phép thay không khớp để kiểm tra.

Đây là bước hỗ trợ gán nhãn, không phải kết quả thí nghiệm hoặc nhãn chuẩn.
Không dùng văn bản có `[CHUA_DOC_CHAC...]` để tính CER/WER. Người gán nhãn
phải kiểm tra cả trang, thống nhất cách đọc bảng, số chú thích, dấu tròn,
watermark, chữ viết tay và vùng giấy chồng/che; tuyệt đối không tự bỏ dòng khó.
Không sửa mô hình, tham số hoặc luật trích xuất dựa trên bộ ứng viên này.
