# Báo cáo tiến độ có chứng cứ

Một lệnh từ gốc repo:

```powershell
python scripts/bao_cao_tien_do_danh_gia.py --chay-kiem-thu
```

Đọc đúng bản soát hiện tại, nhãn phạm vi, mặt nạ, báo cáo chồng lấp, CSV nháp
và nguồn LaTeX trong Downloads. Chạy kiểm thử Python, công cụ metadata và
`npm run test:unit`, giữ log/exit code/hash ở
`output/bao_cao_hoan_thien_danh_gia/evidence/`. Khi không có cờ thì chỉ xuất
trạng thái, không chạy kiểm thử. Không gọi dịch vụ để đo, không huấn luyện,
không sửa dữ liệu nguồn hay bài báo.

Xuất `ket_qua_kiem_tra.json` và `BAO_CAO_KET_QUA.md`. Trạng thái hạ tầng
khác kết quả thực nghiệm; không coi pass unit test là CER/WER/F1 của mô hình.
Đếm nhãn chính thức riêng với 11 nhãn nháp AI. Báo rõ checkpoint/dependency
còn thiếu và mặt nạ chưa bao phủ toàn bộ phạm vi. PDF cần được biên dịch
và xem trực quan trước khi dùng báo cáo; script kiểm tra số trang, `[?]`
và cảnh báo overflow, không tự thay việc kiểm tra bằng mắt.
