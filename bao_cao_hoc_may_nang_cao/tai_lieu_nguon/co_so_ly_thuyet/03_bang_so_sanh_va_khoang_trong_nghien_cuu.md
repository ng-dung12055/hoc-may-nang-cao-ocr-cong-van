# Bảng so sánh các nghiên cứu liên quan, Khoảng trống nghiên cứu và Hiệu chỉnh tuyên bố khoa học

> **Ghi chú biên tập:** Các bảng dưới đây tổng hợp trực tiếp từ dữ kiện đã xác minh trong `01_kho_tai_lieu_tham_khao.md` (`[R01]`–`[R40]`). Không điền kết quả định lượng suy diễn hay số liệu chưa được nguồn gốc công bố; đối với công trình lý thuyết/khảo sát, cột kết quả nêu tóm tắt đóng góp chuẩn mực và phạm vi áp dụng.

---

## 1. Bảng so sánh các nghiên cứu liên quan

### 1.1. Bảng 1 — Kiến trúc Phát hiện, Nhận dạng chữ và Hệ thống OCR

| Mã & Công trình | Nhiệm vụ chính | Kiến trúc / Cơ chế cốt lõi | Dữ liệu & Ngôn ngữ nghiên cứu | Kết quả tiêu biểu đã công bố | Hạn chế khi áp dụng cho công văn tiếng Việt |
|---|---|---|---|---|---|
| `[R02]` Smith (2007) — *Tesseract* | OCR truyền thống | Nhị phân hóa Otsu, thành phần liên thông, baseline fitting, phân lớp thích nghi 2 lượt | Tài liệu in chủ yếu tiếng Anh (sau mở rộng đa ngữ) | Kiến trúc chuẩn mã nguồn mở thế hệ trước học sâu | Rất nhạy cảm với chất lượng scan, dễ đứt/dính dấu thanh tiếng Việt nếu tiền xử lý không phù hợp |
| `[R08]` Shi et al. (2017) — *CRNN* | Nhận dạng chuỗi ảnh | CNN + BiLSTM + CTC Loss đầu-cuối | IIIT5k, SVT, IC03, IC13 (tiếng Anh) | Vượt trội phương pháp phân tách ký tự thủ công | Giả định độc lập CTC hạn chế mô hình hóa ngữ cảnh dấu phụ tiếng Việt dài |
| `[R10]` Baek et al. (2019) — *STR Benchmark* | Chuẩn hóa khung đối chuẩn STR | Khung 4 giai đoạn (TPS – Backbone – BiLSTM – CTC/Attn) | MJSynth + SynthText; 7 tập benchmark tiếng Anh | Định lượng đánh đổi tốc độ–độ chính xác từng mô-đun; phơi bày lệch dữ liệu | Chưa khảo sát dòng chữ tiếng Việt nhiều dấu hay văn bản quét nhiều dòng sát nhau |
| `[R12]` Liao et al. (2020) — *DBNet* | Phát hiện vùng chữ (Text Detection) | Phân đoạn với hàm nhị phân hóa khả vi $\hat{B}$ và bản đồ ngưỡng $T$, co giãn Vatti | ICDAR 2015, Total-Text, MSRA-TD500 | ICDAR 2015 F-measure **87,3%**; Total-Text **84,7%** (ResNet-50); ResNet-18 thời gian thực >50–60 FPS | Thiết kế cho chữ ngoài tự nhiên; cắt dòng văn bản hành chính dễ lẹm dấu sắc/nặng nếu thiếu margin |
| `[R13]` Du et al. (2020) — *PP-OCR* | Hệ thống OCR siêu nhẹ công nghiệp | DB detector + phân loại hướng + CRNN (MobileNetV3, chưng cất, cắt tỉa) | Tiếng Trung (>6.600 ký tự), tiếng Anh/số | Kích thước bộ nhận dạng chỉ **3,5 MB** (Trung) và **2,8 MB** (Anh) | Bộ nhận dạng gốc chưa tối ưu dấu thanh/thể thức công văn tiếng Việt |
| `[R14]` Li et al. (2022) — *PP-OCRv3* | Hệ thống OCR siêu nhẹ nâng cấp | Detector (DB + LK-PAN + RSE-FPN) + SVTR-LCNet + TextRotNet + TextConAug | Bộ benchmark công nghiệp Trung, Anh và 80 ngôn ngữ | Tăng hệ thống H-mean **+5%** (Trung **+5%**, Anh **+11%**, 80 ngôn ngữ **>5%**) | Báo cáo arXiv trên tập nội bộ; độ chính xác dấu tiếng Việt trên scan mờ vẫn thua bộ nhận dạng chuyên tiếng Việt |
| `[R15]` Pham (2020) — *VietOCR* | Nhận dạng dòng chữ tiếng Việt | `VGG19-BN` + Transformer Encoder–Decoder (`vgg_transformer`) hoặc Seq2Seq (`vgg_seq2seq`) | ~10 triệu ảnh dòng tổng hợp tiếng Việt | `vgg_transformer` **0,8800** (86 ms/ảnh) vs `vgg_seq2seq` **0,8701** (12 ms/ảnh) trên GTX 1080Ti | Trọng số nền chưa thích nghi thể thức hành chính, phông 13–14pt, tiêu ngữ viết hoa và nhiễu scan thực tế |
| `[R11]` Li et al. (2023) — *TrOCR* | OCR thuần Transformer tiền huấn luyện | ViT Encoder (BEiT/DeiT) + LM Decoder (RoBERTa) | IAM Handwriting, SROIE (chủ yếu tiếng Anh) | IAM CER **2,89%–4,22%**; SROIE F1 **95,86%–96,60%** | Dung lượng lớn (62M–558M tham số), chi phí GPU cao; từ vựng/BPE mặc định chưa chuyên tiếng Việt |
| `[R04]` Nguyen et al. (2021) — *VinText* | Nhận dạng chữ Việt tự nhiên | Tích hợp từ điển hướng dẫn vào huấn luyện & suy luận (`+D`) | **VinText**: 2.000 ảnh, ~56.000 thể hiện chữ tiếng Việt | Nâng H-mean `ABCNet` từ **54,2 $\to$ 57,4** và `Mask TextSpotter v3` từ **53,4 $\to$ 68,5** | Thuộc miền ảnh cảnh tự nhiên; ràng buộc từ điển cứng dễ vướng mã số, ký hiệu văn bản |
| `[R05]` Vu et al. (2021) — *MC-OCR* | Benchmark OCR hóa đơn tiếng Việt | Pipeline đa đội (YOLOv5/CRAFT/PaddleOCR + TransformerOCR + PICK/PhoBERT) | 2.436 ảnh hóa đơn chụp di động (1.155 train) | Tác vụ KIE/OCR đạt CER tốt nhất **0,22–0,26**; IQA đạt RMSE **0,13–0,15** | Miền hóa đơn chụp tay ngắn, chưa phản ánh công văn A4 đa trang và quy tắc thể thức hành chính |

