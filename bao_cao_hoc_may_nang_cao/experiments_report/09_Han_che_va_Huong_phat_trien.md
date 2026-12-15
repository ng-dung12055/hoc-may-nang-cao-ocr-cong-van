# Hạn chế và hướng phát triển

## 1. Hạn chế, xếp theo mức ảnh hưởng tới kết luận

| # | Hạn chế | Ảnh hưởng tới kết luận nào | Cách xử lý |
|---|---|---|---|
| 1 | Nhãn dòng được lọc bằng VietOCR nền; 218 khung của tập A không có nhãn, gồm phần "Nơi nhận" chữ nhỏ | CER 0,074% chỉ đúng cho thân văn bản in rõ. Phép so với Tesseract, EasyOCR nghiêng về VietOCR | Gõ tay nhãn 218 khung (khoảng nửa ngày) |
| 2 | 562 ảnh huấn luyện và 15 ảnh theo dõi hỏng do lỗi xoay trang | Chưa biết lần 2 tốt hơn được bao nhiêu | Huấn luyện lại, bỏ ảnh hỏng (đang chờ) |
| 3 | Mỗi cấu hình huấn luyện một lần | Không biết độ dao động giữa các lần huấn luyện | Chạy thêm ít nhất hai hạt giống |
| 4 | Không tách được tác dụng của ảnh thật và ảnh tổng hợp | **Không được nói** "ảnh tổng hợp giúp giảm lỗi" | Kế hoạch ở mục 2 |
| 5 | Tập A chỉ gồm văn bản quy phạm của sáu cơ quan trung ương | Chưa nói được về công văn, bản chụp điện thoại, chữ viết tay | Thêm tập công văn nhỏ |
| 6 | Đầu ra lần 2 trên tập A chỉ còn 28 từ sai | Chưa kết luận được bộ soát có ích với mô hình đã tinh chỉnh | Thêm văn bản mới, càng nhiễu càng tốt |
| 7 | Một người soát nhãn; phân loại 54 dòng sai do AI soi ảnh | Tỉ lệ từng nguyên nhân có thể lệch | Một thành viên xác nhận |
| 8 | Nhiễu nhân tạo không giống hẳn nhiễu thật, và phép mờ, nén JPEG có mặt trong tăng cường dữ liệu huấn luyện | Khả năng chịu nhiễu thật có thể kém hơn số đo | Bản quét xấu có nhãn |

## 2. Thực nghiệm cần huấn luyện, chưa chạy

Theo yêu cầu, không tự chạy huấn luyện. Cấu hình giữ như lần 2, chỉ đổi dữ liệu:

| Cấu hình | Dữ liệu | Trả lời câu hỏi | Số lượt | Thời gian trên RTX 4070 SUPER |
|---|---|---|---|---|
| T1 | Như lần 2, bỏ 562 ảnh hỏng | Ảnh hỏng gây hại bao nhiêu | 1 | ~30 phút |
| T2 | Chỉ ảnh thật | Cần ảnh tổng hợp không | 1 | ~30 phút |
| T3 | Chỉ ảnh tổng hợp | Cần ảnh thật không | 1 | ~30 phút |
| T4 | T1 với hai hạt giống khác | Kết quả ổn định không | 2 | ~60 phút |

Chọn mô hình bằng tập phát triển. Chạy tập A **một lần** cho mỗi cấu hình sau khi đã chốt. Tốc độ huấn luyện trên GTX 1650 chưa đo được nên chưa ước tính.

Nếu chỉ làm được một việc, làm T1. Nếu làm được hai, thêm T4: có độ lệch giữa các hạt giống thì mọi so sánh còn lại mới đứng vững.

## 3. Hướng phát triển

1. **Mở rộng bảng ký tự** thêm “ ” –. Việc này chữa được tối đa 17 trong 83 lỗi còn lại, và là cải tiến rẻ nhất.
2. **Huấn luyện thêm mảnh dòng ngắn và ô bảng.** Mô hình đang kém đi ở dòng dưới 20 ký tự của tập phát triển và khi dòng bị cắt đoạn.
3. **Danh sách thuật ngữ** cho bộ soát, và bỏ qua từ xuất hiện lặp lại y hệt nhiều lần trong cùng văn bản: lỗi OCR hiếm khi lặp giống nhau, thuật ngữ thì có. Đây là ý tưởng, chưa đo.
4. **Ngữ cảnh dài hơn bigram**, chẳng hạn mô hình ngôn ngữ nơ-ron nhỏ. Chỉ đáng làm khi có thêm lỗi thật để đo.
