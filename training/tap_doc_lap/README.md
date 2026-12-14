# Tập kiểm tra độc lập (untouched test set)

Trả lời hai yêu cầu phản biện:

1. **Rò rỉ dữ liệu kiểm định.** Con số CER 0,98% của bài báo đo trên 5 văn bản vừa dùng
   để *chọn* mô hình, vừa bị lọt *chữ* vào ảnh tổng hợp đem huấn luyện.
2. **Đo trích xuất trường.** Cần Precision / Recall / F1 cho số ký hiệu, ngày ban hành,
   cơ quan ban hành, trích yếu — không chỉ CER mức dòng.

## 1. Rò rỉ trên tập phát triển — đo được, không còn là "chưa kiểm"

`training/soat_trung_lap.py` so chữ của từng dòng kiểm định với 23.214 nhãn huấn luyện
đã dùng (`gop/nhan_huanluyen.txt`), theo n-gram 20 ký tự, không phân biệt hoa thường
(bộ sinh viết hoa 25% số dòng). Chạy trên cả hai tập — tập độc lập (mục 2) là ĐỐI
CHỨNG cho biết mức trùng "tự nhiên" của văn bản pháp quy mới
(`soat_trung_lap_dev.json`, `soat_trung_lap_doc_lap.json`):

| Dòng thân bài nằm trọn trong nhãn TỔNG HỢP đã huấn luyện | Tập phát triển (5 VB) | Tập độc lập (12 VB) |
| --- | --- | --- |
| mọi dòng | **73,4%** | 7,7% |
| dòng dài ≥ 40 ký tự | **25,8%** | 1,1% |
| độ phủ trung bình, dòng dài | 60,1% | 19,7% |
| ảnh tổng hợp (≥ 40 ký tự) CHỈ có thể dựng từ bản gõ của tập | **371** | 0 |

Hàng cuối đếm nhãn tổng hợp nằm trong bản gõ của một văn bản kiểm định mà không có ở
bất kỳ tệp corpus nào khác — những ảnh ấy chỉ có thể sinh ra từ chính văn bản đó. (Đếm
thô "nhãn nằm trong bản gõ" không dùng được: tập độc lập, không thể rò, vẫn ra 1.326
so với 939 của tập phát triển, vì câu chữ pháp lý chung có ở mọi văn bản.)

Đường rò là corpus → ảnh tổng hợp: `bo_du_lieu_chuan.py corpus` gom **mọi** tệp TXT, kể
cả TXT của 5 văn bản để riêng. Thêm một phát hiện về thành phần tập: văn bản
9-2023-TTBLDTBXH chiếm 76,2% số dòng nhưng là **bảng kê** — dòng trung bình 19,8 ký tự,
77,8% số dòng lặp y hệt dòng khác ("loại thông dụng trên thị trường" xuất hiện 318 lần).

## 2. Thiết kế tập độc lập

**Tách theo thời gian.** Mọi TXT làm corpus có từ 2026-06-04. Tập này chỉ gồm văn bản
**ban hành từ 2026-06-15 đến 2026-09-25** — chưa tồn tại lúc dựng corpus, nên không thể
nằm trong ảnh thật, ảnh tổng hợp hay lượt chọn mô hình nào.

**Cùng nguồn, chỉ khác thời gian.** Bản quét từ vanban.chinhphu.vn, đúng nguồn và định
dạng của `data/OCR` (mỗi trang một ảnh JPEG ~200 dpi, trang đầu có tem chữ ký số).

| Nhóm | Số văn bản | Nội dung | Dùng để |
| --- | --- | --- | --- |
| A | 12 | 2 Nghị định (Chính phủ) + 10 Thông tư của 5 bộ — 6 cơ quan ban hành, có bản DOCX trên Công báo | CER mức dòng (cùng quy trình Bảng 1) + đo trường |
| B | 8 | Công văn quét (trích yếu "V/v") | đo trường |
| C | 57 | **mọi** công văn, thông báo, công điện quét còn lại trong khoảng thời gian | đo trường (mở rộng) |

