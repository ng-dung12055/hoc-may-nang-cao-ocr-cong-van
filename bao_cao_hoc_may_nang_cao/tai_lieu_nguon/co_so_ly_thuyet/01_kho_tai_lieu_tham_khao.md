# Kho tài liệu tham khảo nghiên cứu chuyên sâu: Nhận dạng và hiệu chỉnh văn bản hành chính tiếng Việt

> **Phạm vi và quy chuẩn xác minh:** Kho tài liệu gồm đúng **40 tài liệu cốt lõi** (`[R01]`–`[R40]`), được tuyển chọn theo tiêu chí ưu tiên công trình gốc, tạp chí/hội nghị uy tín có phản biện và kho mã nguồn/tài liệu chính thức. Mọi thông tin thư mục, DOI/URL chính thức và số liệu kết quả đều được đối chiếu trực tiếp với nguồn đã xác minh; các số liệu không trích xuất trực tiếp được từ nguồn gốc đều không suy diễn hay điền ước lượng. Riêng các văn bản pháp quy nghiệp vụ Việt Nam (như Nghị định số 30/2020/NĐ-CP về công tác văn thư) được xử lý như bối cảnh ứng dụng ở hồ sơ lý thuyết, không tính vào 40 công trình khoa học này.

---

## 1. Thống kê phân bố kho tài liệu

### 1.1. Theo nhóm chủ đề chuyên môn

| Nhóm | Chủ đề trọng tâm | Mã tài liệu | Số lượng |
|---|---|---|---:|
| **Nhóm A** | OCR, Document Image Analysis & bối cảnh OCR tiếng Việt | `[R01]`–`[R06]` | 6 |
| **Nhóm B** | CNN, VGG và Transformer OCR | `[R07]`–`[R11]` | 5 |
| **Nhóm C** | Differentiable Binarization, PaddleOCR và VietOCR | `[R12]`–`[R15]` | 4 |
| **Nhóm D** | Transfer Learning, Domain Adaptation, Synthetic Data & Data Augmentation | `[R16]`–`[R21]` | 6 |
| **Nhóm E** | Noisy Channel, N-gram LM, Jelinek–Mercer & Laplace Smoothing, Weighted Levenshtein & SymSpell | `[R22]`–`[R29]` | 8 |
| **Nhóm F** | OCR Post-Correction (quốc tế và tiếng Việt) | `[R30]`–`[R34]` | 5 |
| **Nhóm G** | Chỉ số đánh giá, Data Leakage, Bootstrap, Ablation Study & đánh giá độc lập | `[R35]`–`[R40]` | 6 |
| **Tổng cộng** | | **`[R01]`–`[R40]`** | **40** |

### 1.2. Theo loại nguồn xuất bản

| Loại nguồn | Mã tài liệu | Số lượng | Ghi chú sử dụng |
|---|---|---:|---|
| Tạp chí khoa học có phản biện (IEEE TPAMI, TKDE, Access, ACM CSUR, IP&M, Machine Learning, Computer Speech & Language, J. Big Data, JACM, Annals of Statistics, Patterns, ACM Queue, Doklady) | `[R01]`, `[R03]`, `[R08]`, `[R16]`, `[R17]`, `[R20]`, `[R23]`, `[R25]`, `[R27]`, `[R28]`, `[R33]`, `[R34]`, `[R35]`, `[R39]`, `[R40]` | 15 | Độ tin cậy trích dẫn học thuật cao nhất |
| Hội nghị & hội thảo quốc tế uy tín (CVPR, ICCV, AAAI, ICLR, NeurIPS, ACL/EACL/COLING/HLT/EMNLP, ICDAR/HIP, IEEE RIVF) & kỷ yếu sách chuyên khảo | `[R02]`, `[R04]`, `[R05]`, `[R07]`, `[R09]`, `[R10]`, `[R11]`, `[R12]`, `[R18]`, `[R19]`, `[R21]`, `[R22]`, `[R24]`, `[R30]`, `[R31]`, `[R32]`, `[R36]`, `[R38]` | 18 | Công trình gốc khai sinh kiến trúc/chuẩn đánh giá |
| Tiền ấn phẩm / Báo cáo kỹ thuật arXiv (chưa qua phản biện chính thức hoặc báo cáo hệ thống mở) | `[R06]`, `[R13]`, `[R14]` | 3 | Cần ghi rõ là tiền ấn phẩm arXiv khi trích dẫn |
| Giáo trình chuẩn mực & Kho mã nguồn/tài liệu chính thức | `[R15]`, `[R26]`, `[R29]`, `[R37]` *(lưu ý `[R37]` là bài tạp chí Annals of Statistics đã tính ở hàng 1; tổng giáo trình + kho chính thức: `[R15]`, `[R26]`, `[R29]`)* | 3 (+1 kiểm đếm lại bên dưới) | Trích dẫn kèm phiên bản/thời điểm truy cập |

*(Điều chỉnh đếm chuẩn: 16 tạp chí gồm `[R01, R03, R08, R16, R17, R20, R23, R25, R27, R28, R33, R34, R35, R37, R39, R40]` + 18 hội nghị/kỷ yếu sách gồm `[R02, R04, R05, R07, R09, R10, R11, R12, R18, R19, R21, R22, R24, R30, R31, R32, R36, R38]` + 3 báo cáo arXiv gồm `[R06, R13, R14]` + 1 giáo trình chuẩn `[R26]` + 2 kho mã nguồn chính thức `[R15, R29]` = **40 tài liệu**).*

### 1.3. Bảng ánh xạ nhanh 13 chủ đề trọng tâm tới kho tài liệu

| STT | Chủ đề nghiên cứu | Tài liệu trọng yếu |
|---:|---|---|
| 1 | OCR và Document Image Analysis | `[R01]`, `[R02]`, `[R03]`, `[R04]`, `[R05]`, `[R06]` |
| 2 | CNN, VGG và Transformer OCR | `[R07]`, `[R08]`, `[R09]`, `[R10]`, `[R11]`, `[R15]` |
| 3 | Differentiable Binarization trong phát hiện vùng chữ | `[R12]`, `[R13]`, `[R14]` |
| 4 | PaddleOCR và VietOCR | `[R13]`, `[R14]`, `[R15]`, `[R05]` |
| 5 | Transfer Learning và Domain Adaptation | `[R16]`, `[R17]`, `[R18]`, `[R11]` |
| 6 | Synthetic Training Data và Data Augmentation | `[R19]`, `[R20]`, `[R21]`, `[R10]` |
| 7 | Noisy Channel Model | `[R22]`, `[R23]`, `[R26]`, `[R30]` |
| 8 | N-gram Language Model | `[R23]`, `[R24]`, `[R25]`, `[R26]` |
| 9 | Jelinek–Mercer và Laplace Smoothing | `[R24]`, `[R25]`, `[R26]` |
| 10 | Weighted Levenshtein Distance và SymSpell | `[R27]`, `[R28]`, `[R29]`, `[R30]` |
| 11 | OCR Post-correction | `[R30]`, `[R31]`, `[R32]`, `[R33]`, `[R34]` |
| 12 | CER, WER, Precision, Recall, F1 và Perplexity | `[R25]`, `[R26]`, `[R35]`, `[R36]` |
| 13 | Data leakage, bootstrap, ablation study và đánh giá độc lập | `[R10]`, `[R37]`, `[R38]`, `[R39]`, `[R40]` |

---

## 2. Hồ sơ chi tiết 40 tài liệu tham khảo

### Nhóm A: OCR, Document Image Analysis & Bối cảnh OCR tiếng Việt

