# Tự tạo trang soát sau khi crop xong

Trong lúc mẻ `chuan_bi_nhan_dong_ung_vien.py` đang chạy:

```powershell
& 'training/.venv/Scripts/python.exe' scripts/hoan_tat_trang_soat_dong.py
```

Chờ tối đa 48 giờ, chỉ tạo trang soát khi đủ đúng 40 trang và trạng thái mẻ
hoàn tất nháp. Mẻ bị lỗi ghi nguyên nhân, không tạo trang partial rồi gọi là
đầy đủ. Tiến độ giám sát ở `output/bao_cao_hoan_thien_danh_gia/tu_dong_trang_soat_dong.json`.
Không xác nhận nhãn, đóng băng test hoặc sinh chỉ số thực nghiệm.
