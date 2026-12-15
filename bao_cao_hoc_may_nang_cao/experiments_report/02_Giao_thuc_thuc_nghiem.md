# 4.2. Giao thức thực nghiệm

Mọi số trong thư mục này tuân theo tài liệu này. Số nào lấy từ nguồn cũ thì ghi rõ nguồn.

## 1. Mục tiêu

Cố định dữ liệu, mô hình, cách đo và vai trò của từng tập, để hai con số đặt cạnh nhau là so được với nhau.

## 2. Dữ liệu

| Tập | Văn bản | Dòng | Ký tự | Từ (tách khoảng trắng) | Âm tiết | Ký tự/dòng |
|---|---|---|---|---|---|---|
| Huấn luyện, ảnh thật | 25 | 11.598 | 568.215 | 128.138 | 123.758 | 49,0 |
| Huấn luyện, ảnh tổng hợp | – | 11.616 | 708.929 | 156.784 | 149.587 | 61,0 |
| Theo dõi (375 thật + 343 tổng hợp) | 22 | 718 | 38.929 | 8.686 | 8.327 | 54,2 |
| **Tập phát triển** | 5 | 2.316 | 66.520 | 15.134 | 14.163 | 28,7 |
| **Tập độc lập A** | 12 (6 cơ quan, 60 trang) | 1.816 | 112.362 | 25.118 | 24.482 | 61,9 |

Nguồn: [thong_ke_du_lieu.csv](01_Dataset/thong_ke_du_lieu.csv). Bản gốc: bản quét văn bản quy phạm pháp luật trên vanban.chinhphu.vn. Chữ đối chiếu của tập A là bản DOCX trên Công báo, một nguồn khác với bản quét.

### Vai trò của từng tập

| Tập | Được dùng để | Không được dùng để |
|---|---|---|
| Theo dõi | Xem đường huấn luyện | Nói về tổng quát hoá: nó lấy từ cùng văn bản với tập huấn luyện (22/22 văn bản chung) |
| Phát triển | Chọn lần 2 thay lần 1; phân tích lỗi | Làm số kết luận về văn bản mới: đã dùng để chọn mô hình, và chữ của nó có trong ảnh tổng hợp |
| Độc lập A | Báo kết quả cuối, phân tích độ nhạy | Chọn mô hình, chọn θ, γ, lề, cách giải mã |

Văn bản tập A ban hành từ 15/6 đến 25/9/2026, sau ngày dựng kho chữ (4/6/2026). Danh mục, hạt giống 20260927 và SHA-256 từng PDF được khoá trước khi chạy mô hình (`training/tap_doc_lap/danh_muc.json`).

## 3. Gán nhãn dòng

1. PaddleOCR tìm khung chữ, VietOCR **nền** đọc từng khung.
2. Nối chữ đọc được theo thứ tự đọc, căn với bản chữ chuẩn bằng `difflib`; đoạn trùng từ 8 ký tự trở lên làm mốc neo.
3. Suy ra nhãn của khung từ vị trí giữa hai mốc, cắt theo ranh giới từ.
4. Bỏ khung nếu chữ đọc được lệch nhãn quá **10%** số ký tự.

Mã: `training/gom_dong_that.py` (`gan_nhan_mot_trang`, `LECH_TOI_DA = 0.10`). Dựng lại hôm nay: 2.032 khung, 1.816 dòng có nhãn, tức 89,4%, đúng số đã ghi.

> **Hệ quả phải nói khi báo số.** Bước 3 và 4 bỏ những khung không ghép được với bản chữ chuẩn và những dòng mô hình nền đọc quá tệ. Vì vậy CER của mọi mô hình trên hai tập này thấp hơn CER trên văn bản thật chưa lọc, và phép so với Tesseract, EasyOCR nghiêng về phía VietOCR.

## 4. Mô hình và trọng số

