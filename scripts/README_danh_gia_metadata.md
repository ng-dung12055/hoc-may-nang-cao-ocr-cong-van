# Đánh giá trích xuất metadata theo trường

Chuẩn bị `data/metadata_nhan/nhan_truong.csv`, `phan_nhom.csv` và từng đầu ra OCR thật trong `data/metadata_nhan/ocr/<ma_van_ban>.txt` theo [hướng dẫn gán nhãn](HUONG_DAN_GAN_NHAN_METADATA.md). Giữ bản gán nhãn độc lập của người thứ hai trong `nhan_truong_nguoi_2.csv` nếu có. Không điền từ bản TXT chuẩn vào thư mục OCR.

Chạy từ gốc repo bằng một lệnh:

```powershell
node scripts/danh_gia_metadata.mjs
```

Script bundle trực tiếp `src/app/services/ocrFieldExtractor.ts` hiện tại, dùng NFKC, gộp khoảng trắng, không phân biệt hoa/thường và giữ dấu tiếng Việt. Giá trị sai tính cả FP lẫn FN. Nó xuất exact accuracy, Precision, Recall, F1 từng trường; CER của trích yếu; record exact match; ba nhóm sạch/suy giảm/ảnh chụp; và đồng thuận từng trường nếu ít nhất 20% tài liệu có nhãn của người thứ hai. `nguoi_ky` được đánh dấu **chưa hỗ trợ** vì extractor hiện chỉ xuất năm trường còn lại.

Ngưỡng ít nhất 50 văn bản được cố định. Nếu thiếu nhãn, phân nhóm hoặc OCR, script báo lỗi và **không ghi** `database/moc-do/metadata-theo-truong.json`. Tệp kết quả chứa hash nguồn để truy vết. Kiểm tra logic bằng `node tests/unit/metadata-evaluator.test.mjs`.
