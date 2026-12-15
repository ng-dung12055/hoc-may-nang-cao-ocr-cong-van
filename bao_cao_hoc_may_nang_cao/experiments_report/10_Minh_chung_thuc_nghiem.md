# Minh chứng thực nghiệm

Mỗi số chính đi theo chuỗi: **dữ liệu → trọng số → mã → tệp kết quả**. SHA-256 đầy đủ ở [sha256.csv](10_Evidence/sha256.csv).

## 1. Truy vết từng số chính

| Số | Dữ liệu vào | Mô hình | Mã | Tệp kết quả |
|---|---|---|---|---|
| CER, WER, EM ba mô hình | `dau_vao/{doc_lap,dev}_{nen,lan1,lan2}.json` | Nền, lần 1, lần 2 | `02_vietocr.py` | `03_VietOCR/so_sanh_mo_hinh` |
| Khoảng tin cậy ghép cặp | như trên | như trên | `02_vietocr.py` | `07_Statistical_Analysis/hieu_ghep_cap` |
| Tái lập 99,8% dòng | 12 PDF, SHA khớp danh mục | Nền, lần 2 | `06a`–`06d`, `06h` | `03_VietOCR/kiem_tai_lap_tap_A` |
| CER theo mức trùng | + `nhan_huanluyen.txt` | Ba mô hình | `01_trung_lap.py` | `02_Data_Leakage/cer_theo_nhom_trung_lap` |
| Lề, beam, cắt đoạn, nhiễu, công cụ khác | `chay_lai/dong.json`, `chay_lai/kq/*.json` | Nền, lần 2, Tesseract, EasyOCR | `06d`–`06f`, `10` | `03_VietOCR/{le_cat_dong,giai_ma,cat_doan,nhieu_nhan_tao,so_sanh_engine}` |
| Ablation chính tả | `ablation_chinh_ta.json` | Chính tả sạch, triển khai | `lich_su_ablation_chinh_ta.mjs` | cùng tệp |
| Độ hỗn loạn, lưới γ–θ | `luoi_sieu_tham_so.json` | Chính tả | Kho mã `training/chinh_ta/` | cùng tệp |
| Phát hiện theo kiểu lỗi | Dự đoán từng dòng | Chính tả sạch | `05_loai_loi_chinh_ta.mjs` | `04_Spelling_Correction/theo_kieu_loi` |
| P0–P3, sửa nhầm | Dự đoán từng dòng | Nền, lần 2 × chính tả | `03`, `04` | `05_End_to_End/P0_P3` |
| Nguyên nhân 54 dòng sai | Ảnh dòng | Lần 2 | `06i`, `09` | `06_Error_Analysis/soat_54_dong_sai_lan2` |

## 2. Ba loại bằng chứng, độ tin khác nhau

| Loại | Gồm | Người ngoài kiểm được không |
|---|---|---|
| Chạy lại trong giai đoạn này | Tái lập tập A, lề, beam, cắt đoạn, nhiễu, Tesseract, EasyOCR, P0–P3 | Được, có đủ mã, dữ liệu, trọng số |
| Tính lại từ dự đoán đã lưu | Bảng ba mô hình, trùng lặp, loại lỗi, khoảng tin cậy | Được ở mức dự đoán. Riêng lần 1 không chạy lại mô hình được |
| Chép từ hồ sơ cũ | CER trang 2,89% / 0,61%; log huấn luyện; tốc độ beam trên 2 công văn | **Không kiểm lại được** hoặc chỉ kiểm một phần. Khi dùng phải ghi "số liệu lịch sử" |

## 3. Kiểm chéo đã làm

- Chạy lại toàn bộ Mức 1 theo [hướng dẫn](11_Huong_dan_Tai_lap.md): mọi bảng ra giống hệt, trừ cột thời gian.
- SHA-256 của 12 PDF tập A khớp danh mục đã khoá trước khi chạy mô hình.
- Bộ soát chính tả dùng trong thực nghiệm là bản biên dịch từ chính mã TypeScript của hệ thống, không viết lại bằng Python.

## 4. Minh chứng còn thiếu

| Thiếu | Ảnh hưởng |
|---|---|
| Trọng số, cấu hình, log của lần 1 | Không phân tích thêm được lần 1 |
| Hạt giống lần 2 | Không huấn luyện lại ra đúng trọng số đó |
| Dự đoán từng trang | CER mức trang chỉ để tham khảo |
| Người xác nhận 54 dòng sai | Cột `nguoi_xac_nhan` còn trống |
