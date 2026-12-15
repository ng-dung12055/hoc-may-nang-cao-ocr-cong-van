# Danh mục hình

Mỗi hình có bản PNG (200 dpi, đưa vào Word) và SVG (phóng to không vỡ). Tên trục, đơn vị và nguồn nằm trong hình.

| Hình | Tên | Phiên bản mô hình | Ý nghĩa | Vị trí đề xuất |
|---|---|---|---|---|
| [H01](H01_phan_bo_trung_lap.png) | Phần chữ của mỗi dòng đã có trong nhãn huấn luyện (n-gram 20 ký tự) | Không dùng mô hình | Tập phát triển lộ chữ nhiều (74,3% dòng phủ hoàn toàn); tập A chỉ ở mức trùng tự nhiên của văn phong hành chính. | Phần dữ liệu |
| [H02](H02_CER_theo_nhom_trung_lap.png) | CER theo mức trùng chữ, chỉ dòng dài từ 40 ký tự | VietOCR nền, lần 1, lần 2 | Trên chữ chưa từng thấy, CER vẫn giảm 72%: mô hình không chỉ thuộc lòng câu chữ. | Phần tổng quát hoá |
| [H03](H03_so_sanh_mo_hinh.png) | Mô hình nền và hai lần tinh chỉnh trên hai tập đánh giá | VietOCR nền, lần 1, lần 2 | Tinh chỉnh giảm lỗi trên cả hai tập; lần 2 hơn lần 1 trên A nhưng không hơn trên tập phát triển. | Hình chính, phần kết quả OCR |
| [H04](H04_CER_tung_van_ban.png) | CER giảm ở cả 12 văn bản độc lập và cả 5 văn bản phát triển | VietOCR nền, lần 2 | Cải thiện ở mọi văn bản, không do một văn bản kéo. | Phần kết quả OCR |
| [H05](H05_CER_theo_nhieu_va_do_dai.png) | Tinh chỉnh giúp ở bản nhiễu và dòng dài, nhưng làm xấu dòng dưới 20 ký tự | VietOCR nền, lần 1, lần 2 | Tinh chỉnh kém đi ở dòng dưới 20 ký tự. Mức nhiễu thật mỗi mức một văn bản nên chỉ để mô tả. | Phần phân tích lỗi |
| [H06](H06_duong_huan_luyen.png) | Nhật ký huấn luyện lần 2 (12.000 bước, lô 24) | VietOCR lần 2 | Mất mát giảm nhanh trong 2.000 bước đầu rồi đi ngang; không thấy dấu hiệu quá khớp trên tập theo dõi, nhưng tập này cùng nguồn với tập huấn luyện. | Phần huấn luyện |
| [H07](H07_perplexity_theo_lambda.png) | Độ hỗn loạn trên tập kiểm định giảm 11 lần khi dùng bigram | Mô hình ngôn ngữ bigram | Một từ ngữ cảnh làm độ hỗn loạn giảm 11 lần. | Phần phương pháp chính tả |
| [H08](H08_heatmap_gamma_theta.png) | F1 phát hiện lỗi ngữ cảnh trên tập kiểm định theo γ và θ | Mô hình ngôn ngữ bigram | F1 đổi ít quanh điểm chọn nên kết quả không nhạy với γ, θ. | Phụ lục |
| [H09](H09_precision_recall_theo_nguong.png) | Ngưỡng θ đổi precision lấy recall; cùng ngưỡng, precision trên lỗi thật thấp hơn nhiều | Chính tả sạch | Đánh đổi precision và recall theo θ; precision trên lỗi thật thấp hơn trên lỗi mô phỏng. | Phụ lục |
| [H10](H10_ablation_chinh_ta.png) | Đóng góp của ngữ cảnh: lỗi mô phỏng và lỗi OCR thật | Chính tả sạch | Bigram là thành phần có đóng góp lớn nhất khi OCR còn nhiều lỗi. | Hình chính, phần chính tả |
| [H11](H11_phat_hien_theo_kieu_loi.png) | Bộ soát bắt tốt lỗi dấu thanh, gần như không bắt lỗi dính/tách từ và hoa/thường | Chính tả sạch; OCR nền | Bộ soát mạnh ở dấu thanh, không xử lý dính/tách từ và hoa/thường. | Phần phân tích lỗi |
| [H12](H12_P0_P3.png) | Bốn cấu hình P0–P3: tinh chỉnh quyết định, tự sửa chính tả thêm rất ít | VietOCR nền, lần 2; chính tả sạch | Tinh chỉnh tạo phần lớn cải thiện; tự sửa chính tả thêm ít và có thể làm xấu CER. | Hình chính, phần cả chuỗi |
| [H13](H13_sua_dung_va_phat_sinh.png) | Số từ được sửa đúng và số từ bị sửa hỏng khi tự động áp dụng gợi ý đầu tiên | VietOCR nền, lần 2; chính tả sạch và triển khai | Sửa được nhiều thì cũng sửa nhầm nhiều. Mô hình triển khai trông tốt hơn do rò rỉ. | Phần cả chuỗi |
| [H14](H14_loai_loi_ky_tu.png) | Loại lỗi ký tự trước và sau tinh chỉnh | VietOCR nền, lần 2 | Tinh chỉnh gần như xoá lỗi thừa, thiếu ký tự và hoa/thường trên tập A; lỗi dấu thanh trên tập phát triển không giảm. | Phần phân tích lỗi |
| [H15](H15_nhieu_nhan_tao.png) | Ở mọi kiểu và mức làm xấu ảnh, mô hình tinh chỉnh sai ít hơn mô hình nền từ 4 đến 24 lần | VietOCR nền, lần 2 | Mô hình tinh chỉnh chịu ảnh xấu tốt hơn. Một phần vì tăng cường dữ liệu có phép mờ và nén JPEG. | Phần kết quả OCR |
| [H16](H16_le_cat_dong.png) | Không có lề, mô hình nền sai gấp nhiều lần; mô hình tinh chỉnh chịu được hơn | VietOCR nền, lần 2 | Tiền xử lý cũng quan trọng như mô hình: bỏ lề làm CER tăng nhiều lần. | Phần ablation tiền xử lý |
| [H17](H17_so_sanh_engine.png) | Cùng 1.814 ảnh dòng của tập A, bốn bộ nhận dạng | Tesseract 5, EasyOCR, VietOCR nền, lần 2 | Định vị mức của VietOCR so với công cụ phổ biến. | Phần so với công cụ khác |
| [H18](H18_tu_sua_theo_do_nhieu.png) | Số từ bị sửa hỏng gần như cố định, số từ sửa đúng tăng theo số lỗi của OCR | VietOCR nền, lần 2; chính tả sạch | Giải thích vì sao tự sửa có lợi khi OCR kém và có hại khi OCR đã tốt. | Hình chính, phần thảo luận |
| [H19](H19_vi_du_loi_tim_khung.png) | Ví dụ lỗi ở tầng tìm khung chữ (khung cam: đầu ra PaddleOCR) | PaddleOCR DB | Lỗi trước khi VietOCR kịp đọc: bỏ sót, tách dòng, cắt dấu. | Phần hạn chế |
| [H20](H20_vi_du_loi_dong.png) | Ví dụ lỗi trên ảnh dòng thật, gồm cả trường hợp bộ chính tả làm sai thêm | VietOCR lần 2; chính tả sạch | Cho người đọc thấy lỗi thật trên ảnh, gồm cả trường hợp bộ soát làm sai. | Hình chính, phần phân tích lỗi |