Nhóm A + B là **tập độc lập 20 văn bản** theo khuyến nghị phản biện; nhóm C lấy hết chứ
không bốc mẫu nên không có chỗ cho chọn lọc.

**Quy tắc chọn cố định trước khi chạy mô hình**, ghi trong `danh_muc.json` cùng hạt giống
ngẫu nhiên và SHA-256 từng PDF/DOCX (`quet_scan.py` kiểm lại SHA-256 trước khi quét).
Mô hình đem đo là trọng số đã chọn từ trước (lần 2); **không sửa mô hình, cấu hình dịch
vụ OCR hay luật bóc tách trường dựa trên kết quả tập này.**

## 3. Nhãn

- **Chữ đối chiếu (nhóm A):** DOCX của Công báo — nguồn độc lập với bản quét. Nhãn dòng
  dựng bằng `gom_dong_that.py` đúng như tập phát triển (neo difflib, ngưỡng lệch 0,10),
  nên con số đặt cạnh Bảng 1 được. Ngưỡng này bỏ các dòng mô hình NỀN đọc lệch quá 10% —
  một thiên lệch chọn mẫu có sẵn ở cả hai tập, phải ghi rõ khi báo cáo.
- **Nhãn trường (`nhan_truong.json`):** giá trị khởi đầu là metadata do cơ quan ban hành
  công bố; người soát đối chiếu từng trường với ảnh đầu trang 1 và ghi **đúng như bản in**
  (không nhìn kết quả OCR). 77/77 văn bản khớp metadata ở số ký hiệu, cơ quan, trích yếu
  (chỉ khác trình bày); C37 để trống ngày trên bản in nên nhãn ngày của nó là *vắng mặt*.
  **Việc còn lại của nhóm:** một thành viên soát lại độc lập rồi ghi tên vào `nguoiSoat`.

## 4. Tái lập

```bash
# Dựng tập (đã chạy; data/OCR_doc_lap nằm ngoài git)
python training/tap_doc_lap.py gom && python training/tap_doc_lap.py tai
python training/tap_doc_lap.py cong-bao && python training/tap_doc_lap.py chon

# Nhóm A: đúng quy trình tập phát triển — mô hình nền, giải mã tham lam, ảnh nhúng
docker run -d --name qlcv_dl_nen -p 8040:8000 -e VIETOCR_BEAMSEARCH=0 \
    nckh-project2-qlcv-ocr-cks-ocr-service:latest
python training/quet_scan.py --danh-muc training/tap_doc_lap/danh_muc.json --nhom A \
    --ra data/OCR_doc_lap/quet_nen --dich-vu http://127.0.0.1:8040
python training/gom_dong_that.py --quet data/OCR_doc_lap/quet_nen --ra data/OCR_doc_lap/dong_that
python training/do_moc.py --tap data/OCR_doc_lap/dong_that --ra data/OCR_doc_lap/do_moc/doc_lap_nen.json
python training/do_moc.py --tap data/OCR_doc_lap/dong_that --trong-so training/ket_qua/ban_truoc_hoa.pth \
    --ra data/OCR_doc_lap/do_moc/doc_lap_lan1.json
python training/do_moc.py --tap data/OCR_doc_lap/dong_that --trong-so training/ket_qua/vgg_transformer_hanhchinh.pth \
    --ra data/OCR_doc_lap/do_moc/doc_lap_lan2.json
python training/phan_tich_cer.py --ten tap_doc_lap --mo-hinh nen=... lan1=... lan2=... \
    --ra training/tap_doc_lap/ket_qua_dong_doc_lap.json
python training/soat_trung_lap.py --tap data/OCR_doc_lap/dong_that --ban-go data/OCR_doc_lap/quet_nen

# Đo trường: cấu hình triển khai — trọng số lần 2, beam search, ảnh dựng 144 dpi, mọi trang.
# 5 container x 4 luồng (i7-14700K, 20 nhân): 4,9 trang/phút. Đừng dồn quá số nhân — 5 x 6
# luồng từng làm mỗi trang chậm từ 48 s lên 119 s vì OpenMP chờ các nhân E chậm hơn.
for i in 0 1 2 3 4; do docker run -d --name qlcv_dl_sx$i --restart unless-stopped -p 803$i:8000 \
    -e OMP_NUM_THREADS=4 -v "$PWD/services/ocr-service/trong_so:/trong_so:ro" \
    nckh-project2-qlcv-ocr-cks-ocr-service:latest; done
python training/quet_scan.py --danh-muc training/tap_doc_lap/danh_muc.json --nhom A B C --moi-trang \
    --dung-anh-dpi 144 --trang-dau-truoc --ra data/OCR_doc_lap/quet_truong \
    --dich-vu http://127.0.0.1:8030 http://127.0.0.1:8031 http://127.0.0.1:8032
# thêm máy cho mẻ đang chạy: tiến trình thứ hai quét ngược, hai bên gặp nhau ở giữa
python training/quet_scan.py ... --dao-nguoc --dich-vu http://127.0.0.1:8033 http://127.0.0.1:8034
node scripts/build-test-bundles.mjs && node scripts/danh-gia-truong.mjs
```

