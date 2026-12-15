# Kiểm chứng dữ liệu và thống kê

| Tệp | Nội dung |
|---|---|
| `anh_huan_luyen_hong_24-2026-TTBCT.png` | 60 ảnh huấn luyện ngẫu nhiên của 24/2026/TT-BCT; chữ xanh là nhãn. 60/60 ảnh không khớp nhãn |
| `dem_anh_xoay.py` | Đếm ảnh cắt từ trang bị xoay. Chạy ở thư mục gốc của kho mã, cần `ho-so-thuc-nghiem-lan-2.zip` và `training/du_lieu/huan_luyen_sach_20260927/quet_that` |
| `khoang_tin_cay.py` | Bootstrap CER theo 12 văn bản và 6 cơ quan; KTC ghép cặp của ΔF1. Chạy: `python khoang_tin_cay.py <thư mục này>` |
| `doc_lap.json`, `dev.json` | Nhãn, dự đoán ba mô hình và số lỗi từng dòng (trích từ hồ sơ thực nghiệm lần 2) |
| `exp.json` | Kết quả ablation bộ soát. Khóa: `mô hình\|bi, uni, unicost\|A, B`; `C` = [từ sai, bắt được, cảnh báo, cảnh báo đúng, số từ] theo văn bản |
| `thi_nghiem_soat_chinh_ta.mjs`, `don_vi_van_ban.py`, `units.json` | Mã tạo `exp.json`. Cần bản bundle của mã TypeScript, để tham khảo cách làm |