#### [R01] `nagy2000dia` — George Nagy (2000)
- **Tác giả:** George Nagy
- **Năm & Nơi công bố:** 2000; *IEEE Transactions on Pattern Analysis and Machine Intelligence (TPAMI)*, Vol. 22, No. 1, pp. 38–62 (nghiên cứu tổng quan 20 năm DIA trên PAMI; bài tổng quan mở đầu số đặc biệt tháng 1/2000)
- **Tên công trình:** *Twenty Years of Document Image Analysis in PAMI*
- **Phương pháp:** Tổng quan hệ thống 99 bài báo nền tảng về Phân tích Ảnh Tài liệu (DIA) đăng trên IEEE TPAMI giai đoạn 1979–1999, hệ thống hóa quy trình phân tích hình học/logic tài liệu, phân vùng bố cục, tách dòng và OCR.
- **Kết quả chính:** Là công trình tổng quan lý thuyết, không đưa ra bảng benchmark mới; xác lập khung phân tầng DIA từ tiền xử lý điểm ảnh (nhị phân hóa, khử nhiễu, nắn nghiêng), phân tích bố cục vật lý–logic tới nhận dạng ký tự và hiểu tài liệu.
- **Hạn chế:** Tổng kết các phương pháp trước kỷ nguyên học sâu (xử lý ảnh cổ điển, mô hình Markov ẩn, phân tích đồ thị luật), chưa bao quát kiến trúc CNN/Transformer hay đặc thù dấu thanh phức hợp tiếng Việt.
- **DOI / URL chính thức:** [https://doi.org/10.1109/34.824820](https://doi.org/10.1109/34.824820)
- **Nội dung cụ thể có thể trích dẫn:** Dùng ở Chương 1–2 để định nghĩa biên giới giữa *Document Image Analysis (DIA)* và *OCR*: nhận dạng chữ chỉ là một khâu sau phân tích bố cục vật lý–logic, và chất lượng phân vùng trang ảnh hưởng trực tiếp tới hiệu năng toàn chuỗi.

#### [R02] `smith2007tesseract` — Ray Smith (2007)
- **Tác giả:** Ray Smith
- **Năm & Nơi công bố:** 2007; *Proceedings of the Ninth International Conference on Document Analysis and Recognition (ICDAR 2007)*, Vol. 2, pp. 629–633, IEEE
- **Tên công trình:** *An Overview of the Tesseract OCR Engine*
- **Phương pháp:** Trình bày kiến trúc pipeline cổ điển của Tesseract gồm: nhị phân hóa thích nghi Otsu, phân tích thành phần liên thông (connected-component analysis), tìm đường cơ sở (baseline fitting), cắt/ghép ký tự thích nghi theo hai lượt (two-pass adaptive classification) kết hợp từ điển.
- **Kết quả chính:** Báo cáo kiến trúc thực thi thực tế của bộ máy OCR mã nguồn mở phổ biến nhất thời điểm đó; minh họa hiệu quả của cơ chế nhận dạng thích nghi hai lượt trên tài liệu in chất lượng trung bình–tốt.
- **Hạn chế:** Nhạy cảm mạnh với suy giảm chất lượng ảnh quét (đứt nét, lem mực, nền không đồng nhất do bước nhị phân hóa toàn cục/cục bộ cứng) và với dấu phụ chồng tầng như tiếng Việt khi thành phần liên thông tách sai.
- **DOI / URL chính thức:** [https://doi.org/10.1109/ICDAR.2007.4376991](https://doi.org/10.1109/ICDAR.2007.4376991)
- **Nội dung cụ thể có thể trích dẫn:** Dùng làm chuẩn đối chiếu lịch sử và baseline cổ điển cho Chương 1–2, giải thích vì sao đường ống nhị phân hóa–tách ký tự truyền thống đòi hỏi tiền xử lý OpenCV thận trọng và dễ lỗi dấu tiếng Việt hơn tiếp cận end-to-end học sâu.

#### [R03] `chen2021textrec` — Xiaoxue Chen et al. (2021)
- **Tác giả:** Xiaoxue Chen, Lianwen Jin, Yuanzhi Zhu, Canjie Luo, Tianwei Wang
- **Năm & Nơi công bố:** 2021; *ACM Computing Surveys (CSUR)*, Vol. 54, No. 2, Article 42, pp. 42:1–42:35
- **Tên công trình:** *Text Recognition in the Wild: A Survey*
- **Phương pháp:** Khảo sát toàn diện các mô hình nhận dạng chữ bằng học sâu, phân nhóm theo trích xuất đặc trưng, mô hình hóa ngữ cảnh chuỗi (RNN/Transformer), giải mã (CTC vs Attention) và khai thác ngữ nghĩa ngôn ngữ.
- **Kết quả chính:** Tổng hợp chuẩn dữ liệu và xu hướng độ chính xác của hàng chục kiến trúc nhận dạng chữ; chỉ rõ khoảng cách giữa nhận dạng chữ Latinh chuẩn với văn bản nhiều dấu/đa ngữ và nhu cầu kết hợp tri thức ngôn ngữ.
- **Hạn chế:** Trọng tâm là chữ trong ảnh tự nhiên (scene text) tiếng Anh/Trung, chưa đi sâu vào tài liệu hành chính nhiều trang, thể thức cố định hay bài toán dấu phụ tiếng Việt.
- **DOI / URL chính thức:** [https://doi.org/10.1145/3440756](https://doi.org/10.1145/3440756)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn cho phần phân loại các họ kiến trúc nhận dạng văn bản học sâu (CTC-based vs Attention-based vs Transformer) và phân tích vai trò của thông tin ngữ cảnh trong nhận dạng chuỗi ký tự.

#### [R04] `nguyen2021vintext` — Nguyen Nguyen et al. (2021)
- **Tác giả:** Nguyen Nguyen, Thu Nguyen, Vinh Tran, Minh-Triet Tran, Thanh Duc Ngo, Thien Huu Nguyen, Minh Hoai
- **Năm & Nơi công bố:** 2021; *Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR 2021)*, pp. 7379–7388 *(trang xuất bản trên IEEE Xplore/CVF: 7379–7388 / 7383–7392 tùy chỉ mục biên tập)*
- **Tên công trình:** *Dictionary-Guided Scene Text Recognition*
- **Phương pháp:** Đề xuất cơ chế tích hợp từ điển hướng dẫn vào cả quá trình huấn luyện và suy luận cho nhận dạng chữ tự nhiên; đồng thời xây dựng bộ chuẩn **VinText** chuyên cho chữ tiếng Việt ngoài thực địa gồm 2.000 ảnh và xấp xỉ 56.000 thể hiện chữ.
- **Kết quả chính:** Trên bộ dữ liệu VinText, việc tích hợp hướng dẫn từ điển nâng điểm end-to-end text spotting H-mean của ABCNet từ **54,2** lên **57,4** (`ABCNet+D`), và của Mask TextSpotter v3 từ **53,4** lên **68,5** (`Mask TextSpotter v3+D`).
- **Hạn chế:** Tập trung vào ảnh cảnh tự nhiên (biển hiệu, đường phố) chứ không phải văn bản hành chính quét; việc ràng buộc từ điển cứng có thể gặp khó với mã số văn bản, ký hiệu hành chính, tên riêng viết tắt ngoài từ điển.
- **DOI / URL chính thức:** [https://doi.org/10.1109/CVPR46437.2021.00730](https://doi.org/10.1109/CVPR46437.2021.00730)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn để chứng minh hai luận điểm: (1) tiếng Việt có bộ dấu phụ–dấu thanh dày đặc khiến mô hình thị giác thuần túy dễ nhầm lẫn nếu thiếu ràng buộc ngôn ngữ; (2) tri thức từ vựng cải thiện đáng kể độ chính xác nhận dạng tiếng Việt.

#### [R05] `vu2021mcocr` — Xuan-Son Vu et al. (2021)
- **Tác giả:** Xuan-Son Vu, Quang-Anh Bui, Nhu-Van Nguyen, Thi Tuyet Hai Nguyen, Thanh Vu
- **Năm & Nơi công bố:** 2021; *2021 RIVF International Conference on Computing and Communication Technologies (RIVF)*, pp. 1–6, IEEE
- **Tên công trình:** *MC-OCR Challenge: Mobile-Captured Image Document Recognition for Vietnamese Receipts*
- **Phương pháp:** Tổ chức bài toán chuẩn gồm 2.436 ảnh hóa đơn bán lẻ tiếng Việt chụp qua di động (1.155 ảnh huấn luyện) với hai nhiệm vụ: đánh giá chất lượng ảnh (IQA, đo bằng RMSE) và OCR/trích xuất trường thông tin trọng yếu (`SELLER`, `SELLER ADDRESS`, `TIMESTAMP`, `TOTAL COST`, đo bằng CER).
- **Kết quả chính:** Các đội dẫn đầu (kết hợp phát hiện vùng chữ như YOLOv5/CRAFT/PaddleOCR với bộ nhận dạng TransformerOCR/VietOCR và hậu xử lý ngôn ngữ/PICK/PhoBERT) đạt CER tốt nhất khoảng **0,22–0,26** trên tác vụ hóa đơn chụp ảnh thực tế; IQA đạt RMSE khoảng **0,13–0,15**.
- **Hạn chế:** Dữ liệu thuộc miền hóa đơn bán lẻ chụp bằng điện thoại (nhiều nhiễu phối cảnh, nhòe sáng), khác với văn bản hành chính A4 đóng dấu–thể thức nhiều đoạn dài; chưa kiểm định suy giảm scan nhiều thế hệ hay rò rỉ văn bản quy phạm lặp khuôn.
- **DOI / URL chính thức:** [https://doi.org/10.1109/RIVF51545.2021.9642128](https://doi.org/10.1109/RIVF51545.2021.9642128)
- **Nội dung cụ thể có thể trích dẫn:** Làm bằng chứng học thuật về tính hiệu quả của mô hình lai (detector + VietOCR/TransformerOCR + thành phần ngôn ngữ) trên ảnh tài liệu tiếng Việt thực tế.

#### [R06] `le2025vndar` — Anh Le, Thanh Lam, Dung Nguyen (2025) *(Tiền ấn phẩm arXiv)*
- **Tác giả:** Anh Le, Thanh Lam, Dung Nguyen
- **Năm & Nơi công bố:** 2025; *arXiv preprint arXiv:2506.05061* *(lưu ý: tiền ấn phẩm chưa qua phản biện tạp chí/hội nghị chính thức)*
- **Tên công trình:** *A Survey on Vietnamese Document Analysis and Recognition: Challenges and Future Directions*
- **Phương pháp:** Khảo sát tổng hợp các hướng nghiên cứu Phân tích và Nhận dạng Tài liệu tiếng Việt (OCR chữ in, chữ viết tay, phân tích bố cục, trích xuất thông tin và xu hướng VLM/LLM).
- **Kết quả chính:** Tổng hợp một cách có hệ thống bốn rào cản cốt lõi của DAR tiếng Việt: dấu thanh và dấu mũ/móc chồng tầng làm bùng nổ số lớp ký tự thị giác tương tự nhau, sự khan hiếm bộ dữ liệu mở chuẩn hóa theo từng miền tài liệu (lịch sử, hóa đơn, hành chính), thiếu chuẩn đánh giá thống nhất và chi phí triển khai mô hình đa phương thức lớn.
- **Hạn chế:** Là tiền ấn phẩm tổng quan trên arXiv nên không công bố thực nghiệm so sánh thống nhất tự chạy trên một tập dữ liệu hành chính chung; cần ghi rõ trạng thái tiền ấn phẩm khi trích dẫn.
- **DOI / URL chính thức:** [https://doi.org/10.48550/arXiv.2506.05061](https://doi.org/10.48550/arXiv.2506.05061) (URL: [https://arxiv.org/abs/2506.05061](https://arxiv.org/abs/2506.05061))
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn ở phần đặt vấn đề Chương 1 để khái quát hóa khoảng trống về dữ liệu mở và chuẩn mực đánh giá riêng cho tài liệu tiếng Việt, đồng thời làm luận cứ chọn lọc hướng tiếp cận nhẹ hơn VLM cỡ tỷ tham số.

---

### Nhóm B: CNN, VGG và Transformer OCR

#### [R07] `simonyan2015vgg` — Karen Simonyan & Andrew Zisserman (2015)
- **Tác giả:** Karen Simonyan, Andrew Zisserman
- **Năm & Nơi công bố:** 2015; *Proceedings of the 3rd International Conference on Learning Representations (ICLR 2015)*
- **Tên công trình:** *Very Deep Convolutional Networks for Large-Scale Image Recognition*
- **Phương pháp:** Thiết kế họ kiến trúc tích chập sâu đồng nhất (VGG-16, VGG-19) xếp chồng các bộ lọc kích thước nhỏ $3\times 3$ với bước trượt 1 và các tầng gộp cực đại $2\times 2$, chứng minh việc tăng chiều sâu mạng đồng nhất giúp biểu diễn đặc trưng không gian phân cấp hiệu quả.
- **Kết quả chính:** Đạt hạng nhì phân loại ảnh tại ILSVRC 2014 với sai số top-5 tập kiểm thử đạt khoảng **7,3%** ở cấu hình đa tỷ lệ/tổ hợp (6,8% với tổ hợp đa mô hình), thiết lập chuẩn xương sống (backbone) trích xuất đặc trưng thị giác rộng khắp.
- **Hạn chế:** Số lượng tham số lớn ở phần tầng kết nối đầy đủ (FC) và độ nhạy khi áp dụng trực tiếp vào ảnh dòng chữ dài có tỷ lệ khung hình bất đối xứng nếu không sửa đổi bước gộp không gian (ví dụ stride $2\times 1$ theo chiều cao và rộng).
- **DOI / URL chính thức:** [https://arxiv.org/abs/1409.1556](https://arxiv.org/abs/1409.1556)
- **Nội dung cụ thể có thể trích dẫn:** Giải thích nền tảng lý thuyết của xương sống thị giác `VGG19-BN` trong VietOCR (vì sao các tầng tích chập $3\times 3$ giữ tốt chi tiết mảnh của dấu phụ tiếng Việt và cần điều chỉnh pooling theo trục dọc để bảo toàn chuỗi ngang).

#### [R08] `shi2017crnn` — Baoguang Shi, Xiang Bai, Cong Yao (2017)
- **Tác giả:** Baoguang Shi, Xiang Bai, Cong Yao
- **Năm & Nơi công bố:** 2017; *IEEE Transactions on Pattern Analysis and Machine Intelligence (TPAMI)*, Vol. 39, No. 11, pp. 2298–2304
- **Tên công trình:** *An End-to-End Trainable Neural Network for Image-Based Sequence Recognition and Its Application to Scene Text Recognition*
- **Phương pháp:** Đề xuất kiến trúc **CRNN** (CNN + Bidirectional LSTM + Connectionist Temporal Classification — CTC), chuyển bản đồ đặc trưng CNN thành chuỗi vector cột và huấn luyện đầu-cuối không cần nhãn phân đoạn từng ký tự.
- **Kết quả chính:** Vượt trội các phương pháp tách ký tự thủ công trước đó trên các tập chuẩn như IIIT5k, SVT và ICDAR 2003/2013 cả trong kịch bản không từ điển lẫn có từ điển, chứng minh tính khả thi của huấn luyện chuỗi đầu-cuối cho OCR.
- **Hạn chế:** Giả định độc lập có điều kiện theo từng bước thời gian của hàm mất mát CTC khiến mô hình hạn chế trong việc nắm bắt phụ thuộc ngôn ngữ bậc cao so với bộ giải mã tự hồi quy chú ý (Attention/Transformer), và dễ nhầm ranh giới dấu phụ chồng tầng tiếng Việt.
- **DOI / URL chính thức:** [https://doi.org/10.1109/TPAMI.2016.2646371](https://doi.org/10.1109/TPAMI.2016.2646371)
- **Nội dung cụ thể có thể trích dẫn:** Nền tảng so sánh giữa nhánh CTC (nhẹ, nhanh như trong PP-OCR/SVTR-CTC) và nhánh giải mã tự hồi quy (Seq2Seq/Transformer như trong VietOCR).

#### [R09] `vaswani2017attention` — Ashish Vaswani et al. (2017)
- **Tác giả:** Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin
- **Năm & Nơi công bố:** 2017; *Advances in Neural Information Processing Systems (NeurIPS 2017)*, Vol. 30, pp. 5998–6008
- **Tên công trình:** *Attention Is All You Need*
- **Phương pháp:** Giới thiệu kiến trúc **Transformer** loại bỏ hoàn toàn phép hồi quy tuần tự, thay thế bằng cơ chế Tự chú ý đa đầu (Multi-Head Self-Attention), chú ý chéo (Encoder-Decoder Cross-Attention) và mã hóa vị trí (Positional Encoding).
- **Kết quả chính:** Thiết lập chuẩn hiệu năng mới trên dịch máy WMT 2014 Anh–Đức và Anh–Pháp với khả năng song song hóa huấn luyện vượt trội và mô hình hóa phụ thuộc tầm xa ổn định hơn RNN.
- **Hạn chế:** Độ phức tạp bộ nhớ và thời gian tự chú ý bậc hai $O(T^2)$ theo độ dài chuỗi; khi áp dụng vào giải mã OCR tự hồi quy từng ký tự, tốc độ suy luận chậm hơn đáng kể so với CTC song song.
- **DOI / URL chính thức:** [https://arxiv.org/abs/1706.03762](https://arxiv.org/abs/1706.03762) (Bản kỷ yếu NeurIPS: [https://papers.nips.cc/paper/7181-attention-is-all-you-need](https://papers.nips.cc/paper/7181-attention-is-all-you-need))
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn công thức Scaled Dot-Product Attention và kiến trúc Encoder–Decoder để giải thích cơ chế căn chỉnh thị giác–ngôn ngữ trong `vgg_transformer` của VietOCR và TrOCR.

#### [R10] `baek2019str` — Jeonghun Baek et al. (2019)
- **Tác giả:** Jeonghun Baek, Geewook Kim, Junyeop Lee, Sungrae Park, Dongyoon Han, Sangdoo Yun, Seong Joon Oh, Hwalsuk Lee
- **Năm & Nơi công bố:** 2019; *2019 IEEE/CVF International Conference on Computer Vision (ICCV 2019)*, pp. 4714–4722
- **Tên công trình:** *What Is Wrong With Scene Text Recognition Model Comparisons? Dataset and Model Analysis*
- **Phương pháp:** Chuẩn hóa bộ khung **4 giai đoạn** thống nhất (Transformation – Feature Extraction – Sequence Modeling – Prediction), tái huấn luyện và đối chuẩn có kiểm soát tất cả các tổ hợp mô-đun trên cùng tập huấn luyện (MJSynth + SynthText) và cùng tập kiểm thử.
- **Kết quả chính:** Chứng minh phần lớn sự khác biệt được báo cáo trong các bài báo STR trước đó bắt nguồn từ không nhất quán tập dữ liệu hơn là kiến trúc; định lượng đánh đổi tốc độ–bộ nhớ–độ chính xác giữa VGG và ResNet, BiLSTM và không BiLSTM, CTC và Attention.
- **Hạn chế:** Phân tích chủ yếu trên từ đơn tiếng Anh cắt gọn ngoài tự nhiên; chưa khảo sát ảnh dòng dài nhiều từ tiếng Việt hay phân tách độ lỗi theo miền văn bản quét hành chính.
- **DOI / URL chính thức:** [https://doi.org/10.1109/ICCV.2019.00481](https://doi.org/10.1109/ICCV.2019.00481)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn hai điểm cực kỳ đắt giá: (1) hệ phân loại 4 giai đoạn OCR chuẩn để đặt cấu trúc kiến trúc VietOCR/PaddleOCR vào bối cảnh học thuật; (2) nguyên lý công bằng đánh giá (không thể so sánh mô hình nếu dữ liệu huấn luyện/kiểm thử không được kiểm soát đồng nhất).

#### [R11] `li2023trocr` — Minghao Li et al. (2023)
- **Tác giả:** Minghao Li, Tengchao Lv, Jingye Chen, Lei Cui, Yijuan Lu, Dinei Florencio, Cha Zhang, Zhoujun Li, Furu Wei
- **Năm & Nơi công bố:** 2023; *Proceedings of the AAAI Conference on Artificial Intelligence (AAAI-23)*, Vol. 37, No. 11, pp. 13094–13102
- **Tên công trình:** *TrOCR: Transformer-based Optical Character Recognition with Pre-trained Models*
- **Phương pháp:** Đề xuất mô hình OCR thuần Transformer đầu-cuối bằng cách ghép cặp bộ mã hóa ảnh tiền huấn luyện (BEiT / DeiT) với bộ giải mã văn bản tiền huấn luyện (RoBERTa / MiniLM), tiền huấn luyện trên hàng trăm triệu dòng ảnh tổng hợp rồi tinh chỉnh (fine-tuning) xuống miền đích.
- **Kết quả chính:** Trên IAM Handwriting đạt CER **4,22%** (Small, 62M tham số), **3,42%** (Base, 334M) và **2,89%** (Large, 558M); trên tập hóa đơn in SROIE Task 2 đạt $F_1$ **95,86%** (Small), **96,34%** (Base) và **96,60%** (Large).
- **Hạn chế:** Dung lượng tham số lớn (334M–558M cho bản Base/Large) dẫn tới chi phí GPU và độ trễ cao khi triển khai nội bộ cho văn bản công văn nhiều trang; bộ giải mã ngôn ngữ mặc định thiên về tiếng Anh/BPE đa ngữ chứ chưa tối ưu đặc thù âm tiết tiếng Việt như `vgg_transformer` của VietOCR.
- **DOI / URL chính thức:** [https://doi.org/10.1609/aaai.v37i11.26538](https://doi.org/10.1609/aaai.v37i11.26538)
- **Nội dung cụ thể có thể trích dẫn:** Đối chiếu kiến trúc thuần ViT+LLM (`TrOCR`) với kiến trúc lai CNN+Transformer gọn nhẹ (`VietOCR`), lý giải sự đánh đổi giữa số tham số, độ trễ suy luận và hiệu quả học chuyển giao khi số mẫu thật bị giới hạn.

---

### Nhóm C: Differentiable Binarization, PaddleOCR và VietOCR

#### [R12] `liao2020dbnet` — Minghui Liao et al. (2020)
- **Tác giả:** Minghui Liao, Zhaoyi Wan, Cong Yao, Kai Chen, Xiang Bai
- **Năm & Nơi công bố:** 2020; *Proceedings of the AAAI Conference on Artificial Intelligence (AAAI-20)*, Vol. 34, No. 07, pp. 11474–11481 *(phiên bản mở rộng DBNet++ bổ sung Adaptive Scale Fusion công bố tại IEEE TPAMI 2023, DOI: `10.1109/TPAMI.2022.3155612`)*
- **Tên công trình:** *Real-Time Scene Text Detection with Differentiable Binarization*
- **Phương pháp:** Thay thế phép nhị phân hóa cứng không khả vi bằng hàm **Differentiable Binarization (DB)** dạng logistic với độ dốc $k$ lớn, dự đoán song song bản đồ xác suất $P$ và bản đồ ngưỡng thích nghi $T$ để huấn luyện chung với mạng phân đoạn, rồi co giãn đa giác bằng thuật toán Vatti ở hậu xử lý.
- **Kết quả chính:** Trên ICDAR 2015, DB-ResNet-50 (cạnh dài 1152) đạt F-measure **87,3%**; trên Total-Text (chữ cong), DB-ResNet-50 đạt F-measure **84,7%**; với xương sống nhẹ ResNet-18 đạt tốc độ suy luận thời gian thực trên 50–60 FPS tùy cấu hình phần cứng.
- **Hạn chế:** Thiết kế tối ưu cho phát hiện vùng chữ tự nhiên nhiều hướng; khi áp dụng trực tiếp vào công văn tiếng Việt nhiều dòng sát nhau hoặc dòng rất dài, phép giãn đa giác hoặc ghép dòng dễ cắt mất dấu sắc/hỏi/nặng sát biên trên–dưới nếu không thêm biên an toàn (margin) và lọc tách dòng dài.
- **DOI / URL chính thức:** [https://doi.org/10.1609/aaai.v34i07.6812](https://doi.org/10.1609/aaai.v34i07.6812)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn công thức chuẩn $\hat{B}_{i,j} = \frac{1}{1 + \exp(-k(P_{i,j} - T_{i,j}))}$, cơ chế học ngưỡng thích nghi theo pixel và hàm mất mát đa nhiệm của bộ dò vùng chữ trong PaddleOCR.

#### [R13] `du2020ppocr` — Yuning Du et al. (2020) *(Báo cáo kỹ thuật arXiv)*
- **Tác giả:** Yuning Du, Chenxia Li, Ruoyu Guo, Xiaoting Yin, Weiwei Liu, Jun Zhou, Yifan Bai, Zilin Yu, Yehua Yang, Qingqing Dang, Haoshuang Wang
- **Năm & Nơi công bố:** 2020; *arXiv preprint arXiv:2009.09941* *(Báo cáo kỹ thuật hệ thống mã nguồn mở PaddleOCR)*
- **Tên công trình:** *PP-OCR: A Practical Ultra Lightweight OCR System*
- **Phương pháp:** Thiết kế hệ thống OCR siêu nhẹ 3 giai đoạn (DB text detector + phân loại hướng chữ + CRNN text recognizer) kết hợp tập hợp kỹ thuật thực nghiệm ("bag of strategies"): xương sống MobileNetV3, chưng cất tri thức, cắt tỉa kênh, lượng tử hóa và tăng cường dữ liệu.
- **Kết quả chính:** Đạt tổng kích thước mô hình siêu gọn chỉ **3,5 MB** cho bộ nhận dạng hơn 6.600 ký tự tiếng Trung và **2,8 MB** cho tiếng Anh/ký số, duy trì tốc độ suy luận công nghiệp trên cả CPU và thiết bị biên.
- **Hạn chế:** Mô hình nhận dạng mặc định ban đầu huấn luyện chủ yếu cho tiếng Trung/Anh và các bộ đa ngữ tổng quát, tỷ lệ sai dấu phụ tiếng Việt cao hơn đáng kể so với mô hình chuyên biệt cho tiếng Việt; đòi hỏi ghép nối với bộ nhận dạng tiếng Việt chuyên dụng ở giai đoạn hậu phát hiện.
- **DOI / URL chính thức:** [https://doi.org/10.48550/arXiv.2009.09941](https://doi.org/10.48550/arXiv.2009.09941) (URL: [https://arxiv.org/abs/2009.09941](https://arxiv.org/abs/2009.09941))
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn làm tài liệu nền cho hệ thống PaddleOCR và kiến trúc phát hiện–phân hướng–nhận dạng gọn nhẹ trong triển khai thực tế.

#### [R14] `li2022ppocrv3` — Chenxia Li et al. (2022) *(Báo cáo kỹ thuật arXiv)*
- **Tác giả:** Chenxia Li, Weiwei Liu, Ruoyu Guo, Xiaoting Yin, Kaitao Jiang, Yongkun Du, Yuning Du, Lingfeng Zhu, Baohua Lai, Xiaoguang Hu, Dianhai Yu, Yanjun Ma
- **Năm & Nơi công bố:** 2022; *arXiv preprint arXiv:2206.03001* *(Báo cáo kỹ thuật chính thức thế hệ PP-OCRv3 trong hệ sinh thái PaddleOCR)*
- **Tên công trình:** *PP-OCRv3: More Attempts for the Improvement of Ultra Lightweight OCR System*
- **Phương pháp:** Cải tiến đồng bộ cả khâu phát hiện và nhận dạng qua 9 nâng cấp: dùng `LK-PAN` (hạt nhân lớn) và `RSE-FPN` (chú ý dư) cho DB detector; thay CRNN bằng bộ nhận dạng thuần thị giác **SVTR-LCNet**, bổ sung tự giám sát `TextRotNet`, tăng cường dữ liệu `TextConAug` và huấn luyện chưng cất DML.
- **Kết quả chính:** Trên bộ benchmark nội bộ và đa ngữ ở tốc độ tương đương PP-OCRv2, PP-OCRv3 tăng độ chính xác hệ thống (H-mean) thêm **5%**, nhận dạng tiếng Trung tăng **5%**, tiếng Anh tăng **11%** và trung bình bộ đa ngữ 80 ngôn ngữ tăng **trên 5%**.
- **Hạn chế:** Là báo cáo kỹ thuật arXiv trên tập benchmark công nghiệp của nhóm phát triển (không công bố toàn bộ tập kiểm thử nội bộ); bộ nhận dạng đa ngữ Latinh mở rộng vẫn gặp khó với dấu thanh kép tiếng Việt trên tài liệu quét chất lượng thấp nếu không thích nghi miền.
- **DOI / URL chính thức:** [https://doi.org/10.48550/arXiv.2206.03001](https://doi.org/10.48550/arXiv.2206.03001) (URL: [https://arxiv.org/abs/2206.03001](https://arxiv.org/abs/2206.03001))
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn cho cơ sở lý thuyết của bộ dò vùng chữ thế hệ mới trong PaddleOCR (DB + LK-PAN + RSE-FPN) và lý do thực tiễn của kiến trúc lai *PaddleOCR detector + VietOCR recognizer*.

#### [R15] `pham2020vietocr` — Phạm Bá Cường Quốc (`pbcquoc`, 2020) *(Kho mã nguồn & tài liệu chính thức)*
- **Tác giả:** Ba Cuong Quoc Pham (`pbcquoc`)
- **Năm & Nơi công bố:** 2020 (phiên bản thư viện `0.3.13`); *Kho mã nguồn và tài liệu chính thức GitHub `pbcquoc/vietocr`*
- **Tên công trình:** *VietOCR: Transformer OCR for Vietnamese*
- **Phương pháp:** Đóng gói hai họ kiến trúc nhận dạng dòng chữ chuyên biệt cho bảng chữ cái đầy đủ dấu tiếng Việt gồm `vgg_transformer` (xương sống `VGG19-BN` + Transformer Encoder–Decoder với CrossEntropyLoss) và `vgg_seq2seq` (VGG + Attention Seq2Seq), tiền huấn luyện trên khoảng **10 triệu** ảnh dòng chữ tiếng Việt tổng hợp kết hợp tăng cường dữ liệu.
- **Kết quả chính:** Theo số liệu đối chuẩn công bố trên kho mã nguồn chính thức (trên GTX 1080Ti), `vgg_transformer` đạt độ chính xác toàn chuỗi **0,8800** (88,00%) với thời gian dự đoán **86 ms/ảnh**, còn `vgg_seq2seq` đạt **0,8701** (87,01%) với thời gian **12 ms/ảnh**.
- **Hạn chế:** Bộ trọng số nền học từ ảnh tổng hợp phổ thông, chưa tối ưu cho thể thức văn bản hành chính (phông Times New Roman cỡ nhỏ, cụm tiêu ngữ viết hoa toàn bộ, dấu quốc huy/chữ ký số chồng lấn); bản phát hành `0.3.13` phụ thuộc thư viện cũ (`imgaug`, Pillow/NumPy đời cũ) và dễ gặp hiện tượng lặp từ/rớt chữ hoa nếu mất cân bằng phân bố nhãn khi tinh chỉnh.
- **DOI / URL chính thức:** [https://github.com/pbcquoc/vietocr](https://github.com/pbcquoc/vietocr)
- **Nội dung cụ thể có thể trích dẫn:** Tài liệu gốc trực tiếp để mô tả cấu trúc `vgg_transformer`, tập tiền huấn luyện 10 triệu ảnh, lý do không huấn luyện từ đầu mà áp dụng học chuyển giao, và sự đánh đổi tốc độ–độ chính xác với `vgg_seq2seq`.

---

### Nhóm D: Transfer Learning, Domain Adaptation, Synthetic Data & Data Augmentation

#### [R16] `pan2010transfer` — Sinno Jialin Pan & Qiang Yang (2010)
- **Tác giả:** Sinno Jialin Pan, Qiang Yang
- **Năm & Nơi công bố:** 2010; *IEEE Transactions on Knowledge and Data Engineering (TKDE)*, Vol. 22, No. 10, pp. 1345–1359
- **Tên công trình:** *A Survey on Transfer Learning*
- **Phương pháp:** Hình thức hóa khái niệm **Domain** $\mathcal{D} = \{\mathcal{X}, P(X)\}$ và **Task** $\mathcal{T} = \{\mathcal{Y}, f(\cdot)\}$, phân loại học chuyển giao thành *Inductive*, *Transductive* (bao gồm *Domain Adaptation*) và *Unsupervised Transfer Learning*, đồng thời cảnh báo hiện tượng **Negative Transfer** (chuyển giao âm).
- **Kết quả chính:** Công trình lý thuyết–tổng quan chuẩn hóa hệ ký hiệu và phân loại học chuyển giao được trích dẫn rộng rãi nhất trong học máy.
- **Hạn chế:** Khảo sát chủ yếu các phương pháp tiền học sâu (tái trọng số mẫu, ánh xạ đặc trưng tuyến tính/kernel), chưa đề cập động lực học tinh chỉnh tầng sâu hay mô hình ngôn ngữ lớn.
- **DOI / URL chính thức:** [https://doi.org/10.1109/TKDE.2009.191](https://doi.org/10.1109/TKDE.2009.191)
- **Nội dung cụ thể có thể trích dẫn:** Dùng bộ ký hiệu toán học chuẩn $(\mathcal{D}_S, \mathcal{T}_S) \to (\mathcal{D}_T, \mathcal{T}_T)$ để định nghĩa chính xác bài toán chuyển giao từ miền chữ Việt phổ thông sang miền công văn hành chính ($P_S(X) \neq P_T(X)$, $P_S(Y) \neq P_T(Y)$).

#### [R17] `bendavid2010domain` — Shai Ben-David et al. (2010)
- **Tác giả:** Shai Ben-David, John Blitzer, Koby Crammer, Alex Kulesza, Fernando Pereira, Jennifer Wortman Vaughan
- **Năm & Nơi công bố:** 2010; *Machine Learning*, Vol. 79, Issue 1–2, pp. 151–175
- **Tên công trình:** *A Theory of Learning from Different Domains*
- **Phương pháp:** Chứng minh cận trên lý thuyết sai số tổng quát hóa trên miền đích $\epsilon_T(h)$ theo sai số miền nguồn $\epsilon_S(h)$, khoảng cách phân kỳ $\mathcal{H}\Delta\mathcal{H}$ giữa phân bố hai miền ($d_{\mathcal{H}\Delta\mathcal{H}}(\mathcal{D}_S, \mathcal{D}_T)$) và sai số lý tưởng kết hợp $\lambda^*$; đồng thời phân tích cách phối trộn tối ưu dữ liệu nguồn lớn với lượng nhỏ dữ liệu đích có nhãn.
- **Kết quả chính:** Thiết lập định lý nền tảng cho thấy chỉ giảm lỗi miền nguồn là chưa đủ khi độ lệch phân bố $d_{\mathcal{H}\Delta\mathcal{H}}$ lớn, và việc bổ sung một lượng nhỏ mẫu đích có nhãn phối trộn có kiểm soát giúp thắt chặt cận sai số miền đích.
- **Hạn chế:** Giả định bài toán phân loại nhị phân lý thuyết với lớp giả thuyết có chiều VC hữu hạn, cần cẩn trọng khi diễn giải định tính sang mô hình sinh chuỗi Transformer nhiều lớp.
- **DOI / URL chính thức:** [https://doi.org/10.1007/s10994-009-5152-4](https://doi.org/10.1007/s10994-009-5152-4)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn làm luận cứ lý thuyết chặt chẽ cho chiến lược kết hợp ảnh tổng hợp quy mô lớn (miền nguồn gần) với ảnh dòng quét thật đã gán nhãn neo (miền đích) khi tinh chỉnh VietOCR.

#### [R18] `yosinski2014transferable` — Jason Yosinski et al. (2014)
- **Tác giả:** Jason Yosinski, Jeff Clune, Yoshua Bengio, Hod Lipson
- **Năm & Nơi công bố:** 2014; *Advances in Neural Information Processing Systems (NeurIPS 2014)*, Vol. 27, pp. 3320–3328
- **Tên công trình:** *How Transferable Are Features in Deep Neural Networks?*
- **Phương pháp:** Thiết kế thực nghiệm phân tách ngẫu nhiên và phân tách lệch miền (tự nhiên vs nhân tạo) trên bộ ImageNet (Split A/B, mỗi phần 500 lớp, ~645.000 ảnh), cắt mạng CNN theo từng tầng $n \in [1, 8]$ và đối chiếu giữa đóng băng trọng số ($A\to B$) với tinh chỉnh toàn phần ($A\to B^+$).
- **Kết quả chính:** Chứng minh định lượng rằng các tầng đầu trích xuất đặc trưng tổng quát (kiểu bộ lọc Gabor/cạnh) chuyển giao rất tốt, trong khi các tầng cao chuyên biệt hóa mạnh cho miền nguồn; đồng thời phát hiện **đồng thích nghi (co-adaptation)** khiến đóng băng tầng giữa gây sụt giảm hiệu năng, còn tinh chỉnh (fine-tuning) với tốc độ học nhỏ khắc phục được điểm nghẽn tối ưu này.
- **Hạn chế:** Thử nghiệm trên mạng AlexNet phân loại ảnh đơn nhãn, chưa khảo sát mạng lai CNN–Transformer giải mã chuỗi có cơ chế tự hồi quy ngôn ngữ nội tại.
- **DOI / URL chính thức:** [https://arxiv.org/abs/1411.1792](https://arxiv.org/abs/1411.1792) (DOI DataCite arXiv: [https://doi.org/10.48550/arXiv.1411.1792](https://doi.org/10.48550/arXiv.1411.1792))
- **Nội dung cụ thể có thể trích dẫn:** Biện minh việc chọn tốc độ học tinh chỉnh nhỏ (`3e-5`), giữ lại đặc trưng thị giác nét chữ tầng thấp của `VGG19-BN` và mở khóa tinh chỉnh phối hợp với các tầng Transformer giải mã.

#### [R19] `jaderberg2014synthetic` — Max Jaderberg et al. (2014)
- **Tác giả:** Max Jaderberg, Karen Simonyan, Andrea Vedaldi, Andrew Zisserman
- **Năm & Nơi công bố:** 2014; *NeurIPS Workshop on Deep Learning and Representation Learning* / *arXiv:1406.2227*
- **Tên công trình:** *Synthetic Data and Artificial Neural Networks for Natural Scene Text Recognition*
- **Phương pháp:** Xây dựng bộ sinh ảnh chữ tổng hợp tự động kết hợp phông chữ đa dạng, phối cảnh hình học, làm mờ, nhiễu hạt và hòa trộn nền ảnh thật để tạo bộ **MJSynth (Synth90k)** gồm **9 triệu ảnh** từ từ điển **90.000 từ** tiếng Anh, huấn luyện mạng CNN nhận dạng mà không dùng nhãn thật.
- **Kết quả chính:** Chứng minh mô hình học sâu huấn luyện thuần túy trên 9 triệu ảnh tổng hợp có thể đạt độ chính xác cao trên các tập chuẩn thực tế (IIIT5k, SVT, ICDAR 2003), mở ra kỷ nguyên huấn luyện OCR bằng dữ liệu tổng hợp quy mô lớn.
- **Hạn chế:** Ảnh tổng hợp vẫn tồn tại khoảng cách phân bố (*synthetic-to-real gap*) trước những suy giảm vật lý thực tế phức tạp (nhòe mực máy scan cũ, giấy ố, đóng dấu chồng, cắt khung lệch của detector) và dễ gây thiên lệch nếu phân bố từ vựng/chữ hoa–thường tổng hợp không khớp miền đích.
- **DOI / URL chính thức:** [https://arxiv.org/abs/1406.2227](https://arxiv.org/abs/1406.2227)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn cho cơ sở khoa học của chiến lược tạo tập ảnh tổng hợp từ corpus văn bản hành chính để mở rộng từ vựng, đồng thời làm cơ sở lý giải tại sao cần kết hợp ảnh dòng scan thật chứ không chỉ dựa 100% vào ảnh tổng hợp.

#### [R20] `shorten2019augmentation` — Connor Shorten & Taghi M. Khoshgoftaar (2019)
- **Tác giả:** Connor Shorten, Taghi M. Khoshgoftaar
- **Năm & Nơi công bố:** 2019; *Journal of Big Data*, Vol. 6, Article 60, pp. 1–48
- **Tên công trình:** *A Survey on Image Data Augmentation for Deep Learning*
- **Phương pháp:** Khảo sát có hệ thống các nhóm phép tăng cường dữ liệu ảnh (biến đổi hình học, không gian màu, lọc hạt nhân/làm mờ, trộn ảnh, xóa ngẫu nhiên và sinh dữ liệu đối kháng), đánh giá tác động giảm quá khớp (overfitting) và nâng cao khả năng tổng quát hóa.
- **Kết quả chính:** Hệ thống hóa nguyên tắc **bảo toàn nhãn (label-preserving transformations)** — một phép biến đổi chỉ hợp lệ khi không phá hủy thông tin ngữ nghĩa dùng để phân biệt nhãn.
- **Hạn chế:** Trọng tâm là thị giác máy tính tổng quát (phân loại đối tượng); nhiều phép biến đổi phổ thông như lật ngang/dọc, xoay lớn hoặc cắt xén mạnh sẽ làm biến dạng hoặc mất nhãn hoàn toàn đối với dòng chữ OCR (đặc biệt làm rụng dấu sắc/hỏi/nặng nhỏ trên chữ tiếng Việt).
- **DOI / URL chính thức:** [https://doi.org/10.1186/s40537-019-0197-0](https://doi.org/10.1186/s40537-019-0197-0)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn nguyên tắc *safety/label preservation* trong tăng cường dữ liệu để giải thích vì sao tiền xử lý hay tăng cường ảnh tiếng Việt (như làm mờ quá mức hoặc biến đổi hình thái mạnh) có thể làm sai lệch dấu chữ.

#### [R21] `groleau2023augraphy` — Alexander Groleau et al. (2023)
- **Tác giả:** Alexander Groleau, Kok Wei Chee, Stefan Larson, Samay Maini, Jonathan Boarman
- **Năm & Nơi công bố:** 2023; *Document Analysis and Recognition – ICDAR 2023*, Lecture Notes in Computer Science (LNCS), Vol. 14189, pp. 384–401, Springer
- **Tên công trình:** *Augraphy: A Data Augmentation Library for Document Images*
- **Phương pháp:** Đề xuất thư viện **Augraphy** mô phỏng chu trình suy giảm vật lý của tài liệu văn phòng qua ba pha nối tiếp: pha mực (*ink*: lem mực, thiếu mực, thấm mặt sau), pha giấy (*paper*: vân giấy, ố vàng, nếp gấp) và pha hậu xử lý/thiết bị (*post*: nhiễu máy quét, photocopy nhiều thế hệ, bóng lề, fax).
- **Kết quả chính:** Tạo được các cặp ảnh sạch–nhiễu sát thực tế văn phòng để huấn luyện khử nhiễu, tạo dữ liệu tổng hợp cho OCR và kiểm thử độ bền vững (stress-testing) khi các bộ nhận dạng thông thường sụt giảm đáng kể trước suy giảm vật lý tổng hợp.
- **Hạn chế:** Cần hiệu chỉnh cẩn thận phân bố tham số suy giảm khớp với đặc trưng máy quét thực tế tại miền triển khai (ví dụ: quét công văn 115–200 dpi tại Việt Nam) để tránh tạo hiện tượng giả không tồn tại ngoài thực tế.
- **DOI / URL chính thức:** [https://doi.org/10.1007/978-3-031-41682-8_24](https://doi.org/10.1007/978-3-031-41682-8_24)
- **Nội dung cụ thể có thể trích dẫn:** Luận cứ trực tiếp phân biệt giữa tăng cường ảnh tổng quát với mô phỏng suy giảm vật lý tài liệu văn phòng (bản photocopy đậm nét có quầng sáng, nền loang, hạt mịn, cong dòng).

---

### Nhóm E: Noisy Channel, N-gram LM, Jelinek–Mercer & Laplace Smoothing, Weighted Levenshtein & SymSpell

#### [R22] `kernighan1990spelling` — Mark D. Kernighan, Kenneth W. Church, William A. Gale (1990)
- **Tác giả:** Mark D. Kernighan, Kenneth W. Church, William A. Gale
- **Năm & Nơi công bố:** 1990; *Proceedings of the 13th Conference on Computational Linguistics (COLING 1990)*, Vol. 2, pp. 205–210 (ACL Anthology: C90-2036)
- **Tên công trình:** *A Spelling Correction Program Based on a Noisy Channel Model*
- **Phương pháp:** Áp dụng trực tiếp **Mô hình kênh nhiễu (Noisy Channel Model)** theo định lý Bayes $\hat{c} = \arg\max_c P(c)P(t|c)$, trong đó $P(c)$ là xác suất tiên nghiệm từ vựng và $P(t|c)$ ước lượng từ bốn ma trận nhầm lẫn thao tác đơn (thêm, xóa, thay thế, đảo chỗ Damerau).
- **Kết quả chính:** Chương trình `correct` đạt tỷ lệ đồng thuận **87%** với phán quyết đa số của người đánh giá trên tập các trường hợp có nhiều phương án sửa ứng viên khả dĩ.
- **Hạn chế:** Chỉ xét xác suất từ đơn lập (unigram prior $P(c)$) cho lỗi phi từ điển (non-word errors), không xét ngữ cảnh trước–sau nên bất lực trước lỗi từ có thật sai ngữ cảnh (real-word errors).
- **DOI / URL chính thức:** [https://doi.org/10.3115/997939.997975](https://doi.org/10.3115/997939.997975) (ACL Anthology: [https://aclanthology.org/C90-2036/](https://aclanthology.org/C90-2036/))
- **Nội dung cụ thể có thể trích dẫn:** Công thức nền tảng của mô hình kênh nhiễu trong sửa lỗi chính tả, cách tham số hóa mô hình kênh lỗi $P(t|c)$ qua ma trận nhầm lẫn từng phép sửa ký tự.

#### [R23] `mays1991context` — Eric Mays, Fred J. Damerau, Robert L. Mercer (1991)
- **Tác giả:** Eric Mays, Fred J. Damerau, Robert L. Mercer
- **Năm & Nơi công bố:** 1991; *Information Processing & Management*, Vol. 27, No. 5, pp. 517–522
- **Tên công trình:** *Context Based Spelling Correction*
- **Phương pháp:** Mở rộng mô hình kênh nhiễu sang giải quyết **lỗi từ có thật (real-word errors)** bằng cách kết hợp sinh ứng viên trong phạm vi 1 phép chỉnh sửa và chấm điểm xác suất cả câu qua mô hình ngôn ngữ N-gram (word trigram).
- **Kết quả chính:** Thực nghiệm trên lỗi tổng hợp tiếng Anh đạt tỷ lệ phát hiện **76%** và tỷ lệ sửa đúng **73%** các lỗi chính tả đơn giản trong ngữ cảnh, chứng minh N-gram ngữ cảnh bắt được những lỗi hoàn toàn hợp từ điển.
- **Hạn chế:** Giả định phân bố lỗi đồng đều trong tập ứng viên đơn giản (chưa phân biệt trọng số lỗi thị giác OCR) và có thể phát sinh báo nhầm (false positive) ở từ hiếm hoặc thuật ngữ chuyên ngành nếu không có ngưỡng chênh lệch xác suất ($\theta$).
- **DOI / URL chính thức:** [https://doi.org/10.1016/0306-4573(91)90066-U](https://doi.org/10.1016/0306-4573(91)90066-U)
- **Nội dung cụ thể có thể trích dẫn:** Cơ sở lý thuyết cho tầng phát hiện *từ có thật sai ngữ cảnh* (real-word context-sensitive error detection) trong tiếng Việt (ví dụ: nhầm dấu thanh biến từ hợp lệ này thành từ hợp lệ khác như `cùng` $\to$ `cúng`).

#### [R24] `jelinek1980interpolated` — Frederick Jelinek & Robert L. Mercer (1980)
- **Tác giả:** Frederick Jelinek, Robert L. Mercer
- **Năm & Nơi công bố:** 1980; *Proceedings of the Workshop on Pattern Recognition in Practice* (E. S. Gelsema & L. N. Kanal, Eds.), North-Holland, Amsterdam, pp. 381–397 *(kỷ yếu sách xuất bản năm 1980 không có DOI cấp cho từng chương)*
- **Tên công trình:** *Interpolated Estimation of Markov Source Parameters from Sparse Data*
- **Phương pháp:** Đề xuất phương pháp **làm trơn nội suy tuyến tính Jelinek–Mercer**, kết hợp phân phối điều kiện bậc cao $P_{MLE}(w_i | w_{i-n+1}^{i-1})$ với các phân phối bậc thấp hơn qua trọng số nội suy $\lambda \in [0, 1]$ tối ưu hóa trên tập dữ liệu giữ lại (held-out data).
- **Kết quả chính:** Cung cấp nghiệm phân phối xác suất chuẩn hóa (tổng bằng 1), trơn tru ngay cả khi tần suất đếm bậc cao thưa thớt (data sparsity), làm nền tảng cho nhiều hệ thống nhận dạng tiếng nói và mô hình ngôn ngữ thống kê.
- **Hạn chế:** Với trọng số $\lambda$ cố định độc lập ngữ cảnh, nội suy không ưu tiên riêng những ngữ cảnh hiếm hay phân biệt độ tin cậy theo tổng tần suất $c(w_{i-1})$ tốt bằng Kneser–Ney cải tiến; tuy nhiên lại rất gọn nhẹ và dễ hiệu chỉnh khi triển khai trên trình duyệt/thiết bị nhẹ.
- **DOI / URL chính thức:** Trích dẫn chuẩn kỷ yếu sách gốc: *Pattern Recognition in Practice*, North-Holland, 1980, pp. 381–397 (không có DOI chính thức cho chương sách năm 1980; xem phân tích đối chuẩn tại `[R25]`).
- **Nội dung cụ thể có thể trích dẫn:** Công thức gốc của nội suy tuyến tính Jelinek–Mercer giữa bigram và unigram: $P_{JM}(w_i|w_{i-1}) = \lambda P_{MLE}(w_i|w_{i-1}) + (1-\lambda) P_1(w_i)$, và phương pháp chọn $\lambda$ trên tập validation theo cực tiểu hóa perplexity.

#### [R25] `chen1999smoothing` — Stanley F. Chen & Joshua Goodman (1999)
- **Tác giả:** Stanley F. Chen, Joshua Goodman
- **Năm & Nơi công bố:** 1999; *Computer Speech & Language*, Vol. 13, No. 4, pp. 359–393 *(bản hội nghị đầu tiên tại ACL 1996, DOI: `10.3115/981863.981904`)*
- **Tên công trình:** *An Empirical Study of Smoothing Techniques for Language Modeling*
- **Phương pháp:** Thực nghiệm so sánh có kiểm soát các kỹ thuật làm trơn (Laplace/Additive, Good–Turing, Jelinek–Mercer, Katz backoff, Absolute Discounting, Kneser–Ney và Modified Kneser–Ney) trên nhiều kích thước ngữ liệu, bậc N-gram (bigram/trigram) và miền văn bản (Brown, WSJ, NAB) bằng chỉ số cross-entropy / perplexity.
- **Kết quả chính:** Chứng minh nhất quán rằng làm trơn Laplace (add-one) cho perplexity kém trên dữ liệu ngôn ngữ tự nhiên kích thước lớn do dồn quá nhiều khối lượng xác suất cho các sự kiện chưa từng gặp; Modified Kneser–Ney cho perplexity thấp nhất, còn **Jelinek–Mercer** vượt trội làm trơn cộng đơn thuần và linh hoạt khi nội suy bậc thấp.
- **Hạn chế:** Nghiên cứu chủ yếu trên văn bản tiếng Anh và đánh giá bằng cross-entropy thuần túy chứ chưa gắn trực tiếp vào bài toán sửa lỗi có trọng số chỉnh sửa ký tự.
- **DOI / URL chính thức:** [https://doi.org/10.1006/csla.1999.0128](https://doi.org/10.1006/csla.1999.0128)
- **Nội dung cụ thể có thể trích dẫn:** Luận cứ giải thích lý do chỉ dùng Laplace smoothing ở tầng unigram cơ sở $P_1(w)$ (để tránh xác suất bằng 0 cho từ hợp lệ chưa gặp) kết hợp nội suy Jelinek–Mercer với bigram thay vì dùng Laplace trực tiếp cho ma trận bigram thưa.

#### [R26] `jurafsky2025slp3` — Daniel Jurafsky & James H. Martin (3rd ed. draft)
- **Tác giả:** Daniel Jurafsky, James H. Martin
- **Năm & Nơi công bố:** Bản thảo xuất bản lần 3 (cập nhật 2025–2026), *Speech and Language Processing*, Đại học Stanford
- **Tên công trình:** *Speech and Language Processing (3rd Edition Draft): Chapters on N-gram Language Models, Minimum Edit Distance, and Spelling Correction*
- **Phương pháp:** Hệ thống hóa chuẩn mực toán học về khoảng cách chỉnh sửa tối thiểu (Chapter 2), mô hình ngôn ngữ N-gram, giả định Markov, làm trơn Laplace, nội suy tuyến tính, công thức định nghĩa **Perplexity** (Chapter 3) và **Noisy Channel Spelling Correction** (Appendix D).
- **Kết quả chính:** Tài liệu giáo trình chuẩn quốc tế về ký hiệu xác suất logarit, cách đối phó tràn số dưới (underflow), cách đánh giá ngoại sinh (extrinsic) vs nội sinh (intrinsic qua Perplexity).
- **Hạn chế:** Là tài liệu giáo trình tổng quát (không phải bài báo thực nghiệm mới); các ví dụ chủ yếu minh họa trên tiếng Anh (một từ điển không dấu phụ chồng tầng).
- **DOI / URL chính thức:** [https://web.stanford.edu/~jurafsky/slp3/](https://web.stanford.edu/~jurafsky/slp3/)
- **Nội dung cụ thể có thể trích dẫn:** Các công thức chuẩn hóa trình bày trong Chương 2 cơ sở lý thuyết: định nghĩa xác suất chuỗi N-gram, perplexity $PP(W) = P(w_1 \dots w_N)^{-1/N}$, làm trơn Laplace add-one/add-$k$, và chuyển đổi hàm mục tiêu kênh nhiễu sang thang logarit $\arg\max_c [\log P(c) + \log P(x|c)]$.

#### [R27] `levenshtein1966binary` — Vladimir I. Levenshtein (1966)
- **Tác giả:** Vladimir I. Levenshtein
- **Năm & Nơi công bố:** 1966; *Soviet Physics Doklady*, Vol. 10, No. 8, pp. 707–710 *(dịch từ bản gốc tiếng Nga đăng trên Doklady Akademii Nauk SSSR, Vol. 163, No. 4, pp. 845–848, 1965)*
- **Tên công trình:** *Binary Codes Capable of Correcting Deletions, Insertions, and Reversals*
- **Phương pháp:** Định nghĩa hàm khoảng cách chỉnh sửa (edit distance) giữa hai chuỗi hữu hạn thông qua số lượng tối thiểu các phép xóa (deletion), chèn (insertion) và thay thế/đảo bit để biến đổi chuỗi nguồn thành chuỗi đích.
- **Kết quả chính:** Chứng minh tính chất mê-tríc (không âm, đối xứng, bất đẳng thức tam giác) và giới hạn lý thuyết sửa lỗi đồng bộ trong lý thuyết mã hóa.
- **Hạn chế:** Khoảng cách Levenshtein nguyên thủy gán trọng số đồng nhất (= 1) cho mọi phép biến đổi ký tự, nên không phân biệt được hai cặp ký tự gần nhau về hình dạng OCR (ví dụ `a` $\leftrightarrow$ `â`, `rn` $\leftrightarrow$ `m`, hoặc chỉ lệch dấu thanh) với hai ký tự hoàn toàn khác biệt.
- **DOI / URL chính thức:** Bản gốc tiếng Nga tại Math-Net.Ru: [https://www.mathnet.ru/eng/dan31411](https://www.mathnet.ru/eng/dan31411)
- **Nội dung cụ thể có thể trích dẫn:** Nguồn gốc định nghĩa chính thức khoảng cách Levenshtein dùng chung cho cả việc tính chỉ số CER/WER lẫn làm cơ sở định nghĩa độ sai lệch chuỗi trong hậu hiệu chỉnh OCR.

#### [R28] `wagner1974string` — Robert A. Wagner & Michael J. Fischer (1974)
- **Tác giả:** Robert A. Wagner, Michael J. Fischer
- **Năm & Nơi công bố:** 1974; *Journal of the ACM (JACM)*, Vol. 21, No. 1, pp. 168–173
- **Tên công trình:** *The String-to-String Correction Problem*
- **Phương pháp:** Đề xuất thuật toán **quy hoạch động (dynamic programming)** tính chính xác khoảng cách biến đổi chuỗi có **trọng số chi phí tùy biến (Weighted Levenshtein / Edit Distance)** cho từng phép chèn, xóa và thay thế $\gamma(a \to b)$ với độ phức tạp $O(|x|\cdot|y|)$.
- **Kết quả chính:** Chứng minh thuật toán quy hoạch động cho lời giải tối ưu toàn cục cho bài toán chỉnh sửa chuỗi có trọng số không âm tùy ý, thay thế vét cạn tổ hợp.
- **Hạn chế:** Chi phí $O(m \cdot n)$ cho mỗi cặp chuỗi sẽ trở nên chậm nếu phải quét vét cạn từ điển lớn ($|V| \gg 10^4$) cho mọi từ trong tài liệu, đòi hỏi bước lọc ứng viên nhanh như SymSpell trước khi tính chi tiết bằng quy hoạch động có trọng số.
- **DOI / URL chính thức:** [https://doi.org/10.1145/321796.321811](https://doi.org/10.1145/321796.321811)
- **Nội dung cụ thể có thể trích dẫn:** Công thức quy hoạch động truy hồi của **Weighted Levenshtein Distance**, làm cơ sở toán học trực tiếp cho mô hình lỗi kênh OCR tiếng Việt (trọng số nhỏ cho đổi dấu thanh/mũ/móc hoặc nhầm nét thị giác; trọng số 1 cho lỗi khác).

#### [R29] `garbe2012symspell` — Wolf Garbe (2012–2024) *(Kho mã nguồn & đặc tả thuật toán chính thức)*
- **Tác giả:** Wolf Garbe
- **Năm & Nơi công bố:** 2012 (liên tục cập nhật); *Kho mã nguồn & đặc tả chính thức GitHub `wolfgarbe/SymSpell`*
- **Tên công trình:** *SymSpell: Symmetric Delete Spelling Correction Algorithm*
- **Phương pháp:** Đề xuất thuật toán tra cứu gần đúng **Symmetric Delete (xóa đối xứng)**: thay vì sinh toàn bộ các biến thể thêm/xóa/thay thế/đảo chỗ khi truy vấn, thuật toán chỉ tiền tính toán các chuỗi **xóa tối đa $d$ ký tự** cho cả từ điển lúc lập chỉ mục và từ truy vấn lúc tìm kiếm, vì mọi phép chèn/thay thế/đảo đều quy về sự trùng khớp giữa các bản xóa hai phía.
- **Kết quả chính:** Theo benchmark công bố trên tài liệu chính thức (từ điển ~29.157 từ tiếng Anh, khoảng cách tối đa $d=3$), SymSpell đạt tốc độ nhanh hơn tới **1 triệu lần** so với thuật toán Peter Norvig sinh đầy đủ tập chỉnh sửa lúc suy luận.
- **Hạn chế:** Chi phí bộ nhớ chỉ mục tăng theo số lượng bản xóa (tăng mạnh nếu $d \ge 3$ hoặc chuỗi dài); khi áp dụng cho tiếng Việt có dấu, nếu lập chỉ mục trên chuỗi Unicode đầy đủ dấu mà lỗi OCR lại đổi dấu thanh/mũ thì một lần xóa có thể chưa gom hết biến thể trừ khi chuẩn hóa khung không dấu trước khi lập chỉ mục SymSpell.
- **DOI / URL chính thức:** [https://github.com/wolfgarbe/SymSpell](https://github.com/wolfgarbe/SymSpell)
- **Nội dung cụ thể có thể trích dẫn:** Giải thích kiến trúc hai pha sinh ứng viên *SymSpell trên khung không dấu* kết hợp chấm điểm lại bằng *Weighted Levenshtein Distance* để đạt đồng thời tốc độ tra cứu $O(1)$ bảng băm và độ chính xác theo trọng số OCR tiếng Việt.

---

### Nhóm F: OCR Post-Correction (Chung & Tiếng Việt)

#### [R30] `kolak2002ocr` — Okan Kolak & Philip Resnik (2002)
- **Tác giả:** Okan Kolak, Philip Resnik
- **Năm & Nơi công bố:** 2002; *Proceedings of the Second International Conference on Human Language Technology Research (HLT '02)*, pp. 257–262
- **Tên công trình:** *OCR Error Correction Using a Noisy Channel Model*
- **Phương pháp:** Mở rộng mô hình kênh nhiễu sang hậu hiệu chỉnh đầu ra OCR bằng mô hình xác suất sinh kết hợp máy chuyển trạng thái hữu hạn có trọng số (WFST) để xử lý cả lỗi tách/dính ký tự (split/merge như `rn` $\leftrightarrow$ `m`, `cl` $\leftrightarrow$ `d`) mà mô hình chỉnh sửa đơn ký tự bỏ sót.
- **Kết quả chính:** Thử nghiệm trên văn bản tiếng Pháp/Anh (tài liệu nghị viện song ngữ Canadian Hansard) và sau này mở rộng sang ngôn ngữ ít tài nguyên cho thấy mô hình kênh nhiễu học được mô hình lỗi thị giác vượt trội rõ rệt so với tra từ điển theo khoảng cách chỉnh sửa đồng nhất.
- **Hạn chế:** Phụ thuộc vào chất lượng và phạm vi ngữ liệu song song (OCR–chính xác) để ước lượng tham số chuyển trạng thái; khi từ đúng nằm ngoài từ điển mục tiêu (như tên riêng, mã văn bản mới), hệ thống dễ sửa ép sai.
- **DOI / URL chính thức:** [https://doi.org/10.3115/1289189.1289208](https://doi.org/10.3115/1289189.1289208)
- **Nội dung cụ thể có thể trích dẫn:** Làm cầu nối trực tiếp giải thích sự khác biệt giữa kênh lỗi gõ phím thông thường (tiếp cận bàn phím) và kênh lỗi OCR (nhầm nét thị giác, tách/gộp nét nhiều ký tự sang 1 ký tự và ngược lại).

#### [R31] `hoang2012vietnamese` — Cong Duy Vu Hoang & Ai Ti Aw (2012)
- **Tác giả:** Cong Duy Vu Hoang, Ai Ti Aw
- **Năm & Nơi công bố:** 2012; *Proceedings of the EACL 2012 Workshop on Innovative Hybrid Approaches to the Processing of Textual Data*, pp. 36–44 (ACL Anthology: `W12-0505`)
- **Tên công trình:** *An Unsupervised and Data-Driven Approach for Spell Checking in Vietnamese OCR-scanned Texts*
- **Phương pháp:** Đề xuất khung soát và sửa lỗi chính tả không giám sát cho văn bản OCR tiếng Việt, kết hợp kiểm tra cấu trúc âm tiết tiếng Việt (tính hợp lệ âm đầu–vần–thanh), sinh ứng viên tương đồng chính tả/thị giác và mô hình ngôn ngữ N-gram âm tiết huấn luyện từ ngữ liệu sạch.
- **Kết quả chính:** Trên dữ liệu thử nghiệm văn bản OCR tiếng Việt, phương pháp đạt độ chính xác phát hiện lỗi (**Detection Accuracy**) **86%** và độ chính xác sửa lỗi (**Correction Accuracy**) **71%**.
- **Hạn chế:** Tỷ lệ sửa đúng mới đạt mức vừa phải (71%) trên tập dữ liệu báo chí/phổ thông quy mô nhỏ thời kỳ trước khi có Transformer OCR; chưa giải quyết triệt để cơ chế bảo vệ chống sửa quá tay trên số hiệu văn bản hành chính, tên riêng cơ quan hay thuật ngữ chuyên ngành.
- **DOI / URL chính thức:** [https://aclanthology.org/W12-0505/](https://aclanthology.org/W12-0505/)
- **Nội dung cụ thể có thể trích dẫn:** Công trình tiên phong cho hậu hiệu chỉnh OCR tiếng Việt theo hướng không giám sát dựa trên luật âm tiết kết hợp N-gram; dùng để đối chiếu trực tiếp hướng phát triển nâng cấp thành mô hình 4 tầng có kiểm soát rủi ro báo nhầm.

#### [R32] `rigaud2019postocr` — Christophe Rigaud et al. (2019)
- **Tác giả:** Christophe Rigaud, Antoine Doucet, Mickaël Coustaty, Jean-Philippe Moreux
- **Năm & Nơi công bố:** 2019; *2019 International Conference on Document Analysis and Recognition (ICDAR 2019)*, pp. 1588–1593, IEEE
- **Tên công trình:** *ICDAR 2019 Competition on Post-OCR Text Correction*
- **Phương pháp:** Thiết lập chuẩn thi đấu quốc tế đánh giá độc lập hai tác vụ hậu OCR trên **22 triệu ký tự** trải khắp 10 ngôn ngữ châu Âu (sách, báo lịch sử, tài liệu in): Tác vụ 1 phát hiện lỗi ($F_1$) và Tác vụ 2 sửa lỗi (tỷ lệ phần trăm giảm CER/WER so với đầu ra OCR gốc).
- **Kết quả chính:** Điểm $F_1$ phát hiện lỗi dao động rộng từ **41% đến 95%** tùy ngôn ngữ và hệ thống; hệ thống sửa lỗi tốt nhất đạt tỷ lệ giảm lỗi tối đa **44%** trên bộ chuẩn. Đồng thời báo cáo hiện tượng phổ biến là nhiều mô hình nơ-ron/thống kê làm tăng lỗi mới (over-correction) ở một số ngôn ngữ có tỷ lệ OCR vốn đã tốt.
- **Hạn chế:** Bộ dữ liệu 10 ngôn ngữ châu Âu không bao gồm tiếng Việt; tuy nhiên kết luận về hiện tượng sửa quá tay và tầm quan trọng của tách biệt khâu phát hiện lỗi khỏi khâu sửa lỗi mang tính phổ quát cao.
- **DOI / URL chính thức:** [https://doi.org/10.1109/ICDAR.2019.00255](https://doi.org/10.1109/ICDAR.2019.00255)
- **Nội dung cụ thể có thể trích dẫn:** Luận cứ then chốt để tách riêng đánh giá tầng phát hiện lỗi (Precision/Recall/$F_1$) với chất lượng gợi ý sửa (Top-1/Top-3) và thiết kế hai mức cảnh báo (chắc chắn sai vs nghi ngờ cần hậu kiểm) nhằm tránh làm hỏng văn bản hành chính sạch.

#### [R33] `nguyen2021postocr` — Thi-Tuyet-Hai Nguyen et al. (2021)
- **Tác giả:** Thi-Tuyet-Hai Nguyen, Adam Jatowt, Mickaël Coustaty, Antoine Doucet
- **Năm & Nơi công bố:** 2021; *ACM Computing Surveys (CSUR)*, Vol. 54, No. 6, Article 124, pp. 124:1–124:37
- **Tên công trình:** *Survey of Post-OCR Processing Approaches*
- **Phương pháp:** Khảo sát toàn diện các phương pháp hậu xử lý OCR từ kỷ nguyên thủ công/từ điển, mô hình kênh nhiễu–N-gram, SMT (dịch máy thống kê) đến NMT/Transformer và tiền huấn luyện BERT/LLM; hệ thống hóa bài toán thành chuỗi *Error Detection $\to$ Candidate Generation $\to$ Candidate Ranking/Correction*.
- **Kết quả chính:** Phân tích định tính và đối chiếu kết quả các họ giải pháp trên các chuẩn lịch sử và hiện đại, chỉ ra rằng phương pháp học sâu seq2seq dễ sinh "ảo giác" sửa biến đổi từ đúng nếu thiếu ràng buộc từ điển hoặc kiểm soát độ tin cậy khi OCR đầu vào đã có CER thấp.
- **Hạn chế:** Tập trung đa phần vào ngữ liệu lịch sử tiếng Anh/Pháp/Đức có tỷ lệ lỗi ban đầu cao, ít nghiên cứu thực nghiệm cho văn bản tiếng Việt hiện đại nơi CER OCR ban đầu chỉ khoảng vài phần trăm.
- **DOI / URL chính thức:** [https://doi.org/10.1145/3453476](https://doi.org/10.1145/3453476)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn làm khung phân loại chuẩn hóa kiến trúc hậu OCR (Error Detection / Error Correction, Statistical vs Neural, Isolated-word vs Context-dependent) và luận giải lý do chọn mô hình thống kê minh bạch, có kiểm soát rủi ro thay vì tự động viết lại bằng LLM/NMT không kiểm soát.

#### [R34] `nguyen2023vietocrpost` — Quoc-Dung Nguyen et al. (2023)
- **Tác giả:** Quoc-Dung Nguyen, Nguyet-Minh Phan, Pavel Krömer, Duc-Anh Le
- **Năm & Nơi công bố:** 2023; *IEEE Access*, Vol. 11, pp. 58406–58421
- **Tên công trình:** *An Efficient Unsupervised Approach for OCR Error Correction of Vietnamese OCR Text*
- **Phương pháp:** Đề xuất phương pháp hậu hiệu chỉnh không giám sát kết hợp mô hình ngôn ngữ N-gram mức từ/âm tiết, sinh ứng viên động từ dữ liệu văn bản chuẩn và thuật toán tối ưu leo đồi cải tiến (adapted hill-climbing) nhằm sửa chuỗi OCR tiếng Việt mà không cần tập dữ liệu song song (OCR–Ground Truth) gắn nhãn lớn.
- **Kết quả chính:** Thử nghiệm trên văn bản OCR từ tập chữ viết tay tiếng Việt VNOnDB-Line (thuộc cuộc thi ICFHR 2018 VOHTR) đạt mức lỗi sau sửa **CER = 4,13%** và **WER = 9,47%**, cải thiện đáng kể so với đầu ra nhận dạng gốc và vượt các đối chứng BiLSTM/baseline trong thiết lập không giám sát.
- **Hạn chế:** Tập thử nghiệm là chữ viết tay (VNOnDB-Line) vốn có tỷ lệ lỗi nền cao hơn nhiều so với công văn in; phương pháp cũng chưa tích hợp bộ luật ngoại lệ cho mã văn bản, số hiệu hành chính và chưa đánh giá tách biệt Precision/Recall của khâu cảnh báo lỗi khi CER đầu vào đã rất thấp.
- **DOI / URL chính thức:** [https://doi.org/10.1109/ACCESS.2023.3283340](https://doi.org/10.1109/ACCESS.2023.3283340)
- **Nội dung cụ thể có thể trích dẫn:** Tài liệu tiếng Việt gần nhất trên tạp chí uy tín để đối chiếu phương pháp không giám sát, sử dụng N-gram thống kê cho hậu OCR tiếng Việt và làm bật khoảng trống về miền văn bản hành chính in.

---

### Nhóm G: Chỉ số Đánh giá, Data Leakage, Bootstrap, Ablation Study & Đánh giá Độc lập

#### [R35] `sokolova2009metrics` — Marina Sokolova & Guy Lapalme (2009)
- **Tác giả:** Marina Sokolova, Guy Lapalme
- **Năm & Nơi công bố:** 2009; *Information Processing & Management*, Vol. 45, No. 4, pp. 427–437
- **Tên công trình:** *A Systematic Analysis of Performance Measures for Classification Tasks*
- **Phương pháp:** Phân tích bất biến toán học của 24 chỉ số phân loại (Accuracy, Precision, Recall, $F_1$, Specificity, AUC, v.v.) dưới các biến đổi ma trận nhầm lẫn và mất cân bằng lớp; phân biệt rõ cách tổng hợp *Micro-average* và *Macro-average*.
- **Kết quả chính:** Chứng minh Accuracy gây sai lệch nghiêm trọng khi lớp âm (từ đúng trong câu) chiếm ưu thế tuyệt đối (> 90–95%), trong khi cặp Precision/Recall và $F_1$ phản ánh chính xác hơn hiệu quả phát hiện lỗi thực sự.
- **Hạn chế:** Xét bài toán phân loại độc lập; khi áp dụng vào phát hiện lỗi chính tả trong câu, cần lưu ý thêm mối liên hệ với chi phí báo nhầm trên văn bản sạch (false positives per 1,000 tokens).
- **DOI / URL chính thức:** [https://doi.org/10.1016/j.ipm.2009.03.002](https://doi.org/10.1016/j.ipm.2009.03.002)
- **Nội dung cụ thể có thể trích dẫn:** Công thức chuẩn hóa Precision, Recall, $F_1$, Micro/Macro-$F_1$, và luận cứ giải thích tại sao không dùng Accuracy để đo bộ phát hiện lỗi chính tả hậu OCR (vì > 94% âm tiết trong câu vốn là từ đúng).

#### [R36] `neudecker2021ocreval` — Clemens Neudecker et al. (2021)
- **Tác giả:** Clemens Neudecker, Konstantin Baierer, Mike Gerber, Christian Clausner, Apostolos Antonacopoulos, Stefan Pletschacher
- **Năm & Nơi công bố:** 2021; *Proceedings of the 6th International Workshop on Historical Document Imaging and Processing (HIP '21)*, pp. 1–6, ACM
- **Tên công trình:** *A Survey of OCR Evaluation Tools and Metrics*
- **Phương pháp:** Khảo sát và đối chiếu chuẩn định nghĩa, công cụ tính CER, WER, độ chính xác từ điển (Bag-of-Words) và ảnh hưởng của chuẩn hóa văn bản (Unicode NFC/NFD, khoảng trắng, dấu câu, thứ tự đọc bố cục — reading order) lên sai số OCR.
- **Kết quả chính:** Chỉ ra rằng các công cụ tính CER/WER khác nhau có thể cho ra chênh lệch số đo đáng kể nếu thiếu quy trình chuẩn hóa Unicode và chuẩn hóa tách từ nhất quán hoặc nếu để lẫn lỗi thứ tự đọc vùng chữ vào lỗi nhận dạng ký tự.
- **Hạn chế:** Trọng tâm là tài liệu lịch sử chữ châu Âu; tiếng Việt có thêm vấn đề đặc thù như hai chuẩn đặt dấu (`hoà` vs `hòa` — kiểu cũ vs kiểu mới) và bảng mã tổ hợp NFD vs dựng sẵn NFC cần chuẩn hóa rõ trước khi tính CER/WER.
- **DOI / URL chính thức:** [https://doi.org/10.1145/3476887.3476888](https://doi.org/10.1145/3476887.3476888)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn cho chuẩn hóa Unicode NFC/khoảng trắng khi tính CER/WER và luận cứ tách bạch *đo lường bộ nhận dạng mức dòng* (line-level CER) khỏi *đo lường đầu-cuối mức trang* (lẫn lỗi cắt vùng và sắp thứ tự đọc).

#### [R37] `efron1979bootstrap` — Bradley Efron (1979)
- **Tác giả:** Bradley Efron
- **Năm & Nơi công bố:** 1979; *The Annals of Statistics*, Vol. 7, No. 1, pp. 1–26
- **Tên công trình:** *Bootstrap Methods: Another Look at the Jackknife*
- **Phương pháp:** Đề xuất phương pháp lấy mẫu lại phi tham số **Bootstrap**, ước lượng phân phối mẫu, sai số chuẩn và khoảng tin cậy (confidence interval) của một thống kê bất kỳ bằng cách lấy mẫu lặp lại có hoàn lại $B$ lần từ chính mẫu quan sát được mà không cần giả định phân phối chuẩn.
- **Kết quả chính:** Chứng minh tính nhất quán tiệm cận của phân phối bootstrap trong bài toán ước lượng phương sai và khoảng tin cậy tổng quát.
- **Hạn chế:** Lấy mẫu lại từng đơn vị độc lập (ví dụ từng dòng chữ riêng lẻ) sẽ ước lượng thấp phương sai thực nếu các quan sát có tương quan cụm (nhiều dòng nằm trên cùng một văn bản quét), đòi hỏi lấy mẫu lại ở cấp cụm (cluster/document-level bootstrap).
- **DOI / URL chính thức:** [https://doi.org/10.1214/aos/1176344552](https://doi.org/10.1214/aos/1176344552)
- **Nội dung cụ thể có thể trích dẫn:** Cơ sở thống kê cho việc báo cáo khoảng tin cậy 95% bằng Bootstrap ($B = 10.000$ lần lấy mẫu lại) ở cấp *văn bản* thay vì chỉ báo cáo một điểm trung bình CER/WER hay $F_1$.

#### [R38] `koehn2004bootstrap` — Philipp Koehn (2004)
- **Tác giả:** Philipp Koehn
- **Năm & Nơi công bố:** 2004; *Proceedings of the 2004 Conference on Empirical Methods in Natural Language Processing (EMNLP 2004)*, pp. 388–395 (ACL Anthology: `W04-3250`)
- **Tên công trình:** *Statistical Significance Tests for Machine Translation Evaluation*
- **Phương pháp:** Áp dụng **Paired Bootstrap Resampling** (lấy mẫu lại ghép cặp) để kiểm định ý nghĩa thống kê sự chênh lệch chỉ số phi tuyến ở mức tập tài liệu (như BLEU, CER/WER gộp toàn tập) giữa hai mô hình đối chiếu trên cùng tập kiểm thử.
- **Kết quả chính:** Chứng minh bằng thực nghiệm kiểm định bootstrap ghép cặp xử lý tự nhiên các chỉ số không thể phân rã thành trung bình cộng đơn giản của từng câu và tránh kết luận giả khi cải thiện chỉ đến từ một vài tài liệu dị biệt.
- **Hạn chế:** Bài báo minh họa trên dịch máy câu–đoạn văn; khi áp dụng vào OCR văn bản hành chính, đơn vị lấy mẫu lại bắt buộc phải là *tài liệu/văn bản* để bảo toàn cấu trúc phụ thuộc trong cùng một file scan.
- **DOI / URL chính thức:** [https://aclanthology.org/W04-3250/](https://aclanthology.org/W04-3250/)
- **Nội dung cụ thể có thể trích dẫn:** Cơ sở phương pháp cho kiểm định *paired document-level bootstrap* đối chiếu CER/WER giữa mô hình nền với mô hình sau tinh chỉnh hoặc giữa các phiên bản tinh chỉnh.

#### [R39] `kapoor2023leakage` — Sayash Kapoor & Arvind Narayanan (2023)
- **Tác giả:** Sayash Kapoor, Arvind Narayanan
- **Năm & Nơi công bố:** 2023; *Patterns*, Vol. 4, No. 9, Article 100804, Cell Press
- **Tên công trình:** *Leakage and the Reproducibility Crisis in Machine-Learning-Based Science*
- **Phương pháp:** Hệ thống hóa **8 dạng rò rỉ dữ liệu (data leakage)** trong khoa học ứng dụng học máy (bao gồm chia tập sai cấp độ phụ thuộc nhóm/thời gian, dùng chung tiền xử lý/từ điển trên cả tập kiểm thử, rò rỉ nhãn tương lai) và đề xuất bảng kê kiểm toán mô hình (model info sheets).
- **Kết quả chính:** Khảo sát tổng hợp trên **17 lĩnh vực khoa học** phát hiện rò rỉ dữ liệu ảnh hưởng tới **294–329 bài báo đã công bố**, làm thổi phồng giả tạo độ chính xác; khi khắc phục rò rỉ trong nghiên cứu điển hình về dự báo xung đột, các mô hình học máy phức tạp không vượt nổi hồi quy logistic truyền thống.
- **Hạn chế:** Phần khảo sát điển hình chủ yếu ở khoa học xã hội và y sinh, chưa lấy ví dụ riêng trong OCR tài liệu hành chính.
- **DOI / URL chính thức:** [https://doi.org/10.1016/j.patter.2023.100804](https://doi.org/10.1016/j.patter.2023.100804)
- **Nội dung cụ thể có thể trích dẫn:** Luận cứ cực kỳ quan trọng giải thích vì sao trong OCR công văn hành chính **không được chia tập ngẫu nhiên theo dòng hay theo câu** (vì câu/dòng cùng văn bản chia sẻ máy quét, phông chữ và thể thức lặp khuôn), bắt buộc phải chia theo *văn bản* và kiểm toán rò rỉ n-gram ký tự giữa tập tổng hợp với tập đánh giá độc lập theo thời gian.

#### [R40] `lipton2019troubling` — Zachary C. Lipton & Jacob Steinhardt (2019)
- **Tác giả:** Zachary C. Lipton, Jacob Steinhardt
- **Năm & Nơi công bố:** 2019; *ACM Queue*, Vol. 17, No. 1, p. 80 (tái bản *Communications of the ACM*, 2019)
- **Tên công trình:** *Troubling Trends in Machine Learning Scholarship*
- **Phương pháp:** Phê bình phương pháp luận nghiên cứu học máy, phân loại bốn nhóm sai sót phổ biến: nhầm lẫn giải thích với suy đoán (*speculation disguised as explanation*), không tách biệt nguồn đóng góp qua **ablation study**, toán học trang trí (*mathiness*) và lạm dụng ngôn ngữ khẳng định thái quá.
- **Kết quả chính:** Đặt ra chuẩn mực biên tập học thuật cho việc thiết kế thực nghiệm loại trừ (ablation) khi kết hợp nhiều thành phần (ví dụ tách tác động của tinh chỉnh hình ảnh, dữ liệu tổng hợp, hậu hiệu chỉnh ngôn ngữ và luật nghiệp vụ) và yêu cầu diễn giải khiêm tốn đúng phạm vi bằng chứng.
- **Hạn chế:** Bài tiểu luận phương pháp luận nên không đưa ra thuật toán cụ thể hay bộ tiêu chuẩn đánh giá định lượng sẵn cho từng bài toán miền hẹp.
- **DOI / URL chính thức:** [https://doi.org/10.1145/3317287.3328534](https://doi.org/10.1145/3317287.3328534)
- **Nội dung cụ thể có thể trích dẫn:** Trích dẫn làm chuẩn mực kỷ luật học thuật cho thiết kế **Ablation Study**, tránh gán công cho kiến trúc khi phần cải thiện thực chất đến từ tiền xử lý hoặc dữ liệu, và làm chuẩn từ chối các tuyên bố "mới nhất/đầu tiên trên thế giới" khi thiếu bằng chứng so sánh toàn cầu.
