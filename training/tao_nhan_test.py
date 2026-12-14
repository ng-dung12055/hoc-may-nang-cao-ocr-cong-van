"""Tạo nhãn dòng tạm và trang HTML soát tay cho tập kiểm tra độc lập."""

import argparse
import csv
import hashlib
import html
import json
import pathlib
import sys

from gom_dong_that import (cat_anh, chuan_hoa, dong_theo_trinh_tu,
                           gan_nhan_mot_trang)
from kiem_tra_trung_lap import doc_van_ban
from quet_scan import anh_cua_trang, goi_ocr


def trang_cua_van_ban(thu_muc: pathlib.Path):
    """Lấy ảnh từng trang từ PDF hoặc ảnh chụp, không nén lại ảnh gốc."""
    pdf = thu_muc / "ban_quet.pdf"
    anh = sorted(p for p in thu_muc.glob("anh_*")
                 if p.suffix.lower() in (".jpg", ".jpeg", ".png"))
    if pdf.exists() and anh:
        raise ValueError(f"{thu_muc}: chỉ dùng PDF hoặc ảnh chụp, không dùng cả hai")
    if pdf.exists():
        import pymupdf
        with pymupdf.open(pdf) as doc:
            for i in range(doc.page_count):
                du_lieu, duoi = anh_cua_trang(pdf, i)
                yield i + 1, f"trang_{i + 1:04d}.{duoi}", du_lieu
    elif anh:
        for i, p in enumerate(anh, 1):
            yield i, p.name, p.read_bytes()
    else:
        raise ValueError(f"{thu_muc}: thiếu ban_quet.pdf hoặc anh_*.jpg")


def nap_hoac_quet(thu_muc: pathlib.Path, so_trang: int, ten: str,
                 du_lieu: bytes, dich_vu: str, het_gio: int) -> tuple[dict, pathlib.Path]:
    """Lưu cache OCR để không cần gọi lại dịch vụ khi soát/chạy tiếp."""
    cache = thu_muc / "ocr_cache"
    cache.mkdir(exist_ok=True)
    ra_json = cache / f"trang_{so_trang:04d}.json"
    ma_nguon = hashlib.sha256(du_lieu).hexdigest()
    anh = cache / ten if ten.startswith("trang_") else thu_muc / ten
    if not anh.exists():
        anh.write_bytes(du_lieu)
    if ra_json.exists():
        kq = json.loads(ra_json.read_text(encoding="utf-8"))
        if kq.get("_input_sha256") != ma_nguon:
            raise ValueError(f"{ra_json}: ảnh gốc đã đổi; xóa cache trang này rồi chạy lại")
        return kq, anh
    kq = goi_ocr(dich_vu, ten, du_lieu, het_gio)
    if "debug" not in kq or "kept" not in kq["debug"]:
        raise ValueError("OCR service phải trả debug.kept; kiểm tra endpoint /ocr?debug=1")
    kq["_input_sha256"] = ma_nguon
    tam = ra_json.with_suffix(".dang-ghi")
    tam.write_text(json.dumps(kq, ensure_ascii=False), encoding="utf-8")
    tam.replace(ra_json)
    return kq, anh


def tao_hang(anh_trang: pathlib.Path, kq: dict, nhan: list[dict],
             thu_muc: pathlib.Path, so_trang: int, le: float) -> list[dict]:
    import cv2
    import numpy as np

    anh = cv2.imdecode(np.frombuffer(anh_trang.read_bytes(), np.uint8), cv2.IMREAD_COLOR)
    if anh is None:
        raise ValueError(f"Không đọc được ảnh trang: {anh_trang}")
    # Quad do dịch vụ trả về nằm trong ảnh sau xoay, không phải ảnh nguồn.
    goc = kq.get("rotatedDegrees", 0)
    if goc not in (0, 90, 270):
        raise ValueError(f"Góc xoay chưa hỗ trợ: {goc}; không cắt sai khung test")
    if goc:
        anh = cv2.rotate(anh, cv2.ROTATE_90_COUNTERCLOCKWISE if goc == 90
                        else cv2.ROTATE_90_CLOCKWISE)
    theo_id = {id(m["khung"]): m for m in nhan}
    ra = []
    thu_muc_anh = thu_muc / "anh_dong"
    thu_muc_anh.mkdir(exist_ok=True)
    for i, khung in enumerate(dong_theo_trinh_tu(kq), 1):
        quad = khung.get("quad")
        if not quad:
            raise ValueError(f"{anh_trang}: khung {i} thiếu quad; không được bỏ dòng")
        cat = cat_anh(anh, quad, le)
        if cat is None:
            raise ValueError(f"{anh_trang}: không cắt được khung {i}; cần soát thủ công")
        tep = thu_muc_anh / f"trang_{so_trang:04d}_{i:04d}.jpg"
        ok, ma_anh = cv2.imencode(".jpg", cat, [cv2.IMWRITE_JPEG_QUALITY, 95])
        if not ok:
            raise ValueError(f"Không ghi được {tep}")
        tep.write_bytes(ma_anh.tobytes())
        m = theo_id.get(id(khung))
        lech = m["lech"] if m else None
        can_soat = m is None or lech > 0.40
        ra.append({"anh": tep, "nhan": m["nhan"] if m else "",
                   "ocr": chuan_hoa(khung.get("text", "")), "lech": lech,
                   "co_can_soat": int(can_soat), "so_trang": so_trang})
    return ra