### 1.2. Bảng 2 — Phương pháp Hậu hiệu chỉnh OCR và Soát chính tả

| Mã & Công trình | Dạng lỗi mục tiêu | Mô hình lỗi (Channel / Edit) | Mô hình ngôn ngữ / Sinh ứng viên | Kết quả chính đã công bố | Điểm mạnh & Hạn chế cho văn bản hành chính tiếng Việt |
|---|---|---|---|---|---|
| `[R22]` Kernighan et al. (1990) | Lỗi phi từ điển (Non-word) | Kênh nhiễu với 4 ma trận nhầm lẫn thao tác đơn | Tiên nghiệm từ đơn lập (Unigram $P(c)$) | Đồng thuận **87%** với đánh giá đa số khi có nhiều ứng viên | Rất đơn giản nhưng không xét ngữ cảnh câu nên bỏ lọt lỗi từ có thật |
| `[R23]` Mays et al. (1991) | Lỗi từ có thật (Real-word) | Ứng viên trong 1 phép chỉnh sửa Damerau–Levenshtein | Word trigram chấm điểm xác suất ngữ cảnh câu | Phát hiện **76%** và sửa đúng **73%** lỗi đơn giản | Đặt nền tảng cho bắt lỗi từ có thật tiếng Việt; cần ngưỡng chênh $\theta$ để kìm báo nhầm |
| `[R29]` Garbe (2012) — *SymSpell* | Tăng tốc sinh ứng viên từ điển | Khoảng cách chỉnh sửa tối đa $d$ | Chỉ mục **xóa đối xứng** (Symmetric Delete) lưu bảng băm | Nhanh hơn tới **1 triệu lần** thuật toán Norvig (~29k từ, $d=3$) | Tốc độ $O(1)$ nhưng tốn RAM nếu $d$ lớn; cần đưa về **khung không dấu** trước khi lập chỉ mục tiếng Việt |
| `[R30]` Kolak & Resnik (2002) | Hậu OCR (bao gồm tách/dính nét) | Kênh nhiễu OCR tham số hóa bằng WFST | Mô hình ngôn ngữ thống kê | Vượt trội ghép từ điển edit-distance đồng nhất trên văn bản song ngữ Anh–Pháp | Mô hình hóa tốt lỗi thị giác `rn` $\leftrightarrow$ `m`, nhưng phụ thuộc dữ liệu song song OCR–GT và dễ ép sai từ ngoài từ điển |
| `[R31]` Hoang & Aw (2012) | Hậu OCR tiếng Việt không giám sát | Độ tương đồng chính tả/thị giác tiếng Việt | Luật cấu tạo âm tiết tiếng Việt + N-gram | Detection Accuracy **86%**, Correction Accuracy **71%** | Tiên phong kết hợp cấu trúc âm tiết + N-gram; chưa có whitelist số hiệu/thực thể hành chính và tỷ lệ sửa đúng còn vừa phải |
| `[R32]` Rigaud et al. (2019) — *ICDAR Post-OCR* | Thi đấu chuẩn phát hiện & sửa lỗi hậu OCR | Đa dạng (thống kê, SMT, NMT/Transformer) | Đánh giá trên 22M ký tự (10 ngôn ngữ châu Âu) | Detection $F_1$ **41%–95%**; mức giảm lỗi tối đa **44%** | Cảnh báo rõ hiện tượng **sửa quá tay** trên văn bản vốn sạch; không có tiếng Việt |
| `[R33]` Nguyen et al. (2021) | Tổng quan toàn diện hậu OCR | Phân loại chuỗi Detection $\to$ Candidate $\to$ Ranking | So sánh từ điển, Noisy Channel, SMT, NMT, BERT | Hệ thống hóa chuẩn quy trình và chỉ ra rủi ro ảo giác của seq2seq | Trọng tâm ngữ liệu lịch sử châu Âu nhiều lỗi; khẳng định cần cơ chế kiểm soát độ tin cậy |
| `[R34]` Nguyen et al. (2023) | Hậu OCR tiếng Việt không giám sát | Sinh ứng viên động từ văn bản chuẩn + tối ưu leo đồi cải tiến | N-gram huấn luyện từ văn bản chuẩn không cần cặp song song OCR–GT | Trên chữ viết tay VNOnDB-Line đạt **CER = 4,13%**, **WER = 9,47%** | Chưa thử nghiệm trên công văn in có CER gốc thấp; thiếu tầng loại trừ mã văn bản/tên cơ quan |