Mẻ quét bị ngắt (máy khởi động lại lúc 01:01 ngày 28/9 khi mới xong 227/775 trang) thì chạy
lại đúng lệnh: trang đã có `.json` được bỏ qua, tệp chỉ ghi qua tệp tạm rồi mới đổi tên nên
không có kết quả dở dang.

**Không dùng GPU cho số liệu bài báo.** `services/ocr-service/Dockerfile.gpu` dựng cùng mã
nguồn, cùng phiên bản thư viện (pip freeze của ảnh CPU) nhưng chạy CUDA. So trên 12 trang
(`training/so_sanh_cpu_gpu.py`, kết quả `so_sanh_cpu_gpu.json`): 10 trang giống từng ký tự,
2 trang lệch 4/1.117 dòng (chữ số viết tay trong dấu ĐẾN, ô số trong bảng). Nhanh hơn 2-3 lần
nhưng không phải hệ thống như khi triển khai, nên chỉ để dành cho các mẻ quét thăm dò.

## 5. Kết quả — nhận dạng dòng

Cùng quy trình, cùng mã đo (`do_moc.py`, giải mã tham lam như Bảng 1 của bài báo),
khoảng tin cậy 95% lấy mẫu lại theo VĂN BẢN (`phan_tich_cer.py`, 10.000 lượt):

| | Tập phát triển (5 VB, 2.316 dòng) | Tập độc lập (12 VB, 1.816 dòng) |
| --- | --- | --- |
| Mô hình nền — CER | 1,28% [0,34–1,91] | 0,48% [0,36–0,60] |
| Lần 1 — CER | 0,94% [0,16–1,47] | 0,11% [0,08–0,15] |
| **Lần 2 (đã chọn) — CER** | **0,98% [0,14–1,56]** | **0,07% [0,04–0,11]** |
| Lần 2 — WER / đúng nguyên dòng | 3,36% / 81,52% | 0,28% / 97,03% |
| Nền → lần 2: ΔCER ghép cặp | −0,30 điểm [−0,83; −0,16], 5/5 VB tốt lên | −0,41 điểm [−0,53; −0,28], 12/12 VB tốt lên |
| Lần 1 → lần 2: ΔCER | +0,04 [−0,03; +0,08] | −0,03 [−0,06; −0,01] |
| Văn bản lớn nhất chiếm | 76,2% số dòng | 10,8% số dòng |

- Chạy lại tập phát triển ra ĐÚNG số của bài báo (1,28 / 0,94 / 0,98; WER 3,36; 81,52%),
  và CER từng văn bản đúng Bảng 2 — quy trình đo tái lập được.