def viet_html(duong_dan: pathlib.Path, hang: list[dict], goc: pathlib.Path) -> None:
    noi_dung = ["<!doctype html><html lang='vi'><meta charset='utf-8'>",
                "<title>Soát nhãn dòng OCR</title>",
                "<style>body{font:15px sans-serif;margin:24px}table{border-collapse:collapse}",
                "td,th{border:1px solid #ccc;padding:8px;vertical-align:top}",
                "img{max-width:680px}tr.can{background:#ffe9e9}small{color:#555}</style>",
                "<h1>Soát nhãn dòng của tập kiểm tra độc lập</h1>",
                "<p>Kiểm tra <b>mọi dòng</b>, đặc biệt các dòng nền đỏ. Sửa nhãn trong "
                "<code>nhan_dong.tsv</code>; không xóa dòng khó. Đánh dấu cờ 0 sau khi sửa và soát.</p>",
                "<table><tr><th>Ảnh dòng</th><th>Nhãn đề xuất / OCR</th><th>Cờ</th></tr>"]
    for m in hang:
        src = html.escape(m["anh"].relative_to(goc).as_posix(), quote=True)
        nhan = html.escape(m["nhan"])
        ocr = html.escape(m["ocr"])
        lech = "không có nhãn" if m["lech"] is None else f"lệch {m['lech']:.1%}"
        noi_dung.append(
            f"<tr class={'can' if m['co_can_soat'] else 'thuong'}><td><img src='{src}'><br>"
            f"<small>{src}</small></td><td><b>Nhãn:</b> {nhan}<br><b>OCR:</b> {ocr}"
            f"<br><small>{lech}</small></td><td>{m['co_can_soat']}</td></tr>")
    duong_dan.write_text("\n".join(noi_dung) + "</table></html>", encoding="utf-8")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--test", type=pathlib.Path, default=pathlib.Path("data/test_doc_lap"))
    bo.add_argument("--dich-vu", default="http://127.0.0.1:8020")
    bo.add_argument("--het-gio", type=int, default=300)
    bo.add_argument("--le", type=float, default=0.12)
    bo.add_argument("--ghi-de", action="store_true",
                    help="ghi đè TSV đã soát tay; chỉ dùng khi thật sự muốn làm lại")
    ts = bo.parse_args()
    tep_tsv = ts.test / "nhan_dong.tsv"
    if tep_tsv.exists() and not ts.ghi_de:
        sys.exit(f"{tep_tsv} đã tồn tại. Không ghi đè nhãn đã soát; cần --ghi-de nếu làm lại.")
    try:
        tap = doc_van_ban(ts.test)
        if not tap:
            raise ValueError(f"Chưa có ban_chuan.txt trong {ts.test}")
        hang, trang_can_soat = [], []
        for tep_chuan, meta in tap:
            thu_muc = tep_chuan.parent
            dung = chuan_hoa(tep_chuan.read_text(encoding="utf-8-sig"))
            vi_tri, truot, buoc_tb, so_neo = 0, 0, 0.0, 0
            for so_trang, ten_anh, du_lieu in trang_cua_van_ban(thu_muc):
                kq, anh = nap_hoac_quet(thu_muc, so_trang, ten_anh, du_lieu,
                                        ts.dich_vu, ts.het_gio)
                # Dùng căn mốc cũ với ngưỡng vô hạn; mọi khung OCR đều được xuất.
                # Dòng không căn được hoặc lệch >40% nhận cờ, không bị loại.
                gan, vi_tri_moi, neo = gan_nhan_mot_trang(
                    kq, dung, vi_tri, lech_toi_da=float("inf"), he_so_cua_so=1 + truot)
                if neo:
                    if vi_tri_moi > vi_tri:
                        so_neo += 1
                        buoc_tb += (vi_tri_moi - vi_tri - buoc_tb) / so_neo
                    vi_tri, truot = vi_tri_moi, 0
                else:
                    truot += 1
                    vi_tri += int(buoc_tb) if so_neo else 0
                moi = tao_hang(anh, kq, gan, thu_muc, so_trang, ts.le)
                hang.extend(moi)
                if not moi:
                    trang_can_soat.append(f"{meta['ma_van_ban']}\t{so_trang}\tkhông có khung OCR")
            print(f"{meta['ma_van_ban']}: {sum(m['anh'].parent.parent == thu_muc for m in hang)} dòng")
        if not hang:
            raise ValueError("Không có ảnh dòng nào; kiểm tra dịch vụ OCR và ảnh gốc")
        with tep_tsv.open("w", encoding="utf-8", newline="") as f:
            ghi = csv.writer(f, delimiter="\t", lineterminator="\n")
            ghi.writerow(["anh_dong", "nhan", "co_can_soat"])
            for m in hang:
                ghi.writerow([m["anh"].relative_to(ts.test).as_posix(), m["nhan"], m["co_can_soat"]])
        (ts.test / "trang_can_soat.tsv").write_text(
            "ma_van_ban\ttrang\tly_do\n" + "\n".join(trang_can_soat) + "\n", encoding="utf-8")
        viet_html(ts.test / "soat_nhan.html", hang, ts.test)
        print(f"Đã xuất {len(hang)} dòng; {sum(m['co_can_soat'] for m in hang)} dòng gắn cờ. "
              f"Soát toàn bộ {tep_tsv} và {ts.test / 'soat_nhan.html'}.")
    except (ValueError, OSError, json.JSONDecodeError) as loi:
        sys.exit(str(loi))


if __name__ == "__main__":
    main()
