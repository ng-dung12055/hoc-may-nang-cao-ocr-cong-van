# Báo cáo tiến độ huấn luyện lại

Một lệnh từ gốc repo:

```powershell
python scripts/bao_cao_huan_luyen_sach.py
```

Đọc JSON nguồn/corpus/nhãn sinh, thử runtime/GPU và tiến trình giám sát, tạo
snapshot UTF-8 tại `output/huan_luyen_sach/BAO_CAO_TIEP_TUC.md`. Không mở ảnh
test, không tạo CER/WER/F1 hoặc sửa LaTeX. Tiến độ sống là JSON của supervisor;
báo cáo Markdown chỉ đúng thời điểm ghi. Script chỉ chạy khi đã có hồ sơ chuẩn bị.