### 1.3. Bảng 3 — Nền tảng Học chuyển giao, Dữ liệu Tổng hợp/Suy giảm và Chuẩn mực Đánh giá

| Mã & Công trình | Lĩnh vực nền tảng | Nguyên lý / Công cụ cốt lõi | Ý nghĩa trực tiếp đối với thiết kế nghiên cứu OCR hành chính tiếng Việt |
|---|---|---|---|
| `[R16]` Pan & Yang (2010) | Học chuyển giao | Phân loại miền/tác vụ $(\mathcal{D}_S, \mathcal{T}_S) \to (\mathcal{D}_T, \mathcal{T}_T)$ và chuyển giao âm | Phân loại bài toán tinh chỉnh VietOCR là thích nghi miền có giám sát; nhận diện rủi ro trôi chữ hoa là dạng chuyển giao âm |
| `[R17]` Ben-David et al. (2010) | Lý thuyết thích nghi miền | Cận trên sai số đích theo $\epsilon_S$, $d_{\mathcal{H}\Delta\mathcal{H}}$ và phối trộn nguồn–đích | Biện minh việc phải phối hợp ảnh tổng hợp với ảnh dòng scan thật gắn nhãn thay vì chỉ dùng ảnh tổng hợp |
| `[R18]` Yosinski et al. (2014) | Khả năng chuyển giao trong mạng sâu | Thử nghiệm cắt tầng $A \to B$ vs $A \to B^+$, đồng thích nghi (co-adaptation) | Giải thích lý do mở khóa tinh chỉnh toàn mạng với learning rate nhỏ thay vì đóng băng cứng các tầng giữa |
| `[R19]` Jaderberg et al. (2014) | Dữ liệu tổng hợp OCR | Bộ sinh **MJSynth** 9 triệu ảnh / 90k từ điển | Cung cấp khuôn mẫu sinh dữ liệu tổng hợp từ corpus văn bản quy phạm để mở rộng độ phủ từ vựng hành chính |
| `[R20]` Shorten & Khoshgoftaar (2019) | Tăng cường dữ liệu ảnh | Nguyên tắc **bảo toàn nhãn** (label-preserving augmentation) | Cảnh báo loại bỏ phép biến đổi làm hỏng dấu thanh tiếng Việt; giải thích vì sao tiền xử lý quá mạnh có thể làm tăng CER |
| `[R21]` Groleau et al. (2023) — *Augraphy* | Suy giảm vật lý tài liệu | Mô phỏng 3 pha **mực – giấy – thiết bị quét/photocopy** | Định hướng mô phỏng chân thực nhiễu mờ, hạt, nền loang, cong dòng cho tài liệu văn phòng thay vì jitter màu chung |
| `[R24]` `[R25]` `[R26]` Jelinek–Mercer (1980), Chen–Goodman (1999), Jurafsky–Martin | Làm trơn N-gram & Perplexity | Laplace làm trơn $P_1(w)$, nội suy Jelinek–Mercer $P_{JM}$, tối ưu $\lambda$ theo Perplexity | Thiết lập cơ sở toán học gọn nhẹ cho mô hình ngôn ngữ bigram âm tiết tiếng Việt chạy được ngay phía trình duyệt |
| `[R27]` `[R28]` Levenshtein (1966), Wagner–Fischer (1974) | Khoảng cách chỉnh sửa có trọng số | Quy hoạch động $O(mn)$ với hàm chi phí phụ thuộc cặp thao tác | Nền tảng đồng thời cho chỉ số CER/WER và hàm chi phí kênh lỗi OCR trọng số thấp cho lỗi dấu thanh/nhầm nét |
| `[R35]` `[R36]` Sokolova–Lapalme (2009), Neudecker et al. (2021) | Chỉ số đánh giá phân loại & OCR | $P/R/F_1$ cho lớp mất cân bằng; chuẩn hóa Unicode & tách biệt CER dòng/trang | Tránh bẫy dùng Accuracy cho soát chính tả; bắt buộc chuẩn hóa NFC/vị trí dấu trước khi tính CER/WER |
| `[R37]` `[R38]` Efron (1979), Koehn (2004) | Bootstrap & kiểm định ghép cặp | Lấy mẫu lại phi tham số và Paired Bootstrap cho chỉ số phi tuyến | Bắt buộc lấy mẫu lại **theo cụm văn bản** ($B=10.000$) để tính khoảng tin cậy 95% thay vì theo từng dòng |
| `[R39]` `[R40]` Kapoor–Narayanan (2023), Lipton–Steinhardt (2019) | Liêm chính & tái lập thực nghiệm | 8 dạng Data Leakage; Ablation Study có kiểm soát; kỷ luật phát biểu | Bắt buộc chia tập theo văn bản, đóng băng tập đánh giá độc lập theo thời gian, thực hiện ablation từng biến thể |

