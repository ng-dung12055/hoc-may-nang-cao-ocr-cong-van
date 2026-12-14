"""Gom corpus văn bản hành chính để sinh dữ liệu huấn luyện.

Ba nguồn, ưu tiên theo thứ tự đáng tin:

1. **Chính database của hệ thống** — cột content_text của những công văn đã tiếp
   nhận. Đây là nguồn tốt nhất: đúng thể loại, đúng cách hành văn, đúng tên cơ
   quan mà đơn vị này thực sự giao dịch. Càng dùng lâu càng nhiều. Không phải xin
   phép ai, không phụ thuộc trang web bên ngoài.
2. Tệp .txt hoặc .docx công văn sẵn có của đơn vị.
3. Văn bản quy phạm tải về từ nguồn công khai, đặt vào một thư mục .txt.

    # Lấy từ database đang chạy
    python training/gom_corpus.py --database "postgresql://qlcv_user:...@localhost:5432/qlcv_ocr_cks"

    # Thêm tệp có sẵn
    python training/gom_corpus.py --thu-muc duong/dan/cong-van --ra training/du_lieu/corpus.txt

Corpus ra là tệp .txt, mỗi đoạn một dòng, đã lọc trùng và loại dòng quá ngắn.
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

TOI_THIEU = 25          # dưới ngần này ký tự thì không đủ ngữ cảnh để học
TOI_DA_MOT_DOAN = 2000  # cắt đoạn quá dài cho dễ xử lý


def lam_sach(van_ban: str) -> list[str]:
    """Tách thành đoạn, chuẩn hoá Unicode, bỏ đoạn quá ngắn hoặc toàn ký hiệu."""
    doan = []
    for khoi in re.split(r"\n\s*\n|\r\n\s*\r\n", van_ban):
        chuoi = " ".join(unicodedata.normalize("NFC", khoi).split())
        if len(chuoi) < TOI_THIEU:
            continue
        # Bỏ đoạn mà chữ cái chiếm chưa tới nửa: bảng biểu, dãy số, rác OCR
        chu_cai = sum(1 for c in chuoi if c.isalpha())
        if chu_cai / len(chuoi) < 0.5:
            continue
        for i in range(0, len(chuoi), TOI_DA_MOT_DOAN):
            doan.append(chuoi[i:i + TOI_DA_MOT_DOAN])
    return doan


def tu_database(dsn: str, bo_loc=None) -> tuple[list[str], int]:
    try:
        import psycopg2  # noqa: PLC0415
    except ImportError:
        sys.exit("Cần psycopg2 để đọc database:  pip install psycopg2-binary")
    doan, so_loai = [], 0
    with psycopg2.connect(dsn) as ket_noi, ket_noi.cursor() as con_tro:
        con_tro.execute(
            "SELECT content_text FROM qlcv.documents "
            "WHERE content_text IS NOT NULL AND length(content_text) > %s",
            (TOI_THIEU,),
        )
        for (van_ban,) in con_tro.fetchall():
            if bo_loc:
                van_ban, n = bo_loc.loc(van_ban)
                so_loai += n
            doan.extend(lam_sach(van_ban))
    return doan, so_loai


def tu_thu_muc(thu_muc: pathlib.Path, bo_loc=None) -> tuple[list[str], int]:
    doan, so_loai = [], 0
    for duong_dan in sorted(thu_muc.rglob("*")):
        if duong_dan.suffix.lower() == ".txt":
            van_ban = duong_dan.read_text(encoding="utf-8", errors="replace")
        elif duong_dan.suffix.lower() == ".docx":
            try:
                import docx  # noqa: PLC0415
            except ImportError:
                print(f"  bỏ qua {duong_dan.name}: cần python-docx")
                continue
            van_ban = "\n\n".join(p.text for p in docx.Document(duong_dan).paragraphs)
        else:
            continue
        if bo_loc:
            van_ban, n = bo_loc.loc(van_ban)
            so_loai += n
        doan.extend(lam_sach(van_ban))
    return doan, so_loai


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--database", help="chuỗi kết nối PostgreSQL của hệ thống")
    bo.add_argument("--thu-muc", type=pathlib.Path, action="append", default=[],
                    help="thư mục chứa .txt/.docx; lặp được nhiều lần")
    bo.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu/corpus.txt"))
    bo.add_argument("--loai-tru", type=pathlib.Path, action="append", default=[],
                    help="tệp TXT hoặc thư mục data/test_doc_lap; tự thêm 5 văn bản phát triển")
    tham_so = bo.parse_args()

    if not tham_so.database and not tham_so.thu_muc:
        sys.exit("Cần ít nhất một nguồn: --database hoặc --thu-muc")

    bo_loc = None
    if tham_so.loai_tru:
        from loai_tru_corpus import BoLocDong, tep_loai_tru
        try:
            bo_loc = BoLocDong(tep_loai_tru(tham_so.loai_tru))
        except ValueError as loi:
            sys.exit(str(loi))
        print(f"Đã nạp {len(bo_loc.nguon)} tệp loại trừ (gồm 5 văn bản phát triển)")

    doan: list[str] = []
    tong_loai = 0
    if tham_so.database:
        lay, so_loai = tu_database(tham_so.database, bo_loc)
        tong_loai += so_loai
        print(f"Database: {len(lay)} đoạn · loại {so_loai} dòng trùng")
        doan.extend(lay)
    for thu_muc in tham_so.thu_muc:
        if not thu_muc.exists():
            print(f"Không thấy {thu_muc}, bỏ qua")
            continue
        lay, so_loai = tu_thu_muc(thu_muc, bo_loc)
        tong_loai += so_loai
        print(f"{thu_muc}: {len(lay)} đoạn · loại {so_loai} dòng trùng")
        doan.extend(lay)

    # Lọc trùng nhưng giữ nguyên thứ tự, để corpus tái lập được
    da_thay, duy_nhat = set(), []
    for d in doan:
        if d not in da_thay:
            da_thay.add(d)
            duy_nhat.append(d)

    tham_so.ra.parent.mkdir(parents=True, exist_ok=True)
    tham_so.ra.write_text("\n".join(duy_nhat) + "\n", encoding="utf-8")
    so_ky_tu = sum(len(d) for d in duy_nhat)
    print(f"\nCorpus: {len(duy_nhat)} đoạn · {so_ky_tu:,} ký tự -> {tham_so.ra}")
    if bo_loc:
        print(f"Tổng số dòng loại khỏi nguồn: {tong_loai}")
    if so_ky_tu < 200_000:
        print("CẢNH BÁO: corpus dưới 200 nghìn ký tự là mỏng. Dữ liệu sinh ra sẽ lặp"
              " nhiều, mô hình dễ học thuộc thay vì học nhận dạng. Gom thêm nguồn.")


if __name__ == "__main__":
    main()
