# Hướng dẫn sử dụng Kho tài liệu tham khảo và Hồ sơ cơ sở lý thuyết

Thư mục `output/nghien_cuu_co_so_ly_thuyet/` lưu trữ bộ tài liệu nền tảng phục vụ viết báo cáo khoa học về đề tài **Nhận dạng và hiệu chỉnh văn bản hành chính tiếng Việt bằng học chuyển giao và mô hình ngôn ngữ thống kê**.

## 1. Cấu trúc tệp trong thư mục

| Tệp | Vai trò | Đối tượng sử dụng trong báo cáo |
|---|---|---|
| [`01_kho_tai_lieu_tham_khao.md`](./01_kho_tai_lieu_tham_khao.md) | Kho 40 tài liệu tham khảo gốc đã xác minh DOI/URL (`[R01]`–`[R40]`), đầy đủ tác giả, năm, phương pháp, kết quả thật, hạn chế và đoạn trích dẫn đề xuất | Mục Tài liệu tham khảo & kiểm tra chéo luận cứ khi viết |
| [`02_ho_so_co_so_ly_thuyet.md`](./02_ho_so_co_so_ly_thuyet.md) | Hồ sơ cơ sở lý thuyết học thuật chia 5 phần lớn với đầy đủ công thức LaTeX, sơ đồ Mermaid và trích dẫn chặt chẽ `[R01]`–`[R40]` | Chương 1 (Tổng quan), Chương 2 (Cơ sở lý thuyết), Chương 3 (Phương pháp), Chương 4 (Nghi thức đánh giá) |
| [`03_bang_so_sanh_va_khoang_trong_nghien_cuu.md`](./03_bang_so_sanh_va_khoang_trong_nghien_cuu.md) | 3 bảng so sánh tổng hợp nghiên cứu liên quan, 5 khoảng trống nghiên cứu cụ thể và hướng dẫn hiệu chỉnh tuyên bố khoa học | Chương 1 (Tổng quan nghiên cứu liên quan & Tính cấp thiết) và Chương 5 (Thảo luận & Hạn chế) |
| [`references.bib`](./references.bib) | Kho 40 mục BibTeX tương ứng 1–1 với `[R01]`–`[R40]`, sẵn sàng biên dịch LaTeX hoặc nhập Zotero/BibDesk | Biên soạn LaTeX / trích dẫn tự động |

---

## 2. Bản đồ ghép nối nhanh vào các chương của báo cáo

| Chương / Mục trong báo cáo | Nguồn trích chính trong bộ hồ sơ | Tài liệu trọng yếu |
|---|---|---|
| **Chương 1 — Đặt vấn đề & Tổng quan nghiên cứu** | `02` (Phần 1), `03` (Bảng 1–2, Khoảng trống 1–5, Hiệu chỉnh tuyên bố) | `[R01]`–`[R06]`, `[R10]`, `[R15]`, `[R31]`–`[R34]` |
| **Chương 2.1 — Kiến trúc Phát hiện & Nhận dạng OCR** | `02` (Phần 2: Khung STR 4 giai đoạn, VGG, CRNN, Transformer, DBNet, PaddleOCR, VietOCR) | `[R07]`–`[R15]` |
| **Chương 2.2 — Học chuyển giao & Dữ liệu tổng hợp/suy giảm** | `02` (Phần 3: Pan–Yang, Ben-David, Yosinski, MJSynth, Augmentation, Augraphy) | `[R16]`–`[R21]` |
| **Chương 2.3 — Hậu hiệu chỉnh thống kê** | `02` (Phần 4: Noisy Channel, N-gram, Laplace & Jelinek–Mercer, Weighted Levenshtein, SymSpell) | `[R22]`–`[R30]` |
| **Chương 3 / 4 — Thiết kế Đánh giá & Liêm chính thực nghiệm** | `02` (Phần 5: CER, WER, Precision, Recall, $F_1$, Perplexity, Data Leakage, Cluster Bootstrap, Ablation Study), `03` (Bảng 3) | `[R10]`, `[R25]`, `[R26]`, `[R35]`–`[R40]` |

