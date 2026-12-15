# Hồ sơ thực nghiệm huấn luyện lần 2 — mô hình VietOCR cho công văn hành chính

Đóng gói ngày 07/12/2026. Mỗi thư mục ứng với một mục trong bảng "Có gì và còn thiếu gì".

Kiểm tra tính nguyên vẹn: `SHA256SUMS.txt` ghi mã SHA-256 của mọi tệp trong gói.

## Tình trạng

| Mục | Thư mục | Trạng thái |
| --- | --- | --- |
| 2. Cấu hình huấn luyện | `02-cau-hinh-huan-luyen/` | ✅ Đủ |
| 3. Nhật ký lần 2 | `03-nhat-ky-lan-2/` | ✅ Đủ |
| 6. Ảnh và nhãn gốc | `06-anh-va-nhan/` | ✅ Đủ |
| 8. OCR chi tiết từng dòng | `08-ocr-chi-tiet-tung-dong/` | ✅ Đủ |
| 12. Môi trường huấn luyện | `12-moi-truong-huan-luyen/` | ✅ Đã xác định máy, GPU RTX 4070 SUPER, phiên bản thư viện. Riêng số phiên bản PyTorch là suy luận |
| 13. Kiểm thử | `13-kiem-thu/` | ✅ Log E2E 30/30 bộ, 443 bước đạt, có OCR thật, kèm bảng từng bước. ⚠️ Bảng 324 ca gốc không có trên máy |
| 15. Trọng số lần 2 | `15-trong-so-lan-2/` | ✅ Đủ, SHA-256 khớp `f5b445e4…` |

## Chi tiết

### 2. Cấu hình huấn luyện
- `cau_hinh.txt`: cấu hình thực tế của lần 2, do chương trình huấn luyện tự ghi ra. VietOCR `vgg_transformer`, 12.000 bước, batch 24, tốc độ học tối đa 3e-05, ảnh dòng cao 32 px, rộng 32–512 px, bật tăng cường dữ liệu.

### 3. Nhật ký lần 2
- `nhat_ky.log`: 66 dòng, gồm 60 dòng huấn luyện (mỗi 200 bước) và 6 lần đo trên tập theo dõi (mỗi 2.000 bước), đủ tới bước 12.000.
- Bước cuối: valid loss 0,810; đúng nguyên dòng 91,07%; đúng từng ký tự 95,83%.

### 6. Ảnh và nhãn gốc
- `gop/nhan_huanluyen.txt`: 23.214 dòng nhãn huấn luyện.
- `gop/nhan_theodoi.txt`: 718 dòng nhãn theo dõi.
- `gop/*.jpg`: 23.958 ảnh dòng. Mọi tên ảnh trong hai tệp nhãn (23.932 tên) đều có ảnh tương ứng.
- Đây đúng là thư mục `data_root` mà `cau_hinh.txt` trỏ tới.

### 8. OCR chi tiết từng dòng
Mỗi tệp ghi từng dòng: tên ảnh, nhãn chuẩn, chữ mô hình đọc ra, số ký tự sai, số từ sai.

| Tệp | Tập đo | Mô hình | CER |
| --- | --- | --- | --- |
| `doc_lap_nen.json` | Tập kiểm tra độc lập (1.816 dòng) | Mô hình nền | 0,48% |
| `doc_lap_lan1.json` | Tập kiểm tra độc lập | Lần 1 | 0,11% |
| `doc_lap_lan2.json` | Tập kiểm tra độc lập | **Lần 2** | **0,07%** |
| `dev_nen.json` | Tập phát triển (2.316 dòng) | Mô hình nền | 1,28% |
| `dev_lan1.json` | Tập phát triển | Lần 1 | 0,94% |
| `dev_lan2.json` | Tập phát triển | **Lần 2** | **0,98%** |

CER tính lại từ chính các tệp này khớp với số đã công bố (1,28 / 0,94 / 0,98 trên tập phát triển; 0,07% trên tập độc lập).

Lưu ý khi đọc số:
- **Không so 0,07% với 0,98%.** Tập độc lập là bản quét sạch. Con số 0,98% bị chi phối bởi một bảng kê nhiễu nặng trong tập phát triển.
- **Tập phát triển có rò rỉ dữ liệu.** 5 văn bản của tập này vừa dùng để chọn mô hình, vừa lọt chữ vào ảnh tổng hợp đem huấn luyện. Vì vậy con số khách quan là con số trên tập độc lập. Chi tiết trong `training/tap_doc_lap/README.md` của kho mã.