---

## 2. Đề xuất 5 khoảng trống nghiên cứu cho OCR văn bản hành chính tiếng Việt

Dựa trên đối chiếu giữa hệ thống tài liệu tổng quan (`[R01]`–`[R40]`) và đặc thù bài toán số hóa công văn tiếng Việt, có thể xác lập năm khoảng trống nghiên cứu thực chất và khả thi:

### Khoảng trống 1: Thiếu bộ dữ liệu chuẩn và quy chuẩn đánh giá công khai cho văn bản hành chính quét theo thể thức Việt Nam
- **Bằng chứng từ tổng quan:** Các bộ dữ liệu tiếng Việt hiện có như VinText `[R04]` tập trung vào biển hiệu ngoài trời và MC-OCR `[R05]` tập trung vào hóa đơn bán lẻ chụp di động; khảo sát tiếng Việt gần đây `[R06]` cũng ghi nhận tình trạng khan hiếm tập chuẩn công khai tách riêng cho tài liệu hành chính in nhiều trang.
- **Hướng nghiên cứu:** Xây dựng quy trình tạo cặp ảnh dòng thật–nhãn đúng từ văn bản công báo/quy phạm có bản gốc điện tử và bản quét thật (nhờ neo chuỗi có ngưỡng lọc sai lệch và kiểm tra tỷ lệ rộng/ký tự), song song với bộ đánh giá tách bạch cấp dòng, cấp trang và cấp trường nghiệp vụ.