---

## 3. Ma trận kiểm chứng độ phủ 13 chủ đề trọng tâm

| STT | Chủ đề yêu cầu | Vị trí trình bày trong `02_ho_so_co_so_ly_thuyet.md` | Mã trích dẫn phủ trực tiếp |
|---:|---|---|---|
| 1 | OCR và Document Image Analysis | Phần 1.1 – 1.2 | `[R01]`, `[R02]`, `[R03]`, `[R04]`, `[R05]`, `[R06]` |
| 2 | CNN, VGG và Transformer OCR | Phần 2.1 – 2.3 | `[R07]`, `[R08]`, `[R09]`, `[R10]`, `[R11]`, `[R15]` |
| 3 | Differentiable Binarization trong phát hiện vùng chữ | Phần 2.4 | `[R12]`, `[R13]`, `[R14]` |
| 4 | PaddleOCR và VietOCR | Phần 2.3 – 2.4 | `[R13]`, `[R14]`, `[R15]` |
| 5 | Transfer Learning và Domain Adaptation | Phần 3.1 | `[R16]`, `[R17]`, `[R18]` |
| 6 | Synthetic Training Data và Data Augmentation | Phần 3.2 | `[R19]`, `[R20]`, `[R21]` |
| 7 | Noisy Channel Model | Phần 4.2 | `[R22]`, `[R23]`, `[R26]`, `[R30]` |
| 8 | N-gram Language Model | Phần 4.3 | `[R23]`, `[R24]`, `[R25]`, `[R26]` |
| 9 | Jelinek–Mercer và Laplace Smoothing | Phần 4.3 | `[R24]`, `[R25]`, `[R26]` |
| 10 | Weighted Levenshtein Distance và SymSpell | Phần 4.4 | `[R27]`, `[R28]`, `[R29]` |
| 11 | OCR Post-correction | Phần 4.1 – 4.4 | `[R30]`, `[R31]`, `[R32]`, `[R33]`, `[R34]` |
| 12 | CER, WER, Precision, Recall, F1 và Perplexity | Phần 5.1 | `[R25]`, `[R26]`, `[R35]`, `[R36]` |
| 13 | Data leakage, bootstrap, ablation study và đánh giá độc lập | Phần 5.2 | `[R10]`, `[R37]`, `[R38]`, `[R39]`, `[R40]` |

---

## 4. Quy tắc liêm chính khoa học khi sử dụng bộ hồ sơ

1. **Không trộn dữ liệu trích dẫn:** Chỉ đưa các con số đã được kiểm chứng từ tài liệu gốc khi trích dẫn công trình ngoài; mọi số liệu chạy trên công văn Việt Nam của đề tài cần gắn nhãn rõ là kết quả thực nghiệm của hệ thống tự thực hiện kèm kích thước mẫu và điều kiện đo.
2. **Phân biệt cấp độ nguồn:** Khi trích dẫn ba báo cáo/tiền ấn phẩm trên arXiv (`[R06]`, `[R13]`, `[R14]`) hoặc hai kho mã nguồn chính thức (`[R15]`, `[R29]`), cần ghi đúng bản chất nguồn (tiền ấn phẩm arXiv / báo cáo kỹ thuật / kho mã nguồn chính thức) trong văn bản.
3. **Kiểm tra truy cập và bản quyền:** Khi mở hoặc tải toàn văn PDF từ DOI/URL bên ngoài (arXiv, ACL Anthology, IEEE Xplore, ACM DL, Springer), người viết cần tự kiểm tra điều khoản sử dụng và giấy phép của từng nhà xuất bản.
4. **Không tuyên bố quá mức:** Tham khảo mục 3 của [`03_bang_so_sanh_va_khoang_trong_nghien_cuu.md`](./03_bang_so_sanh_va_khoang_trong_nghien_cuu.md) trước khi viết Tóm tắt (Abstract) và Kết luận (Conclusion).
