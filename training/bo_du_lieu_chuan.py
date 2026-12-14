"""Đọc bộ dữ liệu chuẩn OCR trong data/OCR: PDF quét ghép cặp với TXT nhãn gốc.

Cấu trúc bộ dữ liệu:

    data/OCR/văn bản/          50 PDF quét + 50 TXT bản gõ
    data/OCR/Văn bản nhiễu/    20 PDF quét kèm hậu tố _levelN + 20 TXT bản gõ

PDF là ảnh quét thuần, KHÔNG có lớp chữ (đã kiểm) — đúng thứ hệ thống phải xử lý
thật. TXT là bản gõ từ Word, tức nhãn gốc có sẵn. Nhờ vậy không phải gán nhãn tay
dòng nào, mà vẫn có tập kiểm định trên ảnh quét THẬT chứ không phải ảnh tổng hợp.

Hai cách dùng, khác nhau về yêu cầu:

  · CORPUS huấn luyện — dùng được TOÀN BỘ tệp TXT, không cần ghép cặp.
  · TẬP KIỂM ĐỊNH — cần cặp PDF/TXT khớp nhau. Ghép theo SỐ HIỆU văn bản
    (<số>/<năm>/<loại>) rút từ tên tệp, vì cách đặt tên trong bộ dữ liệu không
    đồng nhất: cùng một thông tư có bản "Thông tư 10-2026-TT-NHNN.pdf" và bản
    "10_2026_TT-NHNN_583237.txt". Số hiệu là thứ duy nhất bất biến.

    python training/bo_du_lieu_chuan.py soat
    python training/bo_du_lieu_chuan.py corpus --ra training/du_lieu/corpus.txt
"""
import sys

# Console Windows mặc định dùng bảng mã cp1252, in tiếng Việt là vỡ ngay. Ép UTF-8
# để chạy được trên cả Windows lẫn Linux mà không phải đặt biến môi trường.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import pathlib
import re
import unicodedata

GOC = pathlib.Path("data/OCR")
THU_MUC = ["văn bản", "Văn bản nhiễu"]

# Số hiệu văn bản quy phạm: <số>/<năm>/<loại>-<cơ quan ban hành>
MA_VAN_BAN = re.compile(
    r"(\d{1,4})[._\-\s]+(20\d{2})[._\-\s]*"
    r"(N[ĐD][._\-]?CP|TT[._\-]?[A-ZĐ]+|Q[ĐD][._\-]?TTg|TTLT[A-ZĐ\-]*)",
    re.I,
)
MUC_NHIEU = re.compile(r"_level(\d+)", re.I)


def ma_van_ban(ten: str) -> str | None:
    """Số hiệu chuẩn hoá, dùng làm khoá ghép PDF với TXT."""
    khop = MA_VAN_BAN.search(ten)
    if not khop:
        return None
    loai = re.sub(r"[._\-]", "", khop.group(3)).upper().replace("Đ", "D")
    return f"{int(khop.group(1))}/{khop.group(2)}/{loai}"


def muc_nhieu(ten: str) -> int:
    """Mức nhiễu 1-5 ghi trong tên tệp; 0 nghĩa là bản sạch."""
    khop = MUC_NHIEU.search(ten)
    return int(khop.group(1)) if khop else 0


def cap_pdf_txt() -> list[dict]:
    """Các cặp PDF quét ↔ TXT nhãn gốc, kèm mức nhiễu."""
    cap = []
    for ten_thu_muc in THU_MUC:
        thu_muc = GOC / ten_thu_muc
        if not thu_muc.is_dir():
            continue
        pdf, txt = {}, {}
        for tep in thu_muc.iterdir():
            ma = ma_van_ban(tep.name)
            if ma is None:
                continue
            (pdf if tep.suffix.lower() == ".pdf" else txt).setdefault(ma, tep)
        for ma in sorted(set(pdf) & set(txt)):
            cap.append({
                "ma": ma, "pdf": pdf[ma], "txt": txt[ma],
                "mucNhieu": muc_nhieu(pdf[ma].name), "nhom": ten_thu_muc,
            })
    return cap