| Tên | Tệp | SHA-256 (16 ký tự đầu) | Có trên máy |
|---|---|---|---|
| VietOCR nền | `vgg_transformer.pth` | `380512193a8b6cbf` | Có |
| Tinh chỉnh lần 1 | – | – | **Không.** Chỉ còn dự đoán từng dòng, nên không chạy thêm gì được với lần 1 |
| Tinh chỉnh lần 2 | `vgg_transformer_hanhchinh.pth` | `f5b445e4e3ba6cff` | Có |
| Chính tả "triển khai" | `chinh-ta-vi.json` | xem bảng SHA | Có |
| Chính tả "sạch" | `chinh_ta_sach.json` | xem bảng SHA | Có |

Mô hình chính tả **sạch** học lại sau khi bỏ khỏi kho chữ mọi đơn vị chứa văn bản của hai tập đánh giá. Kết luận khoa học dùng mô hình sạch. Mô hình triển khai chỉ báo kèm. SHA đầy đủ: [sha256.csv](10_Evidence/sha256.csv). Mã nguồn: commit `1f597747` và `076548b0` của kho ứng dụng gốc (riêng tư); các tệp soát chính tả trong kho này giống hệt, đối chiếu bằng SHA của tệp.

## 5. Cấu hình huấn luyện lần 2

| Mục | Giá trị |
|---|---|
| Kiến trúc | VGG19-BN + Transformer 6 lớp mã hoá, 6 lớp giải mã, d = 256, 8 đầu, FFN 2048, dropout 0,1 |
| Bảng ký tự | 229 ký tự, **không có** “ ” và – |
| Ảnh vào | Cao 32, rộng 32–512 điểm ảnh |
| Khởi tạo | Trọng số VietOCR công bố (học chuyển giao), tinh chỉnh toàn bộ tham số |
| Tối ưu | AdamW, β = (0,9; 0,98), ε = 1e-9 |
| Lịch tốc độ học | OneCycle, cực đại 3e-5, 10% bước đầu tăng |
| Mất mát | Entropy chéo, làm mượt nhãn 0,1, bỏ qua ô đệm |
| Lô / số bước | 24 / 12.000 (khoảng 12,4 lượt qua dữ liệu) |
| Tăng cường | ImgAug của VietOCR: mờ, nén JPEG, màu, cắt, phối cảnh, che khối; kèm che ngẫu nhiên ký tự đầu vào bộ giải mã |
| Dữ liệu | 50% ảnh thật, 50% ảnh tổng hợp; 31,3% dòng tổng hợp viết hoa toàn bộ (lần 1: 4,0%) |
| Máy | RTX 4070 SUPER 12 GB, khoảng 30 phút |
| Hạt giống | **Không được ghi lại cho lần 2**; mỗi cấu hình chỉ huấn luyện một lần |

Nguồn: [cau_hinh.txt](10_Evidence/dau_vao/cau_hinh.txt), [nhat_ky.log](10_Evidence/dau_vao/nhat_ky.log).

## 6. Cách đo

Cả nhãn và dự đoán được chuẩn hoá NFC và gộp khoảng trắng. Giữ nguyên hoa/thường, dấu câu.

- **CER** = Σ khoảng cách Levenshtein ký tự / Σ số ký tự của nhãn. Cộng trên cả tập rồi mới chia.
- **WER** = cùng công thức, đơn vị là từ tách bằng khoảng trắng.
- **EM** = tỉ lệ dòng giống nhãn tuyệt đối.
- **Precision/Recall soát lỗi**: một cảnh báo đúng nếu chạm vào một từ sai thật. Recall tính trên các cụm chữ sai chính tả (bỏ lỗi hoa/thường và lỗi dính/tách).
- **Khoảng tin cậy 95%**: bootstrap phân vị, 10.000 lượt, lấy lại theo **văn bản**; với tập A làm thêm theo **cơ quan**. So hai mô hình thì lấy hiệu trên cùng một lượt lấy mẫu (ghép cặp).

Lấy mẫu theo dòng sẽ cho khoảng hẹp giả tạo, vì các dòng cùng văn bản chung máy quét và phông chữ.