### Khoảng trống 2: Bài toán thích nghi miền với suy giảm quét thực tế và mất cân bằng phân bố kiểu chữ trong văn bản hành chính
- **Bằng chứng từ tổng quan:** Lý thuyết thích nghi miền `[R17]` và thực nghiệm mạng sâu `[R18]` cho thấy khoảng cách giữa ảnh tổng hợp sạch (`[R15]`, `[R19]`) với bản quét thật chứa suy giảm vật lý (`[R21]`) khiến mô hình nền vẫn mắc lỗi ở dấu thanh, chữ hoa toàn bộ (tên cơ quan/quốc hiệu) và nét đứt/lem mực. Đồng thời, tiền xử lý hình ảnh truyền thống `[R02]` có tác động trái chiều lên các kiến trúc hiện đại (`[R20]`).
- **Hướng nghiên cứu:** Khảo sát có kiểm soát sự phối hợp giữa **ảnh dòng quét thật đã neo nhãn** với **ảnh tổng hợp cân bằng tỷ lệ chữ hoa và từ vựng hành chính**, kết hợp đánh giá độc lập cơ chế định tuyến giữa ảnh gốc `raw` và ảnh tiền xử lý thích nghi theo từng kiến trúc OCR.

### Khoảng trống 3: Hậu hiệu chỉnh thống kê gọn nhẹ kiểm soát rủi ro "sửa quá tay" trong miền CER thấp và văn bản giàu thực thể quy phạm
- **Bằng chứng từ tổng quan:** Cuộc thi ICDAR 2019 `[R32]` và khảo sát `[R33]` cảnh báo rủi ro sửa quá tay của các mô hình tự động khi đầu ra OCR gốc đã khá chính xác, trong khi các công trình hậu OCR tiếng Việt (`[R31]`, `[R34]`) mới chủ yếu đánh giá trên văn bản phổ thông hoặc chữ viết tay có tỷ lệ lỗi cao và chưa mô hình hóa đầy đủ thực thể hành chính (số hiệu văn bản, chữ viết tắt, tên riêng).
- **Hướng nghiên cứu:** Thiết kế kiến trúc hậu hiệu chỉnh lai 4 tầng dựa trên **luật âm tiết tiếng Việt + SymSpell trên khung không dấu `[R29]` + Weighted Levenshtein cho lỗi thị giác `[R28]` + Noisy Channel kết hợp N-gram làm trơn Jelinek–Mercer/Laplace `[R22]`–`[R25]`**, phân tách ngưỡng cảnh báo hai mức (lỗi chắc chắn vs nghi ngờ ngữ cảnh) và cơ chế bỏ qua có kiểm soát cho mã văn bản/từ viết tắt hành chính để hỗ trợ người dùng hậu kiểm thay vì tự động ghi đè.

### Khoảng trống 4: Chuẩn mực chống rò rỉ dữ liệu và kiểm định thống kê theo cụm tài liệu trong bài toán văn bản quy phạm lặp khuôn
- **Bằng chứng từ tổng quan:** Kapoor và Narayanan `[R39]` chứng minh rò rỉ dữ liệu từ chia tách sai đơn vị phụ thuộc là nguyên nhân phổ biến gây thổi phồng hiệu năng trong hàng trăm công trình học máy, còn Koehn `[R38]` và Efron `[R37]` nhấn mạnh sự cần thiết của kiểm định bootstrap ghép cặp. Tuy nhiên, đặc thù văn bản hành chính có tính lặp khuôn câu chữ rất cao giữa các điều khoản và bảng giá nên rất dễ xảy ra rò rỉ ngầm qua tập corpus tổng hợp.
- **Hướng nghiên cứu:** Áp dụng đồng bộ giao thức kiểm toán n-gram ký tự giữa tập tổng hợp với tập kiểm định, tách tập nghiêm ngặt ở cấp văn bản, đóng băng tập đánh giá độc lập theo mốc thời gian sau ngày thu thập tập huấn luyện (temporal held-out set), và báo cáo khoảng tin cậy 95% qua *document-level cluster bootstrap*.

