# Tự chuyển từ chuẩn bị ảnh sang huấn luyện

Một lệnh, sau khi `chuan_bi_anh_that_sach.py` đã chạy và có PID thật:

```powershell
& 'training/.venv/Scripts/python.exe' scripts/chay_huan_luyen_sach.py --pid-chuan-bi PID_THAT
```

Kiểm tra PID đúng script, thử VRAM lô 24 thành công, hash đầu vào/nguồn loại trừ
và mẻ scan đầy đủ 25 văn bản. Chờ mẻ đó xong rồi tự chạy lệnh trong
`training/README_huan_luyen_sach.md`; không chạy hai mẻ trùng nhau, không tự giảm
lô, không ghi đè checkpoint đích. Kiểm hash checkpoint và hồ sơ bước cuối sau
khi Trainer kết thúc thật. Không cập nhật LaTeX hay số accuracy cũ.

`output/huan_luyen_sach/tien_do_pipeline.json` ghi PID, bước hiện tại, trạng thái
chuẩn bị/huấn luyện và lỗi. Log ở `huan_luyen.log`; báo cáo hoàn tất chỉ được
tạo khi có checkpoint 12.000 bước. Dừng/crash sẽ ghi chưa hoàn tất nếu còn
supervisor. Không hứa chạy tiếp sau khi tắt máy hoặc tự khôi phục vị trí
DataLoader. Nhãn test còn cần chốt, metadata cần >=50 bản và OCR thật.
