"""Chia ảnh dòng thật thành tập huấn luyện và tập kiểm định — CHIA THEO VĂN BẢN.

CHỖ NÀY QUYẾT ĐỊNH MỌI CON SỐ VỀ SAU, nên nói rõ vì sao không chia ngẫu nhiên theo
dòng. Các dòng trong cùng một văn bản đến từ cùng một lần quét: cùng máy quét, cùng
độ lệch trang, cùng vệt bẩn, cùng phông chữ, và nội dung lặp lại rất nhiều ("Căn cứ
Nghị định số...", "Điều 5. Sửa đổi..."). Trộn ngẫu nhiên theo dòng thì gần như mọi
dòng kiểm định đều có anh em sinh đôi nằm trong tập huấn luyện — mô hình chỉ cần
nhớ chứ không cần đọc, và tỉ lệ lỗi đo ra sẽ đẹp một cách vô nghĩa.

Chia theo VĂN BẢN thì tập kiểm định là những bản quét mô hình CHƯA từng thấy, đúng
tình huống thật: một công văn mới gửi tới.

Tập kiểm định được chọn tay chứ không bốc thăm, để bảo đảm phủ đủ các mức nhiễu —
bốc thăm 5 trên 30 rất dễ ra toàn bản sạch, mà bản nhiễu mới là chỗ cần nhìn nhất.

    python training/chia_tap.py
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import json
import pathlib
import shutil

# Năm văn bản để riêng làm tập kiểm định, KHÔNG bao giờ đưa vào huấn luyện.
# Chọn phủ cả dải chất lượng ảnh: hai bản sạch của hai cơ quan khác nhau, và ba
# bản nhiễu ở ba mức khác nhau.
KIEM_DINH = [
    "22-2026-TTNHNN",     # sạch — Ngân hàng Nhà nước
    "49-2026-TTBCA",      # sạch — Bộ Công an, phông và cách trình bày khác
    "9-2023-TTBKHDT",     # nhiễu mức 3
    "6-2023-TTBKHDT",     # nhiễu mức 4
    "9-2023-TTBLDTBXH",   # nhiễu mức 5
]


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--dong-that", type=pathlib.Path, default=pathlib.Path("training/du_lieu/dong_that"))
    bo.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu"))
    tham_so = bo.parse_args()

    tep_nhan = tham_so.dong_that / "nhan.tsv"
    if not tep_nhan.exists():
        sys.exit(f"Không thấy {tep_nhan}. Chạy gom_dong_that.py trước.")

    huan, kiem = [], []
    for dong in tep_nhan.read_text(encoding="utf-8").splitlines():
        if "\t" not in dong:
            continue
        ten = dong.split("\t", 1)[0]
        # Tên ảnh có dạng <mã văn bản>_<trang>_<thứ tự>.jpg
        thuoc_ve = ten.rsplit("_", 2)[0]
        (kiem if thuoc_ve in KIEM_DINH else huan).append(dong)

    thu_muc_huan = tham_so.ra / "huan_luyen_that"
    thu_muc_kiem = tham_so.ra / "kiem_dinh_that"
    for thu_muc, phan in ((thu_muc_huan, huan), (thu_muc_kiem, kiem)):
        thu_muc.mkdir(parents=True, exist_ok=True)
        for dong in phan:
            ten = dong.split("\t", 1)[0]
            dich = thu_muc / ten
            if not dich.exists():
                shutil.copy2(tham_so.dong_that / ten, dich)
        (thu_muc / "nhan.tsv").write_text("\n".join(phan) + "\n", encoding="utf-8")

    thieu = [m for m in KIEM_DINH if not any(d.split("\t")[0].rsplit("_", 2)[0] == m for d in kiem)]
    print(f"HUẤN LUYỆN: {len(huan):6d} dòng -> {thu_muc_huan}")
    print(f"KIỂM ĐỊNH : {len(kiem):6d} dòng -> {thu_muc_kiem}   ({len(KIEM_DINH)} văn bản để riêng)")
    if thieu:
        print(f"CẢNH BÁO: không có dòng nào của {', '.join(thieu)} — kiểm lại tên văn bản.")
    if kiem and len(kiem) < 300:
        print(f"CẢNH BÁO: tập kiểm định chỉ {len(kiem)} dòng, con số CER sẽ dao động mạnh.")

    (tham_so.ra / "cach_chia.json").write_text(json.dumps(
        {"kiemDinh": KIEM_DINH, "soDongHuan": len(huan), "soDongKiem": len(kiem)},
        ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
