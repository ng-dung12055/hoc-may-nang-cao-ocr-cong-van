# Sinh ảnh tổng hợp có loại trừ ở nhãn cuối

Một lệnh, sau khi corpus riêng đã được tạo bằng `bo_du_lieu_chuan.py corpus --loai-tru`:

```powershell
python training/sinh_du_lieu.py --corpus training/du_lieu/huan_luyen_sach_20260927/corpus.txt --ra training/du_lieu/huan_luyen_sach_20260927/tong_hop --so-luong 40000 --hat-giong 20260810 --loai-tru data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi
```

Chỉ lọc corpus chưa đủ: `dong_the_thuc` chèn mẫu cố định và `cat_dong` tạo chuỗi
mới từ đoạn dài. Tùy chọn `--loai-tru` áp dụng lại nguyên `BoLocDong` lên chuỗi
cuối (sau viết hoa), trước khi vẽ ảnh. Tự thêm năm TXT phát triển; giữ mọi ảnh
hợp lệ tới đủ số lượng, ghi số nhãn đề xuất/bị loại cùng seed và hash nguồn,
font, script, TSV ở `bao_cao_loai_tru.json`. Đây là số đếm chuẩn bị dữ liệu,
không phải CER/WER của bài báo.

Không thay mặc định khi không truyền tùy chọn. Không ghi đè TSV đã có khi dùng
loại trừ. Nếu không sinh đủ sau giới hạn số lần đề xuất, dừng; không nới tiêu
chí theo kết quả test. Không xóa dòng khó của tập đánh giá.