### Bốn mức đo không trộn với nhau

| Mức | Nghĩa | Số chính |
|---|---|---|
| Dòng | Chỉ bước nhận dạng, khung đã đúng | CER 0,074% (A), 0,983% (phát triển) |
| Trang | Gồm cả tìm khung và thứ tự đọc | 2,89%; còn 0,61% nếu bỏ qua thứ tự dòng (43 trang phát triển, số cũ) |
| Từ | Soát lỗi chính tả | P, R, F1 ở [05](05_Thuc_nghiem_Chinh_ta.md) |
| Trường metadata | Số, ngày, cơ quan, trích yếu | F1 gộp 62,3% trên 77 văn bản (số cũ). Đây là bộ luật, không phải học máy, nên để ngoài báo cáo này |

## 7. Môi trường

| Việc | Máy | Phần mềm |
|---|---|---|
| Huấn luyện lần 2 | RTX 4070 SUPER | Python 3.14, VietOCR 0.3.13, PyTorch bản CUDA 12.9 (số phiên bản chính xác không còn) |
| Chạy lại trong giai đoạn này | GTX 1650 4 GB, Windows 11 | Python 3.10, PyTorch 2.3.1+cu121, VietOCR 0.3.13, PaddleOCR 2.7.3, PaddlePaddle 2.6.2 |

**Kiểm tái lập.** Chạy lại trên máy khác từ PDF gốc cho kết quả giống từng ký tự ở 1.811/1.814 dòng với lần 2 (99,8%) và 1.782/1.814 dòng với mô hình nền (98,2%). Số lỗi 86 so với 83 và 504 so với 509. Hai dòng không ghép lại được: `A08_0004_028`, `A12_0003_017`. Bảng: [kiem_tai_lap_tap_A.csv](03_VietOCR/kiem_tai_lap_tap_A.csv).

## 8. Mâu thuẫn đã tìm thấy giữa tài liệu, mã và log

| Chỗ lệch | Bản đúng | Căn cứ |
|---|---|---|
| Ngưỡng lọc nhãn: chú thích trong mã và báo cáo v3 ghi 40% cho tập huấn luyện | 10% cho mọi tập | `LECH_TOI_DA = 0.10`, không có lệnh nào đổi |
| Thời gian huấn luyện: 34 phút (v3) | Khoảng 30 phút | Giờ ghi tệp và nhật ký |
| Card huấn luyện: GTX 1650 ở một tài liệu cũ | RTX 4070 SUPER | Hồ sơ mục 12; GTX 1650 chỉ thử một bước |
| "Độ chính xác theo ký tự của VietOCR luôn bi quan hơn CER" (v3) | Sai | `compute_accuracy` không phạt ký tự thừa cuối dòng |
| Dịch vụ cắt đoạn dòng dài nhưng phép đo chính thức thì không | Hai cấu hình khác nhau; CER 0,074% là của cấu hình **không cắt** | `main.py: split_wide_crop` và `do_moc.py`; ảnh hưởng đo ở [04](04_Thuc_nghiem_VietOCR.md) |
| 24/2026/TT-BCT: trang đã xoay nhưng ảnh dòng cắt trên trang chưa xoay | 562 ảnh huấn luyện và 15 ảnh theo dõi hỏng | [Ảnh minh chứng](../kiem_chung_du_lieu/anh_huan_luyen_hong_24-2026-TTBCT.png) |

## 9. Hạn chế

- Lần 1 không có trọng số, cấu hình hay nhật ký riêng trên máy.
- Mỗi cấu hình một lần huấn luyện, nên khoảng tin cậy chỉ phản ánh việc chọn văn bản, không phản ánh độ dao động giữa các lần huấn luyện.
- Một người gán và một người soát nhãn. Chưa có độ đồng thuận hai người cho nhãn dòng.

## 10. Kết luận

Dữ liệu, trọng số và cách đo đã khoá được bằng SHA và kiểm được bằng cách chạy lại trên máy khác. Đủ điều kiện sang 4.3.
