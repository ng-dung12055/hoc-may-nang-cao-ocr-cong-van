# Soát chính tả chữ OCR tiếng Việt — mô hình kênh nhiễu + bigram âm tiết

Bài tập môn Học máy, xây trên hệ thống quản lý công văn OCR của đề tài NCKH.

**Bài toán.** OCR (Tesseract, PaddleOCR + VietOCR) đọc công văn vẫn sai vài phần trăm ký tự:
mất dấu (`bổ` → `bỗ`), nhầm nét (`rn` ↔ `m`), lẫn số vào chữ (`ph0ng`), chèn từ lạ
(`XÃ HỌ HỘI`). Cần chỉ ra **chữ nào sai, sai kiểu gì, nên sửa thành gì**, rồi tô đỏ ngay
trên ảnh trang như tính năng "OCR suspects" của Adobe Scan.

## Phương pháp

Mô hình kênh nhiễu (noisy channel):

```
ĉ = argmax_c  log P(c | từ trước, từ sau)  −  γ · chiPhí(chữ OCR, c)
              └──── mô hình ngôn ngữ ────┘     └─ mô hình lỗi OCR ─┘
```

| Thành phần | Cách làm | Tệp |
| --- | --- | --- |
| Luật âm tiết | Âm đầu + vần + thanh của tiếng Việt (c/k, g/gh, ng/ngh, vần tắc -c/-ch/-p/-t chỉ mang sắc/nặng). Bắt lỗi không cần dữ liệu: `Mớc`, `nghành`, `tiêt` | `src/app/services/amTietTiengViet.ts` |
| Mô hình ngôn ngữ | Bigram **âm tiết** nội suy Jelinek-Mercer: `P(w\|p) = λ·c(p,w)/c(p) + (1−λ)·P₁(w)`, `P₁` làm trơn Laplace. Khoá từ điển bỏ vị trí dấu (`hoà` = `hòa`) | `huan_luyen_chinh_ta.py` |
| Mô hình lỗi | Levenshtein có trọng số: đổi thanh 0,5 · đổi mũ/móc (a↔â, d↔đ) 0,5 · nhầm nét (rn↔m, c↔e, cl↔d) 0,7 · còn lại 1 | `src/app/services/moHinhChinhTa.ts` |
| Sinh ứng viên | Chỉ mục kiểu SymSpell trên bộ khung không dấu (xoá 1 ký tự) cho từ có thật; quét toàn từ điển cho chữ đã chắc sai | như trên |
| Phát hiện | 4 tầng: ký tự lạ → sai cấu tạo âm tiết → ngoài từ điển → **từ có thật sai ngữ cảnh** (chênh điểm > θ) | `src/app/services/kiemTraChinhTa.ts` |

Bỏ qua có chủ đích: số hiệu văn bản (`2653/UBCK-QLCB`), chữ viết tắt không dấu (`UBND`),
tên riêng viết hoa giữa câu (chỉ báo cam, không xét ngữ cảnh — corpus văn bản quy phạm
ít tên người, địa danh).

## Dữ liệu

- Corpus: 1.189 văn bản hành chính, quy phạm (`du_lieu/corpus.txt` + `du_lieu/ban_go/*.txt`),
  ~3 triệu lượt âm tiết.
- **Chia theo văn bản** 80/10/10 (không chia theo câu — văn bản hành chính lặp khuôn,
  chia theo câu thì câu gần y hệt nằm cả hai bên).
- Tập val/test **có nhãn** sinh bằng cách bơm lỗi kiểu OCR vào câu sạch, tỉ lệ 6% số từ:
  đổi dấu thanh 35%, đổi mũ/móc 25%, nhầm nét 25%, thêm/bớt chữ 15%. Khoảng 22% lỗi
  rơi trúng một từ có thật (`cùng` → `cúng`) — loại chỉ bắt được nhờ ngữ cảnh.

## Huấn luyện & chọn siêu tham số

