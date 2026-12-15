# Mục 12 — Môi trường huấn luyện lần 2

**Trạng thái:** đã xác định được máy, card GPU và các phiên bản phần mềm chính. Riêng số phiên bản chính xác của PyTorch là suy luận, chưa có bản ghi gốc.

## Kết luận

| Thành phần | Giá trị | Mức chắc chắn |
| --- | --- | --- |
| Máy | Máy cá nhân của nhóm, Windows 11 Pro 23H2 (10.0.22631) | Có bằng chứng (mục A) |
| GPU | NVIDIA GeForce RTX 4070 SUPER, 12 GB | Có bằng chứng (mục A) |
| Python | 3.14 (máy hiện có Python 3.14.3) | Ghi trong `training/README.md` của kho mã |
| NumPy | 2.x, kèm bản vá tương thích `training/tuong_thich.py` | Ghi trong `training/README.md` |
| VietOCR | 0.3.13 | Ghi trong `training/requirements.txt` |
| PyTorch | Bản CUDA 12.9 (cài từ kho `download.pytorch.org/whl/cu129`), **rất có thể 2.9.x** | Kho cài ghi trong `training/README.md`. Số 2.9.x là **suy luận** từ torchvision 0.24.0, bản đi cặp với torch 2.9 |
| torchvision | 0.24.0 (bản CPU từ PyPI; mạng VGG vẫn chạy trên GPU qua torch) | Ghi trong `training/README.md` |
| Thiết bị huấn luyện | `cuda` (GPU) | Ghi trong `02-cau-hinh-huan-luyen/cau_hinh.txt` |
| Thời gian chạy | 12.000 bước, từ 14:59 đến 15:27–15:32 ngày 11/08/2026, khoảng 30 phút | Thời điểm tệp và `nhat_ky.log` |

## A. Vì sao kết luận được là máy này và card RTX 4070 SUPER

Dữ liệu gốc nằm trong `bang-chung-may-huan-luyen.txt`.

1. **Tệp trọng số lần 2 được sinh ra ngay trên ổ đĩa máy này.** Tệp `vgg_transformer_hanhchinh.pth` được *tạo* lúc 15:04:47 và *ghi lần cuối* lúc 15:27:14 ngày 11/08/2026. Chương trình huấn luyện lưu đè trọng số mỗi lần đo trên tập theo dõi, nên thời điểm tạo sớm hơn thời điểm ghi cuối. Nếu tệp được chép từ máy khác sang, thời điểm tạo sẽ là lúc chép, tức *muộn hơn* thời điểm ghi cuối. Nhật ký và cấu hình cũng vậy: tạo lúc 02:37 (lượt lần 1), ghi tiếp đến 15:32 (lượt lần 2).
2. **Máy này chỉ từng có một card GPU thật là RTX 4070 SUPER.** Windows trên máy cài ngày 26/02/2026. Card RTX 4070 SUPER được nhận lần đầu ngày 27/02/2026, trước ngày huấn luyện gần 6 tháng. Windows không ghi nhận card GTX 1650 nào. Thiết bị còn lại, `OrayIddDriver`, là màn hình ảo của phần mềm điều khiển từ xa, không phải GPU.
3. **Tốc độ khớp với card này.** Nhật ký ghi khoảng 24–27 giây GPU cho mỗi 200 bước với lô 24 ảnh. Cả lượt 12.000 bước mất khoảng 30 phút. Tốc độ này hợp với RTX 4070 SUPER. Với GTX 1650 (4 GB), lô 24 chỉ vừa đủ bộ nhớ, và cùng khối lượng việc sẽ chậm hơn nhiều lần.
4. **Commit ghi kết quả lần 2** (`de709dd`, 16:27 ngày 11/08/2026) được tạo trên cùng máy, khoảng một giờ sau khi huấn luyện xong.

## B. Về card GTX 1650 trong tài liệu cũ

`README_KET_QUA_DANH_GIA_OCR_METADATA.md` có nhắc GTX 1650. Đó là một lần **thử bộ nhớ**: chạy đúng một bước huấn luyện với lô 24. Lần thử đó không phải lượt huấn luyện lần 2. Các tệp kết quả của lần thử (`output/runtime_ocr/`) cũng không có trên máy này, nên rất có thể nó chạy trên một máy khác. Câu trả lời hội đồng trong kho mã đã được sửa lại thành RTX 4070 SUPER.

## C. Còn thiếu

- Bản ghi `pip freeze` của môi trường huấn luyện. Môi trường `training/.venv` đã bị xoá, và bộ nhớ đệm của pip không còn gói torch. Vì vậy số phiên bản PyTorch chính xác (2.9.0 hay 2.9.1) không còn kiểm được.
- Phiên bản driver NVIDIA tại thời điểm huấn luyện. Driver hiện tại là 595.59, có thể đã được cập nhật sau ngày 11/08/2026.

## Tệp trong thư mục này

| Tệp | Nội dung |
| --- | --- |
| `moi-truong-lan-2.md` | Tệp này |
| `bang-chung-may-huan-luyen.txt` | Dữ liệu gốc: thời điểm tạo/ghi tệp, ngày cài Windows, danh sách card màn hình, nvidia-smi, Python |
| `gpu-may-hien-tai.csv` | Kết quả `nvidia-smi` ngày 07/12/2026 |
