# Dữ liệu dùng cho báo cáo

Kho mã chỉ chứa tệp chữ và tệp nhẹ. Tệp nặng giữ ở máy của nhóm, xem mục cuối.

## Có trong kho mã

| Dữ liệu | Vị trí |
|---|---|
| Hồ sơ thực nghiệm: 11 báo cáo, bảng số, biểu đồ | [experiments_report](experiments_report/README.md) |
| Dự đoán từng dòng của ba mô hình, nhãn huấn luyện, mô hình chính tả | [experiments_report/10_Evidence/dau_vao](experiments_report/10_Evidence/dau_vao) |
| Kết quả chạy lại (lề, beam, cắt đoạn, nhiễu, Tesseract, EasyOCR) | [experiments_report/10_Evidence/chay_lai](experiments_report/10_Evidence/chay_lai) |
| Bản chữ của 70 văn bản gốc (một tên tệp quá dài đã rút gọn thành "Thong tu kinh phi KHCN thi hanh ND 37.2026") | [tai_lieu_nguon/van_ban](tai_lieu_nguon/van_ban) |
| Cấu hình, nhật ký, môi trường huấn luyện lần 2 | [tai_lieu_nguon/ho_so_huan_luyen_lan_2](tai_lieu_nguon/ho_so_huan_luyen_lan_2) |
| Cơ sở lý thuyết và tài liệu tham khảo (có BibTeX) | [tai_lieu_nguon/co_so_ly_thuyet](tai_lieu_nguon/co_so_ly_thuyet) |
| Báo cáo so sánh công cụ OCR; tham số nhiễu mô phỏng | [tai_lieu_nguon](tai_lieu_nguon) |
| Phân tích kỹ thuật mã nguồn và mô hình | [Ho_so_ky_thuat](Ho_so_ky_thuat) |
| Ảnh huấn luyện bị xoay, khoảng tin cậy, thí nghiệm loại bỏ thành phần | [kiem_chung_du_lieu](kiem_chung_du_lieu) |
| Thí nghiệm soát chính tả trên lỗi OCR thật | [thuc_nghiem_soat_chinh_ta](thuc_nghiem_soat_chinh_ta) |
| Kho chữ soát chính tả, tập lỗi mô phỏng | [training/chinh_ta/du_lieu](../training/chinh_ta/du_lieu) |
| Danh mục tập độc lập, đã khoá SHA-256 | [training/tap_doc_lap/danh_muc.json](../training/tap_doc_lap/danh_muc.json) |

## Không đưa lên vì nặng

| Tệp | Dung lượng | Nội dung |
|---|---|---|
| `ho-so-thuc-nghiem-lan-2.zip` | 548 MB | 23.958 ảnh dòng huấn luyện, trọng số lần 2 |
| `vgg_transformer.pth` | 152 MB | Trọng số VietOCR nền, tải tại `https://vocr.vn/data/vietocr/vgg_transformer.pth` |
| `tap-doc-lap-A.zip` | 173 MB | 12 PDF, 60 trang, 1.814 ảnh dòng của tập độc lập. PDF tải lại được bằng `06a_tai_pdf_tap_A.py` |
| `data/OCR/` | 1,4 GB | Bản quét PDF của văn bản gốc |

Trọng số tinh chỉnh lần 1 và ảnh dòng của tập phát triển không còn trên máy; nhãn và dự đoán vẫn đủ.

Một số liên kết trong `Ho_so_ky_thuat` và báo cáo so sánh công cụ OCR trỏ tới các tệp nặng này hoặc ảnh không đưa lên, nên không mở được trên GitHub.
