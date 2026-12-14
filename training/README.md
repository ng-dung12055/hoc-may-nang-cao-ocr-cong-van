# Tinh chỉnh VietOCR trên văn bản hành chính Việt Nam

Mô hình nền `vgg_transformer` của VietOCR học chữ Việt nói chung. Nó không biết
"CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "Kính gửi", "Nơi nhận", "V/v", "TL." là
những cụm gần như bất biến trong mọi công văn, cũng không quen phông Times New
Roman 13-14pt mà Nghị định 30/2020/NĐ-CP bắt buộc. Tinh chỉnh trên đúng miền này
là chỗ còn nhiều dư địa nhất cho độ chính xác.

## Vì sao không huấn luyện từ đầu

Mô hình nền học từ khoảng 10 triệu ảnh dòng, tốn hàng tuần GPU. Làm lại từ số
không chỉ cho ra một mô hình kém hơn bản có sẵn. Tinh chỉnh giữ nguyên phần mô
hình đã học được về hình dạng chữ Việt, chỉ dịch chuyển nó về phía miền văn bản
hành chính.

## Bộ dữ liệu: `data/OCR` (ngoài git vì dung lượng — ĐỪNG XOÁ)

| | |
| --- | --- |
| 70 tệp TXT bản gõ từ Word | 2,63 triệu ký tự — làm corpus |
| 30 cặp PDF quét ↔ TXT | **1183 trang** scan thật kèm nhãn đúng có sẵn |
| Phân bố nhiễu | 21 bản sạch · 2/2/3/2 cặp ở mức nhiễu 2/3/4/5 |

PDF là ảnh quét thuần, **không có lớp chữ** — đúng thứ hệ thống phải xử lý thật.

## Chỗ đắt giá nhất: nhãn đúng cho ảnh dòng THẬT

Ảnh tổng hợp dạy được mặt chữ nhưng không dạy được thứ làm OCR sai trên bản quét
thật: mực lem, giấy ố, chữ dính nhau, khung dò lệch một chút. Ở đây có sẵn 1183
trang scan **và** bản gõ tay của chúng, tức nhãn đúng đã có — chỉ thiếu việc biết
dòng nào trên ảnh ứng với đoạn nào trong bản gõ.

`gom_dong_that.py` ghép hai thứ đó lại: nối chữ OCR đọc được của cả trang, so khớp
với bản gõ tay bằng `difflib` để tìm các đoạn trùng dài làm **mốc neo**, rồi từ mốc
neo suy ra nhãn đúng cho từng khung chữ.

Điểm mấu chốt: cách này **không cần OCR đọc đúng dòng đó**, chỉ cần đủ chữ đúng ở
chung quanh để đặt được mốc neo. Nhờ vậy giữ được đúng những dòng OCR đang đọc SAI
mà vẫn gán được nhãn ĐÚNG — loại mẫu quý nhất, vì nó dạy mô hình đúng chỗ nó hỏng.

Bốn lớp chặn, vì nhãn sai còn tệ hơn không có nhãn:

1. Chỉ nhận khung nằm **giữa** hai mốc neo, không suy diễn ra ngoài vùng đã neo.
2. Cắt nhãn theo ranh giới **từ**, không cắt giữa chừng một chữ.
3. Bỏ khung có nhãn lệch quá 40% ký tự so với chữ OCR đọc được — lệch tới mức đó
   thì gần như chắc là ghép nhầm chỗ chứ không phải OCR tồi.
4. Bỏ khung có tỉ lệ bề rộng ảnh trên số ký tự nằm ngoài khoảng hợp lý của chữ in.

Tỉ lệ nhận trên mẻ thử 60 trang: **92,5%** ở bản sạch, 69-81% ở các mức nhiễu.

## Tập kiểm định phải chia THEO VĂN BẢN

Các dòng trong cùng một văn bản đến từ cùng một lần quét: cùng máy quét, cùng độ
lệch trang, cùng vệt bẩn, cùng phông, và nội dung văn bản quy phạm lặp lại rất
nhiều. Trộn ngẫu nhiên theo dòng thì gần như mọi dòng kiểm định đều có anh em sinh
đôi trong tập huấn luyện — mô hình chỉ cần nhớ chứ không cần đọc, và con số đo ra
đẹp một cách vô nghĩa.

`chia_tap.py` để riêng hẳn 5 văn bản, chọn tay để phủ đủ dải chất lượng ảnh (hai
bản sạch của hai cơ quan khác nhau, ba bản nhiễu ở ba mức). Không một dòng nào của
chúng lọt vào huấn luyện.

## Thứ tự chạy