- Trên văn bản mới, tinh chỉnh vẫn giảm lỗi ở MỌI văn bản; lần 2 không thua lần 1.
- KHÔNG so 0,07% với 0,98%: tập độc lập là bản quét sạch; 0,98% bị chi phối bởi một bảng
  kê nhiễu mức 5. Đặt cạnh hai văn bản SẠCH của tập phát triển (lần 2: 0,10% và 0,18%).
- Nhãn dòng: soát bằng mắt 40 dòng bốc ngẫu nhiên (hạt giống 20260927), 40/40 đúng.
  89,4% khung chữ gán được nhãn; A01, A06, A10 thấp hơn vì bản Công báo xếp bảng/phụ
  lục khác thứ tự bản quét — bộ lọc bỏ những chỗ đó, như ở tập phát triển.
- Giới hạn chung của hai tập: chỉ đo trên dòng mà mô hình NỀN đọc lệch ≤ 10% (ngưỡng neo
  nhãn), nên không đo được mức cải thiện trên các dòng khó nhất; tập độc lập chưa có bản
  quét nhiễu nặng.

## 6. Kết quả — trích xuất trường

Nhãn trường đã soát hai lượt: lượt 2 do Meii (28/9/2026) soát độc lập trên ảnh, đồng ý
308/308 giá trị, chỉ khác 7/154 cờ viết tay (`soat_nhan_luot2.json`). Đây là số cuối cùng.

Cấu hình triển khai, quét đủ 775 trang của 77 văn bản (`scripts/danh-gia-truong.mjs` →
`ket_qua_truong.json`). Khoảng 95%: Wilson cho P, R; bootstrap theo văn bản cho F1.

| Trường | Tập độc lập A+B (20 VB): P / R / F1 | Mọi văn bản (77): P / R / F1 |
| --- | --- | --- |
| Số ký hiệu | 94,4% / 85,0% / 89,5% | 72,3% / 61,0% / 66,2% |
| Ngày ban hành | 100% / 100% / 100% | 92,0% / 90,8% / 91,4% |
| Cơ quan ban hành | 75,0% / 75,0% / 75,0% | 68,8% / 68,8% / 68,8% |
| Trích yếu | 21,4% / 15,0% / 17,6% | 21,1% / 15,6% / 17,9% |
| Gộp vi mô 4 trường | 76,4% / 68,8% / 72,4% | 66,1% / 59,0% / 62,3% |

Riêng 28 công văn: F1 số 64,1% · ngày 87,3% · cơ quan 78,6% · trích yếu 39,3%.

**Vì sao sai** (một nguyên nhân cho mỗi văn bản × trường, luật trong `nguyenNhan()`):

- *Cơ quan ban hành* — 19/24 lỗi do **tem chữ ký số của Cổng TTĐT** ("Người ký: …",
  "Thời gian ký: …", "Cơ quan phát hành: …") in phía trên phần đầu văn bản bị nhận là khối
  cơ quan; 3 lỗi do **trang sau ghi đè**.
- *Số ký hiệu* — 13/30 do **số viết tay** (38/77 văn bản có số viết tay), 5 do tem ký số.
- *Ngày* — 7/8 do ngày viết tay (F1 ngày in 98,9%, ngày viết tay 80,7%); C37 (để trống ngày trên bản in) bị điền 16/07/2026 lấy từ
  cụm "lũy kế đến hết ngày 16/7/2026".
- *Trích yếu* — do **thiết kế luật**, không phải do nhận dạng: chỉ nhận dạng "V/v" của công văn
  (20 văn bản NĐ/TT/TB/CĐ để trống), nhận tối đa 2 dòng nối tiếp nên cắt cụt trích yếu dài
  (15), và dò "V/v|Về việc" trên toàn văn nên lấy nhầm câu thân bài ở trang sau (13).

