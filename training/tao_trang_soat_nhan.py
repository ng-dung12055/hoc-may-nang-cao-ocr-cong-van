"""Dựng trang soát nhãn trường lượt 2 (soat_nhan.html) từ nhan_truong.json.

VÌ SAO CẦN LƯỢT 2. 77 nhãn trường của tập kiểm tra độc lập mới được soát một lượt, và
người soát lượt 1 cũng là người dựng cả phép đo. P/R/F1 chỉ đáng tin khi một thành viên
nhóm kiểm độc lập lại từng trường với chữ in trên ảnh. Trang này làm việc đó dễ và có vết:
mỗi văn bản hiện ảnh phần đầu trang 1 bên cạnh 4 nhãn, người soát bấm Đúng hoặc Sửa.

TRANG KHÔNG CHỨA KẾT QUẢ OCR NÀO — thấy máy đọc ra gì là bị kéo về phía đó.

Mã phiên bản nhãn (12 ký tự đầu SHA-256 của nhan_truong.json) được nhúng vào trang và vào
từng kết quả soát, để ap_dung_soat_nhan.py từ chối kết quả soát trên một bản nhãn khác.

Một tệp HTML tự chứa, ảnh nhúng sẵn, dùng hai cách:
  · mở thẳng trên máy: kết quả giữ trong trình duyệt, xuất JSON gửi lại;
  · xuất bản thành trang Claude (capabilities db + user): kết quả lưu chung, đọc lại được.

    python training/tao_trang_soat_nhan.py      # -> data/OCR_doc_lap/soat_nhan.html
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import argparse
import base64
import datetime as dt
import hashlib
import json
import pathlib

GOC = pathlib.Path("training/tap_doc_lap")
TEP_NHAN = GOC / "nhan_truong.json"
DANH_MUC = GOC / "danh_muc.json"
MAU = GOC / "soat_nhan_mau.html"
TEP_GOC_PDF = pathlib.Path("data/OCR_doc_lap/goc")
# Cùng vùng đã dùng khi soát lượt 1: 46% trên của trang 1 chứa đủ số, ngày, cơ quan, trích yếu
TI_LE_DAU_TRANG = 0.46


def phien_ban_nhan() -> str:
    return hashlib.sha256(TEP_NHAN.read_bytes()).hexdigest()[:12]


def anh_dau_trang(pdf: pathlib.Path, dpi: int, chat_luong: int) -> str:
    import pymupdf

    with pymupdf.open(pdf) as tai_lieu:
        trang = tai_lieu[0]
        r = trang.rect
        vung = pymupdf.Rect(r.x0, r.y0, r.x1, r.y0 + r.height * TI_LE_DAU_TRANG)
        du_lieu = trang.get_pixmap(dpi=dpi, clip=vung).tobytes("jpeg", jpg_quality=chat_luong)
    return "data:image/jpeg;base64," + base64.b64encode(du_lieu).decode("ascii")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("data/OCR_doc_lap/soat_nhan.html"))
    # 130 dpi đủ đọc chữ số viết tay khi phóng to; cao hơn thì tệp vượt vài chục MB
    bo.add_argument("--dpi", type=int, default=130)
    bo.add_argument("--chat-luong", type=int, default=72)
    tham_so = bo.parse_args()

    nhan = json.loads(TEP_NHAN.read_text(encoding="utf-8"))
    pdf_theo_ma = {v["ma"]: v["pdf"]["tep"] for v in json.loads(DANH_MUC.read_text(encoding="utf-8"))["vanBan"]}
    van_ban = []
    for v in nhan["vanBan"]:
        van_ban.append({
            "ma": v["ma"], "nhom": v["nhom"], "loaiVanBan": v["loaiVanBan"],
            "soKyHieu": v["soKyHieu"], "ngayBanHanh": v["ngayBanHanh"],
            "coQuanBanHanh": v["coQuanBanHanh"], "trichYeu": v["trichYeu"],
            "dieuKien": v.get("dieuKien", []), "ghiChu": v.get("ghiChu", ""),
            "anh": anh_dau_trang(TEP_GOC_PDF / pdf_theo_ma[v["ma"]], tham_so.dpi, tham_so.chat_luong),
        })

    du_lieu = {"phienBanNhan": phien_ban_nhan(),
               "taoLuc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
               "vanBan": van_ban}
    # "</" trong JSON sẽ đóng thẻ <script> sớm — thoát nó
    nhung = json.dumps(du_lieu, ensure_ascii=False).replace("</", "<\\/")
    mau = MAU.read_text(encoding="utf-8")
    if mau.count("__DU_LIEU__") != 1:
        sys.exit(f"{MAU} phải có đúng một chỗ __DU_LIEU__")
    tham_so.ra.parent.mkdir(parents=True, exist_ok=True)
    tham_so.ra.write_text(mau.replace("__DU_LIEU__", nhung), encoding="utf-8")
    print(f"{len(van_ban)} văn bản · phiên bản nhãn {du_lieu['phienBanNhan']} · "
          f"{tham_so.ra.stat().st_size / 1e6:.1f} MB -> {tham_so.ra}")


if __name__ == "__main__":
    main()