| Siêu tham số | Chọn trên val bằng | Kết quả |
| --- | --- | --- |
| λ (nội suy) | perplexity, lưới 0…0,95 | **λ = 0,95** — perplexity val 483 (unigram) → 43,9 |
| γ, θ | F1 tầng ngữ cảnh, lưới 5×8, ràng buộc precision ≥ 0,5 | **γ = 4, θ = 3** |

Perplexity trên test: unigram **545,7** → bigram **58,4**. Tỉ lệ từ ngoài từ điển trên test: 1,12%.

## Kết quả trên tập test (3.000 câu, 4.062 lỗi, chưa từng dùng khi học/chọn tham số)

| Cấu hình | Precision | Recall | F1 | Gợi ý đúng top-1 | top-3 | Báo nhầm / 1.000 từ |
| --- | --- | --- | --- | --- | --- | --- |
| A. Từ điển + luật âm tiết | 0,998 | 0,765 | 0,866 | 96,8% | 99,2% | 0,07 |
| **B. A + ngữ cảnh bigram** | 0,939 | **0,939** | **0,939** | 97,1% | 99,3% | 3,39 |

- Tầng ngữ cảnh nâng recall từ 76,5% lên 93,9%: lỗi rơi trúng từ có thật từ **0%** lên
  84% (đổi thanh), 87% (đổi mũ), 55% (nhầm nét), 44% (thêm/bớt chữ). Đổi lại precision
  giảm 6 điểm — vì vậy các lỗi tầng này tô **cam** ("nghi ngờ") chứ không tô đỏ.
- Chữ tô **đỏ** đúng 99,9% (2.990/2.992); chữ tô cam đúng 77%.
- Văn bản sạch hoàn toàn: báo nhầm 3,5 chỗ / 1.000 từ.

Trên 7 công văn OCR thật (`services/ocr-service/tests/fixtures`, không có nhãn từng từ)
bắt được các lỗi như `NÔI→NỘI`, `HÒI→HỘI`, `đết→đến`, `ịnh→định`, `hoat→hoạt`,
`dúng→đúng`, `vôn→vốn`, `quyến→quyết`; báo nhầm chủ yếu ở tên công ty/địa danh
(`Hancorp`, `Plaza`, `Thịnh`) — đều ở mức cam. Chi tiết: `ket_qua_danh_gia.json`.

**Giới hạn.** Tập test là lỗi *mô phỏng*; chưa có tập OCR thật gắn nhãn từng từ để đo
precision/recall trên phân bố lỗi thật. Bigram chỉ nhìn một từ hai bên nên không bắt
được lỗi cần ngữ cảnh xa. Từ điển thiên về văn bản quy phạm.

## Chạy lại

```bash
python training/chinh_ta/huan_luyen_chinh_ta.py   # ~25s: học mô hình, sinh val/test có nhãn
node scripts/danh-gia-chinh-ta.mjs                 # ~70s: chọn γ, θ trên val; đo trên test
node scripts/build-test-bundles.mjs && node tests/unit/kiem-tra-chinh-ta.test.mjs
```

Mô hình ra `public/models/chinh-ta-vi.json` (~760 KB), trình duyệt chỉ tải khi mở tab
soát chính tả. Đánh giá chạy **chính mã TypeScript** của trình duyệt (đóng gói qua
esbuild), không phải bản chép lại bằng Python.

## Trên giao diện

Tiếp nhận công văn → chạy OCR → khung bên trái, tab **Soát chính tả**:

- Ảnh trang 1, chữ sai khoanh **đỏ**, chữ nghi ngờ khoanh **cam** (gồm cả chữ Tesseract
  tự báo độ tin cậy < 60%). Đường Tesseract có toạ độ từng từ; đường máy chủ chỉ có
  khung dòng nên vị trí từ được ước theo số ký tự.
- Toàn văn: chữ sai gạch sóng đỏ. Bấm vào → loại lỗi, lý do, 3 gợi ý, ô sửa tay, "Bỏ qua".
- "Sửa nhanh N lỗi đỏ": thay mọi chữ đỏ bằng gợi ý đầu. Bản OCR thô vẫn được giữ để hậu kiểm.