**Trang sau làm hại.** `gopKetQuaTrang` lấy trường từ trang ĐẦU TIÊN có bố cục đủ — có khi
là trang phụ lục ("TÊN CƠ QUAN CHỦ QUẢN" của mẫu biểu, "NỘI DƯNG" của bảng). Chẩn đoán chỉ
đưa trang 1 vào: cơ quan F1 68,8% → 72,7%, độ chính xác trích yếu 21,1% → 27,3%. (Nhận định
lúc tạm tính rằng ba trường đầu chỉ phụ thuộc trang 1 là SAI — khi đó phần lớn văn bản mới
quét được 2-3 trang.)

**Cam kết giữ nguyên.** Mô hình, cấu hình dịch vụ và luật bóc tách đã đóng băng trước khi quét;
các nguyên nhân trên được BÁO CÁO chứ không sửa, để con số vẫn là ước lượng không thiên lệch
của hệ thống đang triển khai. Sửa bất kỳ điểm nào ở trên thì phải đo lại trên một tập độc lập
MỚI — tập này đã dùng rồi.

## 7. Soát nhãn trường lượt 2 (bắt buộc trước khi dùng số ở mục 6)

Người soát lượt 1 cũng là người dựng phép đo, nên cần một thành viên nhóm kiểm độc lập.

1. **Dựng trang soát** (đã dựng; dựng lại nếu `nhan_truong.json` đổi):
   `python training/tao_trang_soat_nhan.py` → `data/OCR_doc_lap/soat_nhan.html` (~10 MB, ảnh
   nhúng sẵn, mang mã phiên bản nhãn `b5d08e46f5b3`). Trang KHÔNG chứa kết quả OCR.
2. **Người soát làm một trong hai cách:**
   - mở link trang Claude đã xuất bản, https://claude.ai/artifact/6sQWcyTFfLNaZzsMVBJqMG
     (chủ trang phải chia sẻ với người soát ở quyền cho phép
     ghi — Contributor trong tổ chức, hoặc mời qua email với quyền Editor); kết quả lưu chung
     trong cơ sở dữ liệu của trang;
   - hoặc mở thẳng tệp `soat_nhan.html` bằng trình duyệt; kết quả giữ trong trình duyệt, soát xong
     bấm "Tải tệp JSON" hoặc "Sao chép kết quả" rồi gửi lại.
3. **Áp kết quả** (người giữ repo):
   `python training/ap_dung_soat_nhan.py <kết quả>.json --thu` để xem trước, rồi bỏ `--thu`.
   Script từ chối nếu soát trên bản nhãn khác hoặc chưa đủ 77 × 4 trường; ghi mọi thay đổi vào
   `lichSuSua`, tên người soát vào `nguoiSoat`, độ đồng thuận hai lượt vào `soat_nhan_luot2.json`,
   rồi tự chạy lại `scripts/danh-gia-truong.mjs`.
4. Cập nhật số ở mục 6 và bỏ nhãn TẠM.

**Đã làm (28/9/2026):** Meii soát 77 văn bản trên tệp `soat_nhan.html` (22,7 phút), kết quả gốc lưu ở
`soat_nhan_luot2_Meii.json`. 308/308 giá trị đồng ý, 0 sửa; 7 cờ viết tay đổi (A10 bỏ cờ số;
C38, C44, C46, C50, C56 thêm cờ số; C46 thêm cờ ngày) — đúng những chỗ lượt 1 đã ghi là mơ hồ
(chữ số điền sau, khác phông). P/R/F1 tổng không đổi; chỉ bảng phân nhóm viết tay đổi.

Cách ghi trong bài: lượt 1 do trợ lý AI (Claude Code) làm, lượt 2 là **kiểm chứng**: người soát
thấy nhãn lượt 1 cạnh ảnh, không gán mù. Vì vậy ghi "a team member verified all 308 values and
confirmed every one", không gọi 308/308 là độ đồng thuận giữa hai người gán nhãn độc lập
(inter-annotator agreement), và nêu việc dùng trợ lý AI trong mục khai báo AI (3.15).
