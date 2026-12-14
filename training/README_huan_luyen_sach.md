# Mẻ huấn luyện lại sạch được người dùng yêu cầu ngày 27/09/2026

Người dùng xác nhận chưa có checkpoint và yêu cầu “chưa có làm giúp tôi”.
Mẻ mới không khôi phục lịch sử lần 2. Không thay số cũ trong bài báo hoặc
`database/moc-do/do-chinh-xac.json` bằng số của mô hình khác.

Đã tạo corpus riêng và 40.000 ảnh tổng hợp tại
`training/du_lieu/huan_luyen_sach_20260927/`, seed sinh ảnh 20260810.
TSV được đối chiếu với nhãn 11 ứng viên + 5 văn bản phát triển: công cụ hiện có
không tìm dòng trùng. Đây chỉ là chuẩn bị huấn luyện, không là CER/WER.

Chuẩn bị ảnh dòng scan thật bằng một lệnh (chạy được tiếp nếu mất kết nối):

```powershell
& 'training/.venv/Scripts/python.exe' training/chuan_bi_anh_that_sach.py
```

Chỉ quét 25 cặp PDF/TXT cũ dành cho huấn luyện; không mở ảnh test mới và không
quét năm văn bản phát triển. Dùng model nền, detector 960, margin .12, greedy
cho gán nhãn train, giữ ngưỡng căn mốc cũ .10. GPU dùng cho nhận dạng nếu có,
detector CPU. Cache kiểm hash đầu vào/model; ảnh quét xoay được chuyển hệ tọa
độ trước khi cắt. Loại dòng train trùng nhãn dành riêng; **không loại dòng test**.
`--so-trang` chỉ để thử mẻ nhỏ và luôn báo trạng thái partial, không gọi đầy đủ.
Log từng trang và JSON `tien_do_anh_that.json` ghi tiến độ thực.

Sau khi mẻ ảnh thật đầy đủ đã hoàn tất, huấn luyện bằng một lệnh:

```powershell
& 'training/.venv/Scripts/python.exe' training/tinh_chinh.py --that training/du_lieu/huan_luyen_sach_20260927/anh_that --tong-hop training/du_lieu/huan_luyen_sach_20260927/tong_hop --gop training/du_lieu/huan_luyen_sach_20260927/gop --ra training/ket_qua/sach_20260927 --cau-hinh-goc services/ocr-service/cau_hinh --trong-so-nen training/du_lieu/trong_so_nen/vgg_transformer.pth --ten-bo hanhchinh_sach_20260927 --loai-tru data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi --so-buoc 12000 --lo 24 --toc-do-hoc 3e-5 --hat-giong 20260811
```

Lọc thêm sau nắn từ vựng. Seed được đặt cho Python, NumPy, torch và CUDA;
không đảm bảo khớp từng bit với mẻ lịch sử chưa lưu môi trường/seed đầy đủ.
Kho LMDB riêng không được tự xóa/tái dùng. Giữ cấu hình 12.000 bước, lô 24,
max LR 3e-5. Nếu GPU thiếu VRAM phải báo rõ trước khi đổi cấu hình; chưa tự
giảm lô và gọi là cùng cấu hình. Phần monitoring lấy từ dữ liệu train, không
lấy 11 ứng viên mới để chọn checkpoint.

Sau train, ngoài export theo monitoring của Trainer, lưu checkpoint bước cuối
`vgg_transformer_hanhchinh_sach_final.pth` và `hoan_tat_huan_luyen.json`.
Trong lúc chạy, JSON tiến độ cập nhật mỗi 25 bước; snapshot model/optimizer,
OneCycleLR và RNG mỗi 200 bước ở `tiep_tuc_sach.pth`. Snapshot chưa lưu vị trí
DataLoader nên không hứa khôi phục đúng từng bit nếu bị ngắt giữa chừng.
Chỉ khi đã có checkpoint hoàn chỉnh và nhãn test đóng băng mới đo chất lượng.