def moi_tep_txt() -> list[pathlib.Path]:
    """Toàn bộ TXT — dùng làm corpus, không cần ghép cặp."""
    return sorted(p for t in THU_MUC for p in (GOC / t).glob("*.txt") if (GOC / t).is_dir())


TOI_THIEU = 25


def lam_sach(van_ban: str) -> list[str]:
    """Tách đoạn, chuẩn hoá Unicode, bỏ đoạn quá ngắn hoặc toàn ký hiệu."""
    doan = []
    for khoi in re.split(r"\n\s*\n", van_ban):
        chuoi = " ".join(unicodedata.normalize("NFC", khoi).split())
        if len(chuoi) < TOI_THIEU:
            continue
        chu_cai = sum(1 for c in chuoi if c.isalpha())
        if chu_cai / len(chuoi) < 0.5:
            continue  # bảng biểu, dãy số, rác
        doan.append(chuoi)
    return doan


def lenh_soat() -> None:
    cap = cap_pdf_txt()
    tep_txt = moi_tep_txt()
    so_ky_tu = sum(len(p.read_text(encoding="utf-8", errors="replace")) for p in tep_txt)

    print(f"CORPUS   : {len(tep_txt)} tệp TXT · {so_ky_tu:,} ký tự")
    print(f"KIỂM ĐỊNH: {len(cap)} cặp PDF quét ↔ TXT nhãn gốc")
    theo_muc: dict[int, int] = {}
    for c in cap:
        theo_muc[c["mucNhieu"]] = theo_muc.get(c["mucNhieu"], 0) + 1
    for muc in sorted(theo_muc):
        ten = "bản sạch" if muc == 0 else f"nhiễu mức {muc}"
        print(f"   {ten:14s} {theo_muc[muc]:3d} cặp")
    if so_ky_tu < 200_000:
        print("\nCẢNH BÁO: corpus dưới 200 nghìn ký tự là mỏng cho tinh chỉnh.")


def lenh_corpus(duong_dan_ra: pathlib.Path, cac_loai_tru: list[pathlib.Path] | None = None) -> None:
    bo_loc = None
    if cac_loai_tru:
        from loai_tru_corpus import BoLocDong, tep_loai_tru
        bo_loc = BoLocDong(tep_loai_tru(cac_loai_tru))
    doan, da_thay = [], set()
    tong_loai = 0
    for tep in moi_tep_txt():
        van_ban = tep.read_text(encoding="utf-8", errors="replace")
        if bo_loc:
            van_ban, so_loai = bo_loc.loc(van_ban)
            tong_loai += so_loai
        for d in lam_sach(van_ban):
            if d not in da_thay:
                da_thay.add(d)
                doan.append(d)
    duong_dan_ra.parent.mkdir(parents=True, exist_ok=True)
    duong_dan_ra.write_text("\n".join(doan) + "\n", encoding="utf-8")
    print(f"Corpus: {len(doan)} đoạn · {sum(len(d) for d in doan):,} ký tự -> {duong_dan_ra}")
    if bo_loc:
        print(f"Đã loại {tong_loai} dòng trùng từ {len(bo_loc.nguon)} tệp đối chiếu")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    lenh = bo.add_subparsers(dest="lenh", required=True)
    lenh.add_parser("soat", help="thống kê bộ dữ liệu")
    p_corpus = lenh.add_parser("corpus", help="gom corpus huấn luyện từ mọi tệp TXT")
    p_corpus.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu/corpus.txt"))
    p_corpus.add_argument("--loai-tru", type=pathlib.Path, action="append", default=[],
                          help="tệp TXT hoặc thư mục data/test_doc_lap; tự thêm 5 văn bản phát triển")

    tham_so = bo.parse_args()
    if not GOC.is_dir():
        sys.exit(f"Không thấy {GOC}. Bộ dữ liệu chuẩn nằm ngoài git vì dung lượng lớn.")
    if tham_so.lenh == "soat":
        lenh_soat()
    else:
        try:
            lenh_corpus(tham_so.ra, tham_so.loai_tru)
        except ValueError as loi:
            sys.exit(str(loi))


if __name__ == "__main__":
    main()