### Khoảng trống 5: Kết nối bài toán nhận dạng chuỗi với trích xuất siêu dữ liệu nghiệp vụ và khả năng kiểm toán đầu-cuối
- **Bằng chứng từ tổng quan:** Nagy `[R01]` và Neudecker và cộng sự `[R36]` nhấn mạnh khoảng cách giữa chất lượng nhận dạng dòng chữ đơn lẻ với chất lượng trích xuất cấp trang do lỗi phân vùng, thứ tự đọc và chữ viết tay xen kẽ (ví dụ ngày tháng viết tay hay dấu chữ ký số đè lên phần tiêu đề).
- **Hướng nghiên cứu:** Nghiên cứu cơ chế kiểm định hợp lệ theo định dạng trường (field guard), đồng thuận đa động cơ và đánh giá tác động của cải thiện CER cấp dòng lên $F_1$ trích xuất các trường nghiệp vụ hành chính (số ký hiệu, ngày ban hành, cơ quan ban hành, trích yếu).

---

## 3. Hiệu chỉnh tuyên bố khoa học (Scientific Claim Calibration)

Để đảm bảo chuẩn mực học thuật theo `[R39]` và `[R40]`, khi viết báo cáo và thảo luận kết quả tuyệt đối tuân thủ bảng đối chiếu phát biểu sau:

| Phát biểu KHÔNG ĐƯỢC PHÉP DÙNG (Vượt quá bằng chứng) | Phát biểu ĐƯỢC PHÉP DÙNG (Khiêm tốn, kiểm chứng được) |
|---|---|
| *"Nghiên cứu đầu tiên trên thế giới giải quyết OCR văn bản hành chính tiếng Việt."* | *"Theo tổng quan tài liệu của chúng tôi, bài toán tinh chỉnh nhận dạng gắn với kiểm toán rò rỉ dữ liệu và hậu hiệu chỉnh thống kê cho văn bản hành chính tiếng Việt theo thể thức quy chuẩn còn ít chuẩn đánh giá công khai; nghiên cứu này đề xuất một quy trình thực nghiệm minh bạch cho miền tài liệu này."* |
| *"Mô hình mới đạt độ chính xác tuyệt đối / vượt trội mọi mô hình OCR và VLM hiện đại."* | *"Trên tập đánh giá độc lập theo thời gian gồm X văn bản sạch thuộc miền công văn/văn bản quy phạm trung ương, quy trình thích nghi miền giúp giảm CER mức dòng từ A% xuống B% (khoảng tin cậy bootstrap 95%: [L, U]), đồng thời giữ chi phí triển khai gọn nhẹ cho môi trường máy chủ/trình duyệt."* |
| *"Tiền xử lý OpenCV luôn cải thiện độ chính xác OCR cho mọi mô hình."* | *"Thực nghiệm loại trừ cho thấy tác động của tiền xử lý phụ thuộc vào từng kiến trúc nhận dạng và chất lượng ảnh đầu vào; do đó hệ thống cần cơ chế đánh giá và chọn nhánh ảnh có kiểm soát thay vì áp dụng cố định một phép biến đổi."* |
| *"Bộ soát chính tả giải quyết triệt để mọi lỗi OCR tiếng Việt."* | *"Trên tập kiểm thử lỗi OCR mô phỏng và mẫu văn bản thực tế, mô hình kênh nhiễu kết hợp bigram âm tiết cải thiện Recall phát hiện lỗi (bao gồm lỗi từ có thật sai ngữ cảnh) đi kèm sự đánh đổi có kiểm soát về Precision, với giới hạn chính là ngữ cảnh lân cận một từ hai phía và phụ thuộc vào độ phủ từ vựng miền."* |
| *"Sử dụng lại số liệu tổng hợp/tập phát triển có rò rỉ như bằng chứng tổng quát hóa."* | *"Khi kiểm toán phát hiện sự trùng lặp n-gram với tập tổng hợp trên tập phát triển, kết quả trên tập phát triển chỉ được báo cáo như bằng chứng hiệu chỉnh nội bộ, còn mọi kết luận tổng quát hóa được rút ra trên tập đánh giá độc lập đóng băng theo thời gian."* |
