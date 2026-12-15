# Hồ sơ cơ sở lý thuyết: Nhận dạng và hiệu chỉnh văn bản hành chính tiếng Việt bằng học chuyển giao và mô hình ngôn ngữ thống kê

> **Mục đích sử dụng:** Tài liệu này hệ thống hóa nền tảng lý thuyết, công thức toán học và cơ sở phương pháp luận từ 40 công trình đã xác minh (`[R01]`–`[R40]`) để biên tập trực tiếp vào Chương 1 (Tổng quan), Chương 2 (Cơ sở lý thuyết), Chương 3 (Thiết kế phương pháp) và Chương 4 (Thiết kế thực nghiệm – đánh giá) của báo cáo khoa học. Tài liệu không trộn lẫn số liệu chạy thử nội bộ chưa kiểm chứng bên ngoài và giữ tách biệt giữa khung pháp quy hành chính (như Nghị định 30/2020/NĐ-CP) với các tài liệu khoa học tham chiếu.

---

## Phần 1. OCR, Phân tích Ảnh Tài liệu (DIA) và Đặc thù Văn bản Hành chính Tiếng Việt

### 1.1. Phân tầng giữa Document Image Analysis (DIA) và OCR

Theo tổng quan kinh điển của Nagy `[R01]`, bài toán số hóa văn bản không đồng nhất với phép nhận dạng ký tự thuần túy. **Phân tích ảnh tài liệu (Document Image Analysis — DIA)** bao gồm hai nhánh phối hợp liên tiếp:
1. **Xử lý và phân tích cấu trúc (Layout & Geometric Analysis):** Tiền xử lý điểm ảnh (nắn nghiêng, khử nhiễu nền, cân bằng chiếu sáng), phát hiện vùng chữ, phân đoạn thành khối/dòng và xác định thứ tự đọc (reading order) để chuyển ảnh hai chiều $I \in \mathbb{R}^{H \times W \times C}$ thành chuỗi vùng văn bản có thứ tự logic.
2. **Nhận dạng quang học ký tự (Optical Character Recognition — OCR) và hậu xử lý ngôn ngữ:** Ánh xạ từng vùng ảnh dòng chữ sang chuỗi ký tự rời rạc trong bảng chữ cái $\Sigma$, sau đó phục hồi cấu trúc từ ngữ, câu chữ và siêu dữ liệu nghiệp vụ.

Từ góc nhìn lịch sử hệ thống, các động cơ OCR thế hệ đầu như Tesseract `[R02]` vận hành theo đường ống tách rời từng bước: nhị phân hóa thích nghi kiểu Otsu, trích xuất thành phần liên thông (connected components), khớp đường cơ sở (baseline fitting), chia cắt ký tự (character segmentation) và phân lớp thích nghi hai lượt kết hợp kiểm tra từ điển. Khảo sát của Chen và cộng sự `[R03]` chỉ ra rằng bước chuyển sang học sâu đã thay thế phần chia cắt ký tự dễ gãy bằng nhận dạng chuỗi đầu-cuối (end-to-end sequence recognition), nơi đặc trưng thị giác liên tục và ngữ cảnh tuần tự được học đồng thời.

### 1.2. Đặc thù kỹ thuật và ngôn ngữ của văn bản hành chính tiếng Việt

Tổng quan gần đây về phân tích và nhận dạng tài liệu tiếng Việt (`[R06]`, tiền ấn phẩm arXiv) cùng các bộ chuẩn thực địa tiếng Việt (`[R04]`, `[R05]`) làm rõ bốn đặc thù tạo ra sự khác biệt giữa văn bản hành chính tiếng Việt với bài toán OCR tiếng Anh phổ thông:

1. **Hệ thống dấu phụ và dấu thanh chồng tầng dày đặc:** Chữ Quốc ngữ kết hợp nguyên âm gốc với tối đa hai tầng dấu (dấu mũ/móc `â, ă, ê, ô, ơ, ư` và dấu thanh huyền, sắc, hỏi, ngã, nặng). Trên ảnh quét cỡ chữ 13–14 pt hoặc văn bản nén thấp (115–150 dpi), các dấu nhỏ phía trên (`´`, `` ` ``, `?`, `~`) rất dễ mờ nhòa, dính vào dòng trên, còn dấu nặng (`.`) dưới chân chữ dễ bị rụng hoặc hòa với đường kẻ bảng/gạch chân. Khi chỉ thiếu dữ liệu hoặc mất cân bằng dấu, mô hình thị giác dễ nhầm `ổ` $\leftrightarrow$ `ỗ` $\leftrightarrow$ `ố`, `bổ` $\leftrightarrow$ `bỗ` hoặc `đ` $\leftrightarrow$ `d`.
2. **Thể thức hành chính chuẩn hóa nhưng giàu thực thể ngoài từ điển phổ thông:** Văn bản hành chính Việt Nam tuân theo quy chuẩn trình bày nghiêm ngặt về quốc hiệu (`CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM`), tên cơ quan ban hành viết hoa toàn bộ, số/ký hiệu văn bản (`07/2023/TT-BNNPTNT`), địa danh–ngày tháng, trích yếu nội dung (`V/v ...`), nơi nhận và chữ ký/con dấu đỏ chồng đè lên vùng chữ cuối trang. Những cụm như số hiệu viết tắt không dấu (`UBND`, `BNNPTNT`, `TT-BLĐTBXH`) hay tên cơ quan viết hoa toàn bộ vừa có tần suất cao theo khuôn hành chính, vừa rất nhạy cảm trước các bộ lọc từ điển cứng `[R04]` hoặc hiện tượng trôi kiểu chữ hoa–thường khi tinh chỉnh.
3. **Suy giảm chất lượng quét đa dạng trong thực tế lưu trữ:** Tài liệu đến thường trải qua nhiều thế hệ in–đóng dấu–quét–nén (mờ cạnh Gauss, nhiễu hạt, nghiêng trang, cong dòng do gáy sách, chiếu sáng không đều hoặc vết bẩn lề kiểu photocopy `[R21]`). Tiền xử lý hình thái học mạnh (như nhị phân hóa cứng hay đóng/mở nét quá tay) có thể cải thiện ảnh nhiễu cho OCR cổ điển `[R02]`, nhưng đồng thời làm phình nét hoặc mất dấu thanh tiếng Việt trên ảnh vốn đã sạch `[R20]`.
4. **Tính đơn âm tiết tách rời khoảng trắng và lỗi từ có thật (Real-word errors):** Trong tiếng Việt, ranh giới đơn vị chính tả cơ bản là **âm tiết (tiếng)** cách nhau bằng khoảng trắng. Một sai sót chỉ 1 dấu thanh hoặc 1 nét chữ thường không tạo ra chuỗi ký tự vô nghĩa mà biến ngay thành một âm tiết tiếng Việt hoàn toàn hợp lệ khác (ví dụ: `cùng` $\to$ `cúng`, `đến` $\to$ `đết` hoặc `đền`, `hội` $\to$ `hỏi`) `[R31]`, `[R34]`. Điều này khiến việc kiểm tra từ điển đơn lập là không đủ và đòi hỏi mô hình ngôn ngữ theo ngữ cảnh `[R23]`.

---

## Phần 2. Kiến trúc Học sâu cho Phát hiện và Nhận dạng Văn bản

### 2.1. Khung bốn giai đoạn nhận dạng chuỗi chữ (STR)

Baek và cộng sự `[R10]` chứng minh rằng hầu hết các mô hình nhận dạng chữ bằng học sâu đều quy về bộ khung thống nhất gồm 4 giai đoạn:
1. **Transformation (Biến đổi hình học):** Hiệu chỉnh phối cảnh hoặc biến dạng cong (ví dụ Thin-Plate Spline — TPS); đối với văn bản công văn đã tách dòng và nắn nghiêng, bước này thường có thể tinh giản để tránh làm méo dấu phụ.
2. **Feature Extraction (Trích xuất đặc trưng):** Chuyển ảnh đầu vào đã chuẩn hóa kích thước $I \in \mathbb{R}^{H_0 \times W_0 \times C}$ thành bản đồ đặc trưng không gian $V \in \mathbb{R}^{h \times w \times d}$.
3. **Sequence Modeling (Mô hình hóa chuỗi):** Chuyển cột đặc trưng $V = [v_1, v_2, \dots, v_w]$ thành biểu diễn ngữ cảnh hai chiều $H = [h_1, \dots, h_w]$ qua BiLSTM `[R08]` hoặc Transformer Encoder `[R09]`.
4. **Prediction (Giải mã chuỗi ký tự):** Sinh chuỗi đầu ra $Y = (y_1, \dots, y_T)$ qua ánh xạ CTC song song `[R08]` hoặc bộ giải mã tự hồi quy chú ý (Attention/Transformer Decoder) `[R09]`, `[R11]`.

### 2.2. CNN, VGG và mô hình CRNN + CTC

Mạng tích chập sâu họ **VGG** của Simonyan và Zisserman `[R07]` đặt nền móng cho việc xếp chồng các bộ lọc kích thước nhỏ $3 \times 3$ (stride 1, padding 1) kèm chuẩn hóa theo lô (Batch Normalization — `VGG19-BN`), cho phép tăng độ sâu biểu diễn phân cấp mà vẫn giữ trường tiếp nhận cục bộ đủ mịn để phân biệt các nét mảnh như dấu sắc, dấu hỏi hay nét móc chữ `ư, ơ`. Trong bài toán nhận dạng dòng chữ, do chiều rộng $W_0 \gg H_0$, các lớp gộp cực đại ở tầng sâu được thiết kế bất đối xứng (stride $2 \times 1$ theo chiều cao–chiều rộng) nhằm nén chiều cao xuống $h = 1$ trong khi bảo toàn độ phân giải ngang $w$ làm trục thời gian cho chuỗi ký tự `[R08]`, `[R15]`.

Kiến trúc **CRNN** của Shi và cộng sự `[R08]` nối tiếp CNN với mạng hồi quy hai chiều (BiLSTM) và lớp phiên mã **Connectionist Temporal Classification (CTC)**. CTC giải bài toán căn chỉnh không nhãn bằng cách đưa thêm ký hiệu trống $\epsilon$ (blank) và tối ưu hóa xác suất biên trên mọi đường dẫn hợp lệ $\pi$ rút gọn về nhãn đúng $Y$:
$$P(Y \mid X) = \sum_{\pi \in \mathcal{B}^{-1}(Y)} \prod_{t=1}^{w} y_{\pi_t}^t$$
Ưu điểm của CTC là giải mã song song không tự hồi quy, đạt tốc độ suy luận rất cao `[R10]`, `[R13]`, `[R14]`. Tuy nhiên, vì CTC giả định các bước thời gian độc lập có điều kiện, khả năng tận dụng ràng buộc ngôn ngữ tầm xa yếu hơn các bộ giải mã tự hồi quy có cơ chế chú ý `[R03]`, `[R08]`.

### 2.3. Transformer OCR và sự đánh đổi giữa VietOCR với TrOCR

Kiến trúc **Transformer** `[R09]` thay thế hoàn toàn hồi quy tuần tự bằng cơ chế **Scaled Dot-Product Attention**:
$$\mathrm{Attention}(Q, K, V) = \mathrm{softmax}\left(\frac{QK^\top}{\sqrt{d_k}}\right)V$$
Khi áp dụng vào OCR, bộ mã hóa (Encoder) thực hiện tự chú ý trên chuỗi đặc trưng thị giác kèm mã hóa vị trí (Positional Encoding), còn bộ giải mã (Decoder) thực hiện chú ý chéo (Cross-Attention) giữa trạng thái ký tự đã sinh $y_{<t}$ với chuỗi đặc trưng ảnh để dự đoán phân phối ký tự tiếp theo $P(y_t \mid y_{<t}, V)$, tối ưu hóa bằng hàm mất mát Cross-Entropy.

Trong thực hành nhận dạng văn bản đa ngôn ngữ và tiếng Việt có hai đại diện kiến trúc tiêu biểu:
- **TrOCR `[R11]`:** Kết hợp trực tiếp bộ mã hóa thị giác thuần Transformer tiền huấn luyện (BEiT/DeiT chia ảnh thành các patch) với bộ giải mã ngôn ngữ Transformer tiền huấn luyện (RoBERTa), đạt độ chính xác cao trên IAM và SROIE nhưng đòi hỏi kích thước mô hình lớn (62M–558M tham số), tiêu tốn VRAM và độ trễ suy luận cao khi xử lý văn bản công văn nhiều dòng.
- **VietOCR (`vgg_transformer` vs `vgg_seq2seq`) `[R15]`:** Kết hợp xương sống CNN gọn nhẹ (`VGG19-BN`, bảo toàn cấu trúc không gian mịn của dấu tiếng Việt) với bộ mã hóa–giải mã Transformer (`vgg_transformer`) hoặc Attention Seq2Seq (`vgg_seq2seq`), được tiền huấn luyện chuyên biệt trên xấp xỉ 10 triệu ảnh dòng chữ tiếng Việt. Thực nghiệm công bố bởi tác giả `[R15]` cho thấy `vgg_transformer` nâng độ chính xác toàn chuỗi lên 0,8800 (so với 0,8701 của `vgg_seq2seq`), đổi lại thời gian suy luận chậm hơn khoảng 7 lần (86 ms so với 12 ms mỗi ảnh dòng trên GPU GTX 1080Ti) do giải mã tự hồi quy Transformer qua nhiều lớp chú ý.

### 2.4. Differentiable Binarization (DBNet) và hệ sinh thái PaddleOCR

Trong giai đoạn phát hiện vùng chữ (text detection), các phương pháp phân đoạn ngữ nghĩa truyền thống sinh bản đồ xác suất $P \in [0, 1]^{H \times W}$ rồi áp dụng ngưỡng nhị phân cứng:
$$B_{i,j} = \begin{cases} 1 & \text{nếu } P_{i,j} \ge t, \\ 0 & \text{ngược lại.} \end{cases}$$
Phép bước nhảy này không khả vi, nên quá trình lan truyền ngược không thể tối ưu trực tiếp ranh giới nhị phân. Liao và cộng sự `[R12]` đề xuất **Differentiable Binarization (DBNet)** bằng cách thay bước nhảy cứng bằng hàm xấp xỉ khả vi trơn (dạng sigmoid có độ dốc lớn $k$, mặc định $k=50$) kết hợp đồng thời với một **bản đồ ngưỡng thích nghi học được** $T \in [0,1]^{H \times W}$:
$$\hat{B}_{i,j} = \frac{1}{1 + \exp\big(-k(P_{i,j} - T_{i,j})\big)}$$
Mạng được huấn luyện với hàm mất mát đa nhiệm trên ba đầu ra:
$$L = L_s + \alpha L_b + \beta L_t$$
trong đó $L_s$ và $L_b$ là hàm mất mát nhị phân (Balanced Cross-Entropy) cho bản đồ xác suất $P$ và bản đồ nhị phân xấp xỉ $\hat{B}$, còn $L_t$ là sai số $L_1$ cho bản đồ ngưỡng $T$ trong vùng biên chữ. Nhờ ranh giới nhị phân đã sắc nét ngay trong quá trình học, khâu hậu xử lý chỉ cần lấy ngưỡng đơn giản trên $P$ (hoặc $\hat{B}$) và mở rộng lại đa giác co hẹp bằng **thuật toán cắt đa giác Vatti** với khoảng bù $D' = \frac{A \times r'}{L}$ (diện tích $A$, chu vi $L$, tỷ lệ bù $r'$).

Hệ thống công nghiệp **PP-OCR `[R13]`** và bản nâng cấp **PP-OCRv3 `[R14]`** sử dụng DBNet làm bộ phát hiện chuẩn (cải tiến với `LK-PAN` và `RSE-FPN` ở PP-OCRv3) đi kèm bộ phân loại hướng chữ và bộ nhận dạng CTC nhẹ (`CRNN` ở PP-OCR, `SVTR-LCNet` ở PP-OCRv3). Trong ngữ cảnh công văn tiếng Việt, mô hình **lai ghép** tách đôi vai trò — dùng bộ dò **DBNet của PaddleOCR** để định vị và cắt khung dòng (khai thác độ ổn định hình học của DBNet) nhưng giao cho **VietOCR đã thích nghi miền** nhận dạng chuỗi ký tự tiếng Việt `[R05]`, `[R14]`, `[R15]` — là một hướng tổ hợp thực dụng có cơ sở khoa học rõ ràng, đặc biệt khi bổ sung biên an toàn quanh hộp bao (tránh cắt mất dấu thanh trên/dưới) và bước tách dòng quá dài.

```mermaid
flowchart LR
    I["Ảnh trang văn bản quét"] --> P["Tiền xử lý có kiểm soát (nắn nghiêng / giữ raw song song)"]
    P --> D["Phát hiện vùng dòng chữ (DBNet / PaddleOCR)"]
    D --> C["Cắt dòng + nới biên dấu thanh + lọc tỉ lệ"]
    C --> R["Nhận dạng chuỗi tiếng Việt (VietOCR VGG-Transformer fine-tuned)"]
    R --> G["Tầng kiểm tra & hậu hiệu chỉnh thống kê (Noisy Channel + SymSpell + N-gram)"]
    G --> O["Văn bản chuẩn hóa & cờ cảnh báo vùng nghi ngờ"]
```

---

## Phần 3. Học chuyển giao, Thích nghi Miền, Dữ liệu Tổng hợp và Tăng cường Dữ liệu

### 3.1. Cơ sở lý thuyết học chuyển giao và thích nghi miền

Theo định nghĩa chuẩn hóa của Pan và Yang `[R16]`, một **miền (domain)** $\mathcal{D} = \{\mathcal{X}, P(X)\}$ gồm không gian đặc trưng $\mathcal{X}$ và phân bố biên $P(X)$, còn một **tác vụ (task)** $\mathcal{T} = \{\mathcal{Y}, f(\cdot)\}$ gồm không gian nhãn $\mathcal{Y}$ và hàm dự đoán $f(X) = P(Y \mid X)$. Khi chuyển từ bộ trọng số nền VietOCR (miền nguồn $\mathcal{D}_S$: ảnh chữ Việt phổ thông tổng hợp quy mô 10 triệu dòng `[R15]`) sang nhận dạng công văn hành chính Việt Nam (miền đích $\mathcal{D}_T$: ảnh quét thể thức phông Times New Roman, bảng biểu, dấu thanh/chữ hoa đặc thù), không gian nhãn ký tự gần như giữ nguyên ($\mathcal{Y}_S \approx \mathcal{Y}_T$), nhưng phân bố ảnh đầu vào và phân bố chuỗi nhãn thay đổi rõ rệt: $P_S(X) \neq P_T(X)$ và $P_S(Y) \neq P_T(Y)$. Đây chính xác là bài toán **Học chuyển giao quy nạp / Thích nghi miền có giám sát (Supervised Domain Adaptation)** `[R16]`.

Ben-David và cộng sự `[R17]` thiết lập cận trên lý thuyết cho sai số tổng quát hóa trên miền đích $\epsilon_T(h)$ đối với mọi giả thuyết $h \in \mathcal{H}$:
$$\epsilon_T(h) \le \epsilon_S(h) + \frac{1}{2} d_{\mathcal{H}\Delta\mathcal{H}}(\mathcal{D}_S, \mathcal{D}_T) + \lambda^*$$
trong đó $d_{\mathcal{H}\Delta\mathcal{H}}(\mathcal{D}_S, \mathcal{D}_T)$ đo độ lệch phân bố giữa hai miền thông qua khả năng phân biệt của lớp giả thuyết $\mathcal{H}$, và $\lambda^* = \min_{h \in \mathcal{H}} [\epsilon_S(h) + \epsilon_T(h)]$ là sai số kết hợp lý tưởng. Hai hệ quả trực tiếp rút ra từ định lý này và các thực nghiệm học sâu của Yosinski và cộng sự `[R18]` gồm:
1. **Không thể chỉ tối ưu trên ảnh tổng hợp thuần túy:** Nếu $d_{\mathcal{H}\Delta\mathcal{H}}$ giữa ảnh tổng hợp sạch và bản quét thực tế còn lớn, việc giảm $\epsilon_S(h)$ trên tập tổng hợp không đảm bảo giảm $\epsilon_T(h)$ trên ảnh thật; cần bổ sung một lượng mẫu miền đích có nhãn ($\alpha$-mixing nguồn–đích `[R17]`) để trực tiếp thu hẹp sai số đích.
2. **Tinh chỉnh phối hợp với tốc độ học nhỏ:** Yosinski và cộng sự `[R18]` chứng minh rằng các tầng tích chập đầu mang đặc trưng cạnh/nét tổng quát có thể tái sử dụng tốt, nhưng việc đóng băng cứng các tầng trung gian dễ phá vỡ tính **đồng thích nghi (co-adaptation)** giữa các nơ-ron kế cận; do đó, tinh chỉnh toàn mạng (hoặc mở khóa sau khởi tạo) với tốc độ học nhỏ và lịch trình điều chỉnh phù hợp giúp triệt tiêu sụt giảm tối ưu mà không xóa mất tri thức thị giác đã học ở miền nguồn.
3. **Phòng chống chuyển giao âm (Negative Transfer) và trôi phân bố nhãn $P(Y)$:** Khi bộ dữ liệu tinh chỉnh quá lệch về chữ thường so với phân bố thực tế của phần tiêu đề/tên cơ quan viết hoa toàn bộ trong công văn, mô hình sẽ dịch chuyển phân phối tiên nghiệm giải mã $P(Y)$ theo hướng "hạ chữ hoa" (case regression) — một biểu hiện điển hình của chuyển giao âm cục bộ `[R16]` do mất cân bằng dữ liệu đích.

### 3.2. Dữ liệu tổng hợp (Synthetic Data) và tăng cường dữ liệu mô phỏng quét

Jaderberg và cộng sự `[R19]` chứng minh qua bộ **MJSynth** (9 triệu ảnh từ từ điển 90.000 từ) rằng dữ liệu tổng hợp giúp giải quyết cơn khát dữ liệu của mạng sâu và mở rộng độ phủ từ vựng mà chi phí gán nhãn bằng tay gần bằng không. Tuy nhiên, đối với tài liệu hành chính, bài toán nằm ở hai phía:
- **Khoảng cách tổng hợp–thực tế (Sim-to-Real Gap):** Shorten và Khoshgoftaar `[R20]` nhấn mạnh nguyên tắc **bảo toàn nhãn (label-preserving augmentation)** — mọi phép biến đổi ảnh không được làm thay đổi bản chất ngữ nghĩa của nhãn. Với OCR tiếng Việt, xoay góc quá lớn, lật hình hoặc lọc hình thái học mạnh dễ làm rụng hoặc dính dấu thanh.
- **Mô phỏng suy giảm vật lý tài liệu:** Groleau và cộng sự `[R21]` qua thư viện **Augraphy** chỉ ra rằng tăng cường dữ liệu cho tài liệu phải mô phỏng đúng chuỗi suy giảm vật lý thực tế gồm ba pha: *pha mực* (nhòe, thiếu mực, thấm mặt sau), *pha giấy* (vân giấy, ố màu, nếp gấp) và *pha thiết bị quét/in* (mờ quang học, nhiễu hạt cảm biến, bóng lề, méo cong dòng, tăng nét giả tạo khi photocopy nhiều thế hệ). Khi phối hợp **ảnh dòng thật cắt bằng neo chuỗi (anchor-aligned real lines)** với **ảnh tổng hợp mang từ vựng hành chính & cân bằng tỷ lệ chữ hoa**, mô hình nhận dạng vừa nắm được đặc trưng vật lý của giấy–mực thật `[R17]`, `[R21]`, vừa tránh suy giảm độ phủ từ vựng hiếm `[R19]`.

---

## Phần 4. Hiệu chỉnh Hậu OCR bằng Mô hình Ngôn ngữ Thống kê và Kênh Nhiễu

### 4.1. Bản chất bài toán hậu OCR và rủi ro "sửa quá tay"

Theo khảo sát của Nguyen và cộng sự `[R33]` cùng tổng kết cuộc thi ICDAR 2019 về hậu OCR `[R32]`, một hệ thống hậu hiệu chỉnh hoàn chỉnh gồm ba bước: **(1) Phát hiện lỗi (Error Detection)** $\to$ **(2) Sinh ứng viên (Candidate Generation)** $\to$ **(3) Xếp hạng / Lựa chọn (Candidate Ranking / Selection)**.

Hai phát hiện thực nghiệm quan trọng định hướng lựa chọn kiến trúc hậu OCR:
1. **Phân biệt lỗi phi từ điển (Non-word) và lỗi từ có thật sai ngữ cảnh (Real-word):** Lỗi phi từ điển (sai cấu tạo âm tiết tiếng Việt hoặc không nằm trong từ điển) dễ phát hiện với độ chính xác rất cao, nhưng trên văn bản tiếng Việt hiện đại, một tỷ lệ lớn lỗi OCR rơi vào dạng *biến đổi dấu thanh hoặc ký tự tương đồng tạo thành từ có thật khác* `[R31]`, `[R34]`, bắt buộc phải có mô hình ngôn ngữ xét ngữ cảnh trái–phải `[R23]`.
2. **Rủi ro sửa quá tay (Over-correction) trong miền CER thấp:** Rigaud và cộng sự `[R32]` và khảo sát `[R33]` cảnh báo rằng khi đầu ra OCR gốc đã khá sạch (CER chỉ vài phần trăm), các mô hình tự động viết lại không ràng buộc (như seq2seq/NMT thuần) có thể biến đổi sai các thực thể đúng như tên cơ quan, địa danh, thuật ngữ hiếm hoặc số ký hiệu văn bản, khiến tổng lỗi tăng lên thay vì giảm. Vì vậy, với văn bản hành chính có tính pháp lý cao, tiếp cận **tách tầng phát hiện theo mức tin cậy (cảnh báo lỗi chắc chắn vs nghi ngờ)** kết hợp **bỏ qua có quy tắc (whitelist số hiệu, viết tắt, tên riêng)** an toàn và kiểm toán được hơn so với tự động ghi đè mù quáng `[R32]`, `[R33]`.

### 4.2. Mô hình Kênh Nhiễu (Noisy Channel Model)

Kernighan, Church và Gale `[R22]` đặt nền móng cho **Mô hình Kênh Nhiễu** trong sửa lỗi chính tả, sau đó được Mays, Damerau và Mercer `[R23]` mở rộng sang ngữ cảnh câu bằng N-gram, và Kolak cùng Resnik `[R30]` chuyên biệt hóa cho kênh lỗi thị giác của OCR.

Giả sử từ/âm tiết đúng ẩn là $c \in \mathcal{V}$ và chuỗi OCR quan sát được là $x$ (trong ngữ cảnh trái–phải $w_{\text{trước}}, w_{\text{sau}}$). Theo định lý Bayes, phương án sửa tối ưu hậu nghiệm (MAP) là:
$$\hat{c} = \arg\max_{c \in \mathcal{C}(x)} P(c \mid x, \text{ngữ cảnh}) = \arg\max_{c \in \mathcal{C}(x)} P(c \mid \text{ngữ cảnh}) \cdot P(x \mid c)$$
Chuyển sang thang logarit để tránh tràn số dưới (underflow) và đưa vào hệ số cân bằng $\gamma > 0$ giữa hai nguồn thông tin `[R26]`:
$$\hat{c} = \arg\max_{c \in \mathcal{C}(x)} \Big[ \log P_{LM}(c \mid \text{ngữ cảnh}) + \gamma \log P_{\text{kênh}}(x \mid c) \Big]$$
Nếu mô hình hóa xác suất kênh lỗi giảm theo hàm mũ của khoảng cách biến đổi thị giác $\mathrm{dist}_{\text{OCR}}(x, c)$ (tức $\log P_{\text{kênh}}(x \mid c) \propto -\mathrm{dist}_{\text{OCR}}(x, c)$), hàm mục tiêu trở thành bài toán tối đa hóa điểm liên hợp tuyến tính dễ hiệu chỉnh:
$$\hat{c} = \arg\max_{c \in \mathcal{C}(x)} \Big[ \log P_{LM}(c \mid \text{ngữ cảnh}) - \gamma \cdot \mathrm{chiPhí}_{\text{OCR}}(x, c) \Big]$$
Với lớp từ có thật sai ngữ cảnh ($x \in \mathcal{V}$), chỉ kích hoạt cảnh báo/đề xuất sửa sang $c \neq x$ khi độ lợi điểm liên hợp vượt ngưỡng quyết định $\theta > 0$ để kiểm soát chặt tỷ lệ báo nhầm (false positive rate) `[R23]`, `[R32]`.

### 4.3. Mô hình ngôn ngữ N-gram và làm trơn Laplace – Jelinek–Mercer

Theo quy tắc dây chuyền và giả định Markov bậc $n-1$ `[R26]`, xác suất của một chuỗi âm tiết $W = (w_1, w_2, \dots, w_N)$ được xấp xỉ qua tích xác suất điều kiện $n$-gram:
$$P(W) \approx \prod_{i=1}^{N} P(w_i \mid w_{i-n+1}^{i-1})$$
Trong mô hình ngôn ngữ bigram âm tiết tiếng Việt ($n=2$), ước lượng hợp lý cực đại (MLE) $P_{\text{MLE}}(w_i \mid w_{i-1}) = \frac{c(w_{i-1}, w_i)}{c(w_{i-1})}$ đối mặt với **tính thưa dữ liệu (data sparsity)**: nhiều cặp âm tiết hoàn toàn đúng ngữ nghĩa nhưng chưa xuất hiện trong ngữ liệu huấn luyện sẽ nhận xác suất $0$, phá vỡ tích xác suất logarit.

Hai kỹ thuật làm trơn cốt lõi giải quyết vấn đề này gồm:
1. **Làm trơn Laplace (Add-one / Add-$\delta$ Smoothing) `[R25]`, `[R26]`:** Cộng thêm hằng số $\delta > 0$ (với Laplace chuẩn $\delta = 1$) vào mọi bộ đếm để đảm bảo không có xác suất bằng 0 trên từ vựng kích thước $|\mathcal{V}|$:
$$P_{\text{Laplace}}(w) = \frac{c(w) + \delta}{\sum_{v \in \mathcal{V}} c(v) + \delta |\mathcal{V}|}$$
Chen và Goodman `[R25]` chứng minh thực nghiệm rằng dùng Laplace trực tiếp cho các bảng $n$-gram bậc cao ($n \ge 2$) trên từ vựng lớn sẽ phân bổ quá nhiều khối lượng xác suất sang các cặp chưa từng gặp, làm xấu perplexity. Ngược lại, dùng Laplace ở tầng phân phối nền **unigram $P_1(w)$** lại rất hiệu quả và ổn định số học.
2. **Làm trơn nội suy tuyến tính Jelinek–Mercer `[R24]`, `[R25]`:** Trộn tuyến tính ước lượng hợp lý cực đại bậc cao với phân phối đã làm trơn bậc thấp theo tham số trọng số $\lambda \in [0, 1]$:
$$P_{JM}(w_i \mid w_{i-1}) = \lambda \frac{c(w_{i-1}, w_i)}{c(w_{i-1})} + (1 - \lambda) P_1(w_i)$$
(Với ngữ cảnh bigram chưa xuất hiện $c(w_{i-1}) = 0$, biểu thức quy gọn tự nhiên về $(1 - \lambda)P_1(w_i)$). Khi xét cả **ngữ cảnh hai phía** $(w_{i-1}, w_{i+1})$ xung quanh vị trí nghi lỗi $c$ theo tinh thần `[R23]` và giả định độc lập có điều kiện cục bộ giữa chuyển tiếp trái và phải, điểm ngôn ngữ logarit của ứng viên $c$ được tính đối xứng:
$$\log P_{LM}(c \mid w_{i-1}, w_{i+1}) \approx \log P_{JM}(c \mid w_{i-1}) + \log P_{JM}(w_{i+1} \mid c)$$
Siêu tham số $\lambda$ được tối ưu bằng tìm kiếm lưới trên tập thẩm định (validation) để cực tiểu hóa **Perplexity** `[R24]`, `[R25]`, đồng thời giữ được cấu trúc mô hình cực kỳ gọn nhẹ (dưới 1 MB JSON), không cần GPU lúc suy luận.

### 4.4. Khoảng cách Levenshtein có trọng số và chỉ mục SymSpell

**Weighted Levenshtein Distance:** Khoảng cách Levenshtein cổ điển `[R27]` gán chi phí đồng nhất bằng 1 cho mọi phép thêm, xóa, thay thế ký tự. Wagner và Fischer `[R28]` cung cấp thuật toán quy hoạch động tổng quát cho phép định nghĩa hàm chi phí theo từng cặp thao tác $w_{\text{sub}}(a, b), w_{\text{del}}(a), w_{\text{ins}}(b) \ge 0$:
$$D(i, j) = \min \begin{cases} D(i-1, j) + w_{\text{del}}(x_i) \\ D(i, j-1) + w_{\text{ins}}(y_j) \\ D(i-1, j-1) + w_{\text{sub}}(x_i, y_j) \end{cases}$$
với điều kiện $w_{\text{sub}}(a, a) = 0$. Đối với kênh lỗi OCR tiếng Việt `[R30]`, `[R31]`, `[R34]`, chi phí thay thế được thiết kế bất đối xứng theo tương đồng thị giác:
- Sai khác **chỉ ở dấu thanh** (ví dụ `ồ` $\leftrightarrow$ `ỗ`, `á` $\leftrightarrow$ `à`) hoặc **đổi dấu mũ/móc** (`a` $\leftrightarrow$ `â`, `d` $\leftrightarrow$ `đ`): chi phí thấp (ví dụ 0,5).
- **Nhầm nét đa ký tự / hình dạng gần** (`rn` $\leftrightarrow$ `m`, `cl` $\leftrightarrow$ `d`, `c` $\leftrightarrow$ `e`, `0` $\leftrightarrow$ `o`): chi phí trung bình (ví dụ 0,7) nhờ mở rộng phép thay thế cụm ký tự trong hàm truy hồi Wagner–Fischer.
- Các phép biến đổi khác: chi phí chuẩn 1,0.

**SymSpell (Symmetric Delete Spelling Correction) `[R29]`:** Nếu tính Weighted Levenshtein trực tiếp giữa từ nghi lỗi $x$ với toàn bộ từ điển $\mathcal{V}$, độ phức tạp mỗi truy vấn là $O(|\mathcal{V}| \cdot |x| \cdot \bar{L})$. Thuật toán **SymSpell** của Garbe `[R29]` loại bỏ việc sinh biến thể thêm/thay thế lúc truy vấn bằng tính chất đối xứng: mọi biến đổi trong khoảng cách chỉnh sửa $\le d$ giữa chuỗi $x$ và từ điển $c$ đều tương đương với sự tồn tại của một chuỗi con chung $s$ thu được bằng cách **chỉ xóa tối đa $d$ ký tự** từ $x$ và **chỉ xóa tối đa $d$ ký tự** từ $c$. Tại bước lập chỉ mục ngoại tuyến, chỉ mục băm lưu ánh xạ từ các chuỗi xóa của từ điển tới các mục từ gốc; tại thời điểm chạy, hệ thống chỉ sinh các chuỗi xóa của $x$ và tra bảng băm trong thời gian gần như $O(1)$.

Đối với tiếng Việt, áp dụng SymSpell trực tiếp trên **bộ khung không dấu** (strip dấu phụ và dấu thanh trước khi lập chỉ mục xóa 1 ký tự) kết hợp chuẩn hóa vị trí dấu cổ điển/hiện đại (`hoà` $\equiv$ `hòa`) giúp giảm mạnh kích thước chỉ mục mà vẫn thu hồi được các biến thể lỗi dấu thanh lẫn lỗi thiếu/nhầm ký tự nền `[R29]`, `[R31]`, sau đó dùng Weighted Levenshtein `[R28]` và điểm N-gram `[R24]` để xếp hạng chính xác danh sách ứng viên rút gọn.

---

## Phần 5. Chỉ số Đánh giá và Nghi thức Thực nghiệm Khoa học

### 5.1. Hệ thống chỉ số đánh giá OCR và Hậu OCR

1. **CER và WER (Character / Word Error Rate) `[R36]`:** Dựa trên khoảng cách chỉnh sửa tối thiểu `[R27]`, `[R28]` giữa chuỗi giả thuyết OCR và chuỗi chuẩn (ground truth) sau bước chuẩn hóa văn bản bắt buộc (Unicode NFC, khoảng trắng, quy ước chữ hoa/dấu câu `[R36]`):
$$\mathrm{CER} = \frac{S_c + D_c + I_c}{N_c}, \qquad \mathrm{WER} = \frac{S_w + D_w + I_w}{N_w}$$
trong đó $S, D, I$ lần lượt là số phép thay thế, xóa, chèn ở cấp ký tự ($c$) hoặc cấp từ ($w$), và $N_c, N_w$ là tổng số ký tự hoặc từ trong chuỗi tham chiếu. Cần tách bạch đo CER/WER **cấp dòng** (đánh giá riêng bộ nhận dạng) khỏi đo **cấp trang** (phản ánh sai số cộng dồn của cả phát hiện vùng chữ và sắp thứ tự đọc) `[R36]`.

2. **Precision, Recall và $F_1$ `[R35]`:** Vì trên 90–95% âm tiết trong đầu ra OCR thông thường là đúng, chỉ số Accuracy tổng thể bị méo nghiêm trọng bởi lớp âm chiếm đa số `[R35]`. Để đánh giá khâu phát hiện lỗi hậu OCR và trích xuất trường siêu dữ liệu nghiệp vụ, cần dùng bộ ba chỉ số trên lớp dương (từ lỗi / trường hợp lệ):
$$\mathrm{Precision} = \frac{TP}{TP + FP}, \qquad \mathrm{Recall} = \frac{TP}{TP + FN}, \qquad F_1 = \frac{2 \cdot \mathrm{Precision} \cdot \mathrm{Recall}}{\mathrm{Precision} + \mathrm{Recall}}$$
kèm chỉ số vận hành **tỷ lệ báo nhầm trên 1.000 từ sạch (False Positives per 1,000 tokens)** và độ chính xác gợi ý **Top-$k$** (Top-1, Top-3) cho khâu sửa lỗi `[R32]`, `[R35]`.

3. **Perplexity (`PPL`) `[R25]`, `[R26]`:** Dùng làm chỉ số đánh giá nội sinh (intrinsic evaluation) cho mô hình ngôn ngữ N-gram và chọn siêu tham số làm trơn $\lambda$ trên tập validation trước khi ghép vào hàm mục tiêu sửa lỗi:
$$\mathrm{PPL}(W) = P(w_1 w_2 \dots w_N)^{-1/N} = \exp\left( -\frac{1}{N} \sum_{i=1}^{N} \log P(w_i \mid w_{i-n+1}^{i-1}) \right)$$
Perplexity càng thấp biểu thị mô hình ngôn ngữ gán xác suất dự báo càng cao (bất định thấp) cho văn bản hành chính sạch chưa từng thấy. Tuy nhiên, như Jurafsky và Martin `[R26]` lưu ý, tối ưu Perplexity chỉ là đánh giá nội sinh và luôn cần xác chứng lại bằng đánh giá ngoại sinh (extrinsic evaluation) qua $F_1$ phát hiện lỗi và CER/WER sau hiệu chỉnh.

### 5.2. Phòng chống Data Leakage, Bootstrap cụm, Ablation Study và Đánh giá Độc lập

Để các kết quả thực nghiệm OCR và hậu hiệu chỉnh đáng tin cậy, bốn nguyên tắc phương pháp luận sau phải được tuân thủ nghiêm ngặt:

1. **Chống rò rỉ dữ liệu (Data Leakage) theo cấu trúc tài liệu và thời gian `[R39]`:** Kapoor và Narayanan `[R39]` chỉ ra hai nguồn rò rỉ hủy hoại tính tái lập là chia tách dữ liệu không tôn trọng cấu trúc phụ thuộc (non-independence) và rò rỉ tiền xử lý/từ điển. Trong OCR công văn tiếng Việt:
   - Các dòng cắt từ **cùng một văn bản** dùng chung máy quét, độ phân giải, phông chữ và cụm tiêu ngữ–thể thức lặp lại; các câu trong **cùng một văn bản quy phạm** cũng lặp khuôn mẫu. Do đó, chia ngẫu nhiên theo dòng hay theo câu chắc chắn gây rò rỉ `[R39]`.
   - Tập huấn luyện, tập thẩm định (dev/val) và tập kiểm thử (test) **bắt buộc phải chia theo đơn vị văn bản độc lập (document-level split)**. Nếu tập tổng hợp được sinh từ toàn bộ văn bản gốc mà quên loại trừ các văn bản nằm trong tập dev/test, n-gram văn bản kiểm thử sẽ rò rỉ vào nhãn tổng hợp, làm số đo trên tập dev trở nên lạc quan giả tạo.
   - Chuẩn cao nhất là đóng băng một **tập đánh giá độc lập hoàn toàn (untouched/temporal held-out set)** chỉ gồm các văn bản ban hành sau mốc thời gian của toàn bộ kho huấn luyện, khóa mã băm (SHA-256) và cố định mọi tham số, luật hậu xử lý trước khi chạy đánh giá một lần duy nhất `[R39]`, `[R40]`.

2. **Ước lượng khoảng tin cậy bằng Bootstrap theo cụm văn bản `[R37]`, `[R38]`:** Theo lý thuyết bootstrap của Efron `[R37]` và kiểm định ghép cặp (paired bootstrap resampling) của Koehn `[R38]`, vì CER/WER hay $F_1$ toàn tập là thống kê tỷ số phi tuyến và các dòng trong cùng một tài liệu có tương quan nội bộ cao, khoảng tin cậy 95% (ví dụ $B = 10.000$ lần lấy mẫu có hoàn lại) phải thực hiện **lấy mẫu lại ở cấp văn bản (document-level cluster bootstrap)** thay vì cấp dòng hay cấp ký tự. Cách làm này cho phép kiểm định xem mức cải thiện giữa hai mô hình có ổn định trên nhiều văn bản khác nhau hay chỉ do một vài tệp nhiễu cực đoan chi phối.

3. **Nghiên cứu loại trừ (Ablation Study) có kiểm soát `[R10]`, `[R40]`:** Theo phê bình của Lipton và Steinhardt `[R40]` cùng chuẩn đối chuẩn của Baek và cộng sự `[R10]`, khi một hệ thống kết hợp nhiều thành phần (tiền xử lý OpenCV vs ảnh gốc `raw`, bộ phát hiện DBNet, bộ nhận dạng VietOCR tinh chỉnh với ảnh thật + ảnh tổng hợp cân bằng chữ hoa, và hậu hiệu chỉnh Noisy Channel + N-gram), không được phép tuyên bố cải thiện cho một thành phần đơn lẻ nếu thiếu phép thử loại trừ cô lập từng yếu tố trên **đúng cùng một tập dữ liệu, cùng quy chuẩn chuẩn hóa Unicode và cùng bộ lọc** `[R36]`, `[R40]`. Cụ thể:
   - Cần cô lập tác động của **tiền xử lý ảnh (`raw` vs `OpenCV`)** riêng cho từng kiến trúc OCR.
   - Cần đối chiếu lần lượt **Baseline nền $\to$ Fine-tuning ảnh thật/tổng hợp $\to$ Cân bằng phân bố chữ hoa** trên cùng tập kiểm thử độc lập để lượng hóa chính xác phần đóng góp và tác dụng phụ (regression) của từng bước.
   - Cần báo cáo đối chứng từng tầng hậu hiệu chỉnh (**Chỉ từ điển + luật âm tiết** vs **+ Mô hình ngôn ngữ N-gram ngữ cảnh & Noisy Channel**) để thấy rõ sự đánh đổi giữa Precision và Recall `[R32]`, `[R35]`.