```bash
# 0. Môi trường (một lần). Xem "Môi trường" bên dưới — có ba cái bẫy.
python -m venv training/.venv
training/.venv/Scripts/python.exe -m pip install torch torchvision \
    --index-url https://download.pytorch.org/whl/cu129
training/.venv/Scripts/python.exe training/tuong_thich.py   # phải in ra "CUDA True"

# 1. Bốn dịch vụ OCR chạy song song cho nhanh (mỗi cái 6 luồng)
for p in 8020 8021 8022 8023; do
  docker run -d --name qlcv_ocr_gom_$p -p $p:8000 \
    -e VIETOCR_BEAMSEARCH=0 -e OMP_NUM_THREADS=6 \
    nckh-project2-qlcv-ocr-cks-ocr-service:latest
done

# 2. Quét 1183 trang — khoảng 3,5 giờ, CHẠY LẠI ĐƯỢC nếu đứt giữa chừng
python training/quet_scan.py --dich-vu http://127.0.0.1:8020 http://127.0.0.1:8021 \
                                        http://127.0.0.1:8022 http://127.0.0.1:8023

# 3. Cắt ảnh dòng thật kèm nhãn đúng, rồi SOI BẰNG MẮT trước khi tin
python training/gom_dong_that.py --xem 45     # mở xem_thu.html
python training/chia_tap.py                   # chia theo văn bản

# 4. Ảnh tổng hợp để mở rộng mặt chữ và từ vựng
python training/bo_du_lieu_chuan.py corpus --ra training/du_lieu/corpus.txt
python training/sinh_du_lieu.py --corpus training/du_lieu/corpus.txt --so-luong 40000

# 5. CON SỐ MỐC — đo TRƯỚC khi huấn luyện, trên tập để riêng
python training/do_moc.py --tap training/du_lieu/kiem_dinh_that

# 6. Huấn luyện, rồi đo lại trên ĐÚNG tập đó
python training/tinh_chinh.py --so-buoc 12000
python training/do_moc.py --tap training/du_lieu/kiem_dinh_that \
    --trong-so training/ket_qua/vgg_transformer_hanhchinh.pth
```

## Môi trường: ba cái bẫy đã dính

`vietocr` 0.3.13 ra đời năm 2021, còn máy này chạy Python 3.14 + NumPy 2. Cài
thẳng là hỏng ở ba chỗ, ghi lại để khỏi mất buổi chiều lần thứ hai:

| Triệu chứng | Nguyên nhân | Cách qua |
| --- | --- | --- |
| `pip install vietocr` báo lỗi build pillow | vietocr ghim pillow đời cũ, không dựng được trên 3.14 | `pip install vietocr --no-deps` rồi cài tay phần thật sự cần |
| `No module named 'torchvision.models._utils'` | `imgaug`/`albumentations` kéo torchvision tụt về **0.1.6** (bản năm 2017) | `pip install --force-reinstall --no-deps torchvision==0.24.0` từ PyPI. Kho `download.pytorch.org` **không có** bánh xe cp314 nên pip lặng lẽ lấy bản cổ |
| `np.sctypes was removed in NumPy 2.0` | imgaug đã ngừng bảo trì | `training/tuong_thich.py` trả lại đúng hằng số đó — nhập tệp này **trước** vietocr |

`torchvision` cài từ PyPI là bản `+cpu`, nhưng không sao: mạng xương sống VGG chỉ
dùng toán tử của torch, mà torch vẫn là bản CUDA. Đã thử thuận + nghịch trên GPU,
chạy đúng.

## Kết quả hai lần tinh chỉnh

| | CER mức dòng<br>(5 văn bản để riêng) | CER cả trang<br>UBCK · VPCP | Dòng viết hoa bị hạ |
| --- | --- | --- | --- |
| Mô hình nền | 1,28% | 1,35% · 3,44% | 0/20 |
| Lần 1 | **0,94%** | **0,58% · 1,79%** | **1/20** |
| Lần 2 (cân bằng chữ hoa) | 0,98% | 0,58% · 2,06% | **0/20** |

Lần 1 giảm lỗi ký tự rất tốt nhưng sinh một hồi quy khó thấy: mô hình HẠ CHỮ HOA
trên chính dòng quan trọng nhất của công văn — ảnh ghi `HỌC VIỆN NÔNG NGHIỆP VIỆT
NAM`, đọc ra `Học Viện Nông NGHIỆP Việt Nam`. Khung toàn văn không lộ vì CSS đã in
hoa sẵn; chỉ ô "Cơ quan gửi" lấy thẳng chuỗi nên mới thấy.

Nguyên nhân đo được, không phải suy đoán: trong bộ nhãn huấn luyện lần 1, chỉ **4,3%
nhãn ảnh thật và 4,0% nhãn tổng hợp** là chữ hoa toàn bộ. Mô hình gần như không được
thấy dạng viết ấy nên trôi dần sang chữ thường.

Lần 2 nâng tỉ lệ chữ hoa trong ảnh tổng hợp lên **31,5%** (thêm danh sách tên cơ quan
viết hoa theo thể thức, và viết hoa 25% số dòng sinh ra). Hết hồi quy, đổi lại lỗi ký
tự nhích lên chút ít. Chọn lần 2 vì nó chữa tận gốc — lớp nắn chữ hoa ở giao diện chỉ
phủ 4 ô thể thức, không phủ thân bài.

## Đo cái gì, và vì sao

`do_moc.py` báo CER (tỉ lệ lỗi ký tự) và WER trên **ảnh dòng**, tức đo đúng phần
mà tinh chỉnh thay đổi — bộ nhận dạng. Không lẫn lỗi của khâu dò vùng hay khâu sắp
trình tự đọc.

Số đo chất lượng đầu-cuối của cả dịch vụ nằm ở chỗ khác:
`services/ocr-service/tests/do_cer.py`, chạy trên công văn nguyên trang.