### 12. Môi trường huấn luyện
Huấn luyện trên máy cá nhân của nhóm, card **NVIDIA GeForce RTX 4070 SUPER (12 GB)**, Windows 11, Python 3.14, VietOCR 0.3.13, PyTorch bản CUDA 12.9 (rất có thể 2.9.x), torchvision 0.24.0.

- `moi-truong-lan-2.md`: kết luận, lý do kết luận và phần còn thiếu.
- `bang-chung-may-huan-luyen.txt`: dữ liệu gốc. Tệp trọng số được *tạo* trên máy này lúc 15:04 và *ghi cuối* lúc 15:27 ngày 11/08/2026, tức sinh ra tại chỗ chứ không chép từ máy khác. Máy chỉ từng có một GPU thật là RTX 4070 SUPER, lắp từ 27/02/2026.
- `gpu-may-hien-tai.csv`: kết quả `nvidia-smi` ngày 07/12/2026.
- Còn thiếu: bản ghi `pip freeze` gốc, vì môi trường huấn luyện đã bị xoá. Số phiên bản PyTorch chính xác không còn kiểm được.

### 13. Kiểm thử
| Tệp | Nội dung |
| --- | --- |
| `e2e-1-db-co-san-truoc-sua.log` | Lần 1, database có sẵn dữ liệu: 24/30 bộ đạt |
| `e2e-2-db-moi-truoc-sua.log` | Lần 2, database mới: 23/30 bộ đạt |
| `e2e-3-db-moi-sau-sua-27-dat-3-bo-qua.log` | Lần 3, database mới, chưa bật OCR: 27 bộ đạt, **3 bộ bỏ qua** vì cần dịch vụ OCR thật. Trình chạy vẫn báo "tất cả đạt" vì bộ bị bỏ qua thoát mã 0 |
| `e2e-4-co-ocr-truoc-sua.log` | Lần 4, database mới, có OCR thật: 25/30 bộ đạt. Trong 5 bộ trượt: 2 bộ OCR chưa cập nhật theo giao diện, 2 bộ lỗi đường dẫn ảnh chụp màn hình, 1 bộ trượt theo vì thiếu dữ liệu của bộ trước |
| `e2e-5-co-ocr-sau-sua-30-30-day-du.log` | **Lần 5, database mới, có OCR thật, sau khi sửa: 30/30 bộ đạt, 443 bước đạt, 0 trượt, 0 bỏ qua** |
| `bang-443-buoc-kiem-tra-e2e.csv` | Bảng từng bước của lần 5 (bộ kiểm thử, bước kiểm tra, kết quả, chi tiết), mở được bằng Excel |
| `sua-bo-kiem-thu.diff` | Toàn bộ thay đổi trong 8 tệp kiểm thử |

Mọi bộ trượt đều do bộ kiểm thử chưa cập nhật theo thay đổi cố ý của giao diện: đổi chữ gợi ý ô nhập, ô mật khẩu có nút ẩn/hiện, thêm trường bắt buộc, mỗi trình duyệt một phiên đăng nhập, sửa chữ OCR ngay trên bố cục. Thêm một lỗi đường dẫn ảnh chụp màn hình khi ổ đĩa viết thường (`c:`). **Không sửa mã chạy của hệ thống.**

Còn thiếu: bảng 324 ca kiểm thử gốc (49 ca ghi OK, 275 ca để trống). Đã tìm trong thư mục dự án, Desktop, Documents và Downloads nhưng không có. `bang-443-buoc-kiem-tra-e2e.csv` là kết quả kiểm thử tự động, **không thay thế** bảng 324 ca.

### 15. Trọng số lần 2
- `vgg_transformer_hanhchinh.pth`: 151.814.923 byte.
- SHA-256 bắt đầu bằng `f5b445e4e3ba6cff`, khớp tiền tố `f5b445e4…` ghi trong hồ sơ thực nghiệm.
- Giống hệt từng byte với trọng số đang chạy trong dịch vụ OCR (`services/ocr-service/trong_so/`).
