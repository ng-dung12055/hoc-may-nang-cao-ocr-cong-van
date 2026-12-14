# Đánh giá OCR trên tập đã đóng băng

Một lệnh từ gốc repo, trong môi trường có đúng phụ thuộc OCR service:

```powershell
python training/danh_gia_test.py --trong-so-nen "duong/dan/vgg_transformer.pth" --trong-so-lan2 "services/ocr-service/trong_so/vgg_transformer_hanhchinh.pth"
```

Kiểm tra đầu vào trước khi nạp mô hình bằng cùng lệnh thêm `--kiem-tra`.
Script hiện **chưa chạy phép đo trên dữ liệu người dùng** vì chưa có
checkpoint và tập `data/test_doc_lap` đã đóng băng. `chi_so_test.py` là thư
viện chỉ số dùng chung, không tự sinh kết quả.

Tập phải có ít nhất 10 văn bản theo `README_kiem_tra_trung_lap.md`, nhãn mỗi
trang, ảnh dòng/`nhan_dong.tsv` đã soát toàn bộ (không còn cờ hoặc nhãn rỗng).
`dong_bang.json` cần:

```json
{
  "nhan_dong_da_soat": true,
  "pham_vi_trang_da_chot": true,
  "trung_lap_da_ra_soat": true,
  "da_dung_de_dieu_chinh_mo_hinh_hoac_luat": false,
  "ghi_chu_trung_lap": "Kết luận rà soát từng nhóm trùng và giới hạn còn lại",
  "sha256_tep": {"nhan_dong.tsv": "SHA256_THAT"}
}
```

`sha256_tep` phải liệt kê thêm mọi nguồn PDF/ảnh, metadata, nhãn gộp/từng
trang, ảnh dòng và mặt nạ nếu có. Không điền các cờ `true` trước khi hoàn
tất công việc tương ứng. Các cờ là hồ sơ xác nhận, không thay thế kiểm tra
nguồn/nhãn. Tập không được dùng để chọn checkpoint hoặc chỉnh luật trích xuất.

Script nhập và dùng đúng OCR service hiện có cho trang; dòng dùng
`split_wide_crop` và `nhan_dang` của service trên cùng các ảnh dòng đã chốt.
CPU, detector 960, margin 0.12, max width 512, beam search. Chỉ so mô hình nền
và lần 2; không giả kết quả lần 1. Hai checkpoint phải là tệp thật trên máy,
không phải Git LFS pointer. Không tải trọng số ngầm khi đo.

Mức dòng: CER, WER, exact-line accuracy tổng hợp theo mẫu số và macro theo
văn bản; khoảng tin cậy percentile 95% từ 1.000 lần bootstrap **văn bản**,
seed 2026. Giữ mọi dòng trong văn bản được lấy mẫu. Chỉ số phụ thuộc detector
và crop đã dùng khi lập tập, không đại diện cho phát hiện chữ toàn trang.

Mức trang: chuỗi dựng bằng `theo_trinh_tu_doc` của `do_cer.py`; chỉ số không
phụ thuộc thứ tự ghép dòng bằng Hungarian tối thiểu tổng Levenshtein ký tự
tuyệt đối, đệm dòng rỗng để phạt đủ dòng thiếu/thừa. Chuẩn hóa NFC/gộp khoảng
trắng; không bỏ dấu hay phân biệt chữ hoa. Mẫu số không phụ thuộc thứ tự là
tổng ký tự các dòng chuẩn, không tính newline. Các đoạn thừa vẫn bị phạt.

Nếu có vùng loại trừ, cùng mặt nạ được áp dụng theo tọa độ ở cả hai mô hình.
Khung giao cả vùng bỏ và chữ giữ, hoặc ảnh tự xoay làm đổi hệ tọa độ, gây
dừng để tránh bỏ nhầm lỗi. Không điều chỉnh mô hình/threshold để giải quyết.
Mặt nạ toàn bộ phạm vi phải chốt từ ảnh trước khi chạy; không dùng mặt nạ
AI chưa bao phủ đủ con dấu/nét ký như xác nhận toàn trang.

JSON kết quả mặc định ở `database/moc-do/do-chinh-xac-test-doc-lap.json`;
nếu đã tồn tại phải chọn `--ra` khác. Predictions từng trang được lưu trước
khi tính chỉ số ở `data/test_doc_lap/ket_qua_du_doan/<UTC>/`. JSON giữ dự đoán
dòng/trang, phép ghép Hungarian, count lỗi/mẫu số, hash trọng số/nguồn/script,
cấu hình, commit và thời gian. Không sửa `do-chinh-xac.json` cũ.

Kiểm tra chỉ số và nhánh dừng, bằng một lệnh:

```powershell
python -m unittest discover -s training/tests -p test_chi_so_test.py
```

Test dùng chuỗi minh họa riêng trong bộ nhớ, không ghi bất kỳ JSON thực
nghiệm nào và không dùng để tạo số trong bài báo.

Nếu chỉ có checkpoint huấn luyện lại sạch mới, thêm
`--vai-tro-tinh-chinh clean_retraining --trong-so-tinh-chinh DUONG_DAN_CHECKPOINT_MOI`.
JSON khi đó dùng khóa `clean_retrained`, khai rõ lần 2 lịch sử không có; không
đổi nhãn của một model mới thành lần 2 cũ. Các kiểm tra đóng băng/mẫu số giữ nguyên.
Mẻ sạch cần `hoan_tat_huan_luyen.json` cạnh checkpoint, xác nhận hoàn tất
12.000 bước và SHA-256 khớp. Mẻ dở hoặc checkpoint sạch được gắn nhãn lịch sử
sẽ bị từ chối, không sinh bảng so sánh sai vai trò.
