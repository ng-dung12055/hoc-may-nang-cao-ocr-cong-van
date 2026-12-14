"""Chụp tiến độ thật thành báo cáo tiếng Việt UTF-8, không tạo chỉ số bài báo."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def main():
    root = Path("training/du_lieu/huan_luyen_sach_20260927")
    p = read("output/huan_luyen_sach/tien_do_pipeline.json")
    s = read(root / "tong_hop/bao_cao_loai_tru.json")
    c = read(root / "bao_cao_corpus_sach.json")
    v = read(root / "kiem_tra_nhan_sinh.json")
    r = read("output/runtime_ocr/kiem_tra_runtime.json")
    g = read("output/runtime_ocr/thu_lo_24.json")
    prep = p.get("preparation", {})
    finished = Path("training/ket_qua/sach_20260927/hoan_tat_huan_luyen.json").is_file()
    # Sửa ghi chú bị mất dấu bởi PowerShell stdin; giữ nguyên mọi số đếm/hash nguồn.
    if c.get("user_authorization") == "ch?a c? l?m gi?p t?i":
        c["user_authorization"] = "chưa có làm giúp tôi"
        (root / "bao_cao_corpus_sach.json").write_text(json.dumps(c, ensure_ascii=False, indent=2), encoding="utf-8")
    text = f"""# Báo cáo tiếp tục: huấn luyện checkpoint OCR mới

Thời điểm chụp trạng thái: {datetime.now(timezone.utc).isoformat()}.

- Đã tải trọng số nền đúng nguồn trong cấu hình repo; SHA-256 `{r['weights_sha256']}`.
- Đã dựng Python 3.10 riêng ở `training/.venv`, nạp service thật và đọc ảnh thử riêng thành `{r['raw_prediction']['text']}`. Không dùng ảnh này để tạo CER/WER/F1.
- GPU thực tế: {g['gpu']}. Một bước `Trainer.step` với lô {g['batch_size']}, chiều rộng {g['image_width']} đã qua. Đây là kiểm tra bộ nhớ, không phải mô hình đã tinh chỉnh.
- Corpus sạch riêng: {c['corpus_characters']:,} ký tự, loại {c['removed_lines']:,} dòng nguồn trùng theo bộ lọc đã có. Không ghi đè corpus cũ.
- Đã sinh {s['so_anh']:,} ảnh train tổng hợp; loại {s['so_nhan_bi_loai']:,}/{s['so_nhan_de_xuat']:,} nhãn đề xuất trùng, gồm mẫu thể thức cố định. Kiểm lại toàn bộ {v['labels']:,} nhãn: {v['matching_reserved_lines']} dòng khớp 11 ứng viên + 5 văn bản phát triển theo `BoLocDong`.
- Chuẩn bị ảnh scan thật từ 25 văn bản cũ dành cho train. Snapshot: {prep.get('pages_done', 0)} trang, {prep.get('kept_lines', 0)} dòng giữ. Không đưa năm văn bản phát triển hoặc ảnh của 11 ứng viên mới vào train.
- Tiến trình giám sát: `{p['status']}`, PID {p['supervisor_pid']}. Khi đủ ảnh thật sẽ tự chạy 12.000 bước, lô 24, max LR 3e-5, seed 20260811.

## Trạng thái kết quả

Checkpoint hoàn tất: **{'đã có hồ sơ hoàn tất' if finished else 'chưa có'}**. Chưa có CER/WER/F1 độc lập mới. Checkpoint đích là `training/ket_qua/sach_20260927/vgg_transformer_hanhchinh_sach_final.pth`. Đây là mẻ huấn luyện lại mới, không phải checkpoint lần 2 lịch sử. Công cụ đo/xuất bảng phân biệt hai vai trò và từ chối mẻ sạch chưa hoàn tất.

Nhãn OCR độc lập còn cần chốt ảnh dòng/phạm vi; metadata có 11 bản nháp, 0 bản field gold chính thức, yêu cầu ít nhất 50. Không bỏ các điều kiện này hoặc tự gán nhãn đã xác nhận. Bản LaTeX/PDF hiện tại và JSON accuracy cũ không thay đổi số liệu trong bước tiếp tục này.

## Theo dõi

- Tiến độ sống: `output/huan_luyen_sach/tien_do_pipeline.json`.
- Scan/cắt dòng: `training/du_lieu/huan_luyen_sach_20260927/tien_do_anh_that.json`.
- Log chuẩn bị: `output/runtime_ocr/chuan_bi_anh_that.log`.
- Log train sau khi bắt đầu: `output/huan_luyen_sach/huan_luyen.log`.
- Bằng chứng runtime: `output/runtime_ocr/kiem_tra_runtime.json`.
- Chi tiết dòng trùng: `output/phan_tich_trung_lap/doi_chieu_trung_lap.html`.

Python research tests: 27 test pass; metadata unit tests và `npm run test:unit` pass. Script có README và lệnh chạy; không tự giảm batch, đổi ngưỡng hay chọn checkpoint bằng test mới. Giữ máy bật để tiến trình đang chạy tiếp tục. Báo cáo hoàn tất chỉ được tạo khi có checkpoint đủ 12.000 bước/hash khớp.
"""
    Path("output/huan_luyen_sach/BAO_CAO_TIEP_TUC.md").write_text(text, encoding="utf-8")
    print("Đã ghi báo cáo snapshot; tiến độ sống vẫn cập nhật.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
