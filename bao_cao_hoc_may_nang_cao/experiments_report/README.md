# Hồ sơ thực nghiệm: nhận dạng và soát lỗi văn bản hành chính tiếng Việt

Báo cáo học phần Học máy nâng cao. Hồ sơ này chứa số liệu, hình và minh chứng để viết phần thực nghiệm.

**Đọc trước:** [08_Tong_hop_ket_qua.md](08_Tong_hop_ket_qua.md) (2 trang, đủ để nắm toàn bộ).

| Tệp | Nội dung |
|---|---|
| [01](01_Kiem_ke_thuc_nghiem.md) | Kiểm kê 15 thực nghiệm, cái nào xong, cái nào chưa |
| [02](02_Giao_thuc_thuc_nghiem.md) | Dữ liệu, mô hình, cấu hình, cách đo |
| [03](03_Phan_tich_Data_Leakage.md) | Trùng lặp dữ liệu, mô hình học thật hay thuộc lòng |
| [04](04_Thuc_nghiem_VietOCR.md) | Tinh chỉnh, lề, giải mã, cắt đoạn, nhiễu, so công cụ khác |
| [05](05_Thuc_nghiem_Chinh_ta.md) | Bộ soát chính tả và ablation |
| [06](06_Thuc_nghiem_End_to_End.md) | P0–P3: tự sửa có lợi không |
| [07](07_Phan_tich_loi_va_Do_tin_cay.md) | Lỗi theo tầng, ví dụ, khoảng tin cậy |
| [08](08_Tong_hop_ket_qua.md) | Tổng hợp, câu không được viết |
| [09](09_Han_che_va_Huong_phat_trien.md) | Hạn chế, thực nghiệm còn phải huấn luyện |
| [10](10_Minh_chung_thuc_nghiem.md) | Truy vết từng số |
| [11](11_Huong_dan_Tai_lap.md) | Cách chạy lại |

| Thư mục | Nội dung |
|---|---|
| `00_Protocol` | Cấu hình huấn luyện và nhật ký gốc |
| `01_Dataset` – `07_Statistical_Analysis` | Bảng số, mỗi bảng có CSV và JSON |
| [`08_Figures`](08_Figures/README.md) | 20 hình PNG và SVG, kèm ý nghĩa và vị trí đề xuất |
| `09_Tables` | Các bảng chính dạng Excel, sẵn để đưa vào Word |
| `10_Evidence` | Mã nguồn, dự đoán từng dòng, ảnh ví dụ, SHA-256 |
| `11_Final_Report` | Bảy hình và các bảng chính cho bài viết |

**Ký hiệu.** Tập A: 12 văn bản độc lập. Lần 2: VietOCR tinh chỉnh lần 2, mô hình đang dùng. "Sạch": mô hình chính tả học từ kho chữ đã bỏ văn bản đánh giá. KTC: khoảng tin cậy 95%.
