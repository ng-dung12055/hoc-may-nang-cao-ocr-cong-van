"""Áp kết quả soát nhãn lượt 2 vào nhan_truong.json, rồi tính lại P/R/F1.

Đầu vào là JSON do trang soat_nhan.html xuất ra (nút "Sao chép kết quả"), hoặc bản xuất
các bản ghi `soat/*` từ cơ sở dữ liệu của trang Claude — cùng một dạng bản ghi.

Ba lớp chặn, vì áp nhầm là làm hỏng chính thước đo:
  1. Kết quả phải soát trên ĐÚNG bản nhãn hiện tại (so mã phiên bản nhúng trong trang).
  2. Phải đủ 77 văn bản x 4 trường, trừ khi chủ động --cho-phep-thieu (khi đó không ghi
     tên người soát vào nguoiSoat — soát dở không được tính là soát).
  3. Mỗi lần chỉ áp kết quả của MỘT người soát; nhiều người thì chọn bằng --nguoi.

Ghi lại đủ vết: mọi trường bị sửa vào `lichSuSua` (cũ, mới, ai, lúc nào), người soát vào
`nguoiSoat`, và độ đồng thuận giữa hai lượt vào soat_nhan_luot2.json — con số đó cũng nên
đưa vào bài báo ("người gán nhãn thứ hai đồng ý với x/308 nhãn").

Sửa chỉ khác hình thức (hoa thường, dấu cách, kiểu ngoặc kép) KHÔNG làm đổi nhãn và được
tính là đồng ý, vì bộ chấm điểm đã chuẩn hoá đúng những khác biệt ấy.

    python training/ap_dung_soat_nhan.py data/OCR_doc_lap/soat_nhan_<ten>.json
    python training/ap_dung_soat_nhan.py ketqua.json --thu      # chỉ xem, không ghi
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import argparse
import datetime as dt
import hashlib
import json
import pathlib
import re
import subprocess
import unicodedata

GOC = pathlib.Path("training/tap_doc_lap")
TEP_NHAN = GOC / "nhan_truong.json"
TEP_BAO_CAO = GOC / "soat_nhan_luot2.json"
TRUONG = ["soKyHieu", "ngayBanHanh", "coQuanBanHanh", "trichYeu"]
CO = ["soVietTay", "ngayVietTay"]
KIRIN = str.maketrans("АВСЕНКМОРТХасеорху", "ABCEHKMOPTXaceopxy")


def chuan(truong: str, s) -> str:
    """Cùng tinh thần chuẩn hoá của scripts/danh-gia-truong.mjs — chỉ để phân biệt sửa
    thật với sửa hình thức; điểm số vẫn do bộ chấm Node tính."""
    if s is None:
        return ""
    s = unicodedata.normalize("NFC", str(s)).translate(KIRIN)
    s = re.sub(r"[“”„‟«»]", '"', s)
    s = re.sub(r"[‘’‚‛]", "'", s)
    s = re.sub(r"[‐‑–—−]", "-", s)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s*([-/])\s*", r"\1", s).strip()
    s = re.sub(r"[\s.,;:]+$", "", s).lower()
    if truong == "soKyHieu":
        s = re.sub(r"^s[ốô]\s*[:.]?\s*", "", s).replace(" ", "")
    if truong == "ngayBanHanh":
        m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", s)
        s = f"{int(m.group(1))}/{int(m.group(2))}/{m.group(3)}" if m else s
    if truong == "trichYeu":
        s = re.sub(r"^(v/v|về việc)[:.\s]*", "", s)
    return s


def doc_ban_ghi(duong: list[pathlib.Path]) -> list[dict]:
    ra = []
    for p in duong:
        o = json.loads(p.read_text(encoding="utf-8"))
        if isinstance(o, dict) and "ketQua" in o:
            ra.extend(o["ketQua"])
        elif isinstance(o, list):
            ra.extend(x.get("data", x) for x in o)  # bản xuất cơ sở dữ liệu: [{id, data}] hoặc [ban_ghi]
        else:
            sys.exit(f"{p}: không nhận ra dạng tệp kết quả soát")
    return ra


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("tep", type=pathlib.Path, nargs="+", help="JSON kết quả soát")
    bo.add_argument("--nguoi", default=None, help="tên người soát cần áp, khi tệp có nhiều người")
    bo.add_argument("--cho-phep-thieu", action="store_true")
    bo.add_argument("--thu", action="store_true", help="chỉ báo cáo, không ghi gì")
    tham_so = bo.parse_args()

    nhan = json.loads(TEP_NHAN.read_text(encoding="utf-8"))
    phien_ban = hashlib.sha256(TEP_NHAN.read_bytes()).hexdigest()[:12]
    ban_ghi = doc_ban_ghi(tham_so.tep)

    khac_ban = {b.get("phienBanNhan") for b in ban_ghi} - {phien_ban}
    if khac_ban:
        sys.exit(f"Có kết quả soát trên bản nhãn khác ({', '.join(map(str, khac_ban))}), bản hiện tại là "
                 f"{phien_ban}. Dựng lại trang bằng tao_trang_soat_nhan.py và soát trên bản mới.")

    nguoi = sorted({(b.get("nguoiSoatTen") or "").strip() for b in ban_ghi})
    if tham_so.nguoi:
        ban_ghi = [b for b in ban_ghi if (b.get("nguoiSoatTen") or "").strip() == tham_so.nguoi]
        nguoi = [tham_so.nguoi]
    if len(nguoi) != 1 or not nguoi[0]:
        sys.exit(f"Cần đúng một người soát có tên, đang có: {nguoi}. Dùng --nguoi.")
    ten = nguoi[0]
    ids = sorted({b.get("nguoiSoatId") for b in ban_ghi if b.get("nguoiSoatId")})

    # Bản ghi mới nhất cho mỗi văn bản
    theo_ma: dict[str, dict] = {}
    for b in ban_ghi:
        if b["ma"] not in theo_ma or (b.get("luc") or "") > (theo_ma[b["ma"]].get("luc") or ""):
            theo_ma[b["ma"]] = b

    ma_can = [v["ma"] for v in nhan["vanBan"]]
    thieu = [m for m in ma_can if m not in theo_ma
             or any(not theo_ma[m]["truong"].get(t, {}).get("ketLuan") for t in TRUONG)]
    if thieu and not tham_so.cho_phep_thieu:
        sys.exit(f"Chưa soát đủ: thiếu {len(thieu)} văn bản ({', '.join(thieu[:12])}"
                 f"{'…' if len(thieu) > 12 else ''}). Soát tiếp, hoặc --cho-phep-thieu để xem tạm.")

    luc = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    dong_y = sua_hinh_thuc = 0
    sua_that, co_doi = [], []
    for v in nhan["vanBan"]:
        b = theo_ma.get(v["ma"])
        if not b:
            continue
        for t in TRUONG:
            f = b["truong"][t]
            if f["ketLuan"] == "dung":
                dong_y += 1
                continue
            moi = f.get("giaTri")
            moi = moi.strip() if isinstance(moi, str) else moi
            if t == "ngayBanHanh" and moi == "":
                moi = None
            if chuan(t, moi) == chuan(t, v[t]):
                sua_hinh_thuc += 1
                continue
            sua_that.append({"ma": v["ma"], "truong": t, "cu": v[t], "moi": moi, "nguoi": ten, "luc": b.get("luc") or luc})
        for c in CO:
            muon = bool((b.get("dieuKien") or {}).get(c))
            dang = c in v.get("dieuKien", [])
            if muon != dang:
                co_doi.append({"ma": v["ma"], "co": c, "cu": dang, "moi": muon, "nguoi": ten, "luc": b.get("luc") or luc})

    so_truong = len(theo_ma) * len(TRUONG)
    dong_thuan = dong_y + sua_hinh_thuc
    bao_cao = {
        "nguoiSoat": ten, "nguoiSoatId": ids, "phienBanNhanDaSoat": phien_ban, "luc": luc,
        "soVanBanDaSoat": len(theo_ma), "soTruongDaSoat": so_truong,
        "dongYNguyenVan": dong_y, "suaChiHinhThuc": sua_hinh_thuc, "suaThat": len(sua_that),
        "tiLeDongThuan": round(dong_thuan / max(so_truong, 1), 4),
        "dongThuanTheoTruong": {t: sum(1 for m in theo_ma if not any(s["ma"] == m and s["truong"] == t for s in sua_that))
                                for t in TRUONG},
        "coDieuKienDoi": len(co_doi), "chiTietSua": sua_that, "chiTietCo": co_doi,
        "soatDu": not thieu,
    }
    print(f"Người soát: {ten} · {len(theo_ma)}/{len(ma_can)} văn bản · {so_truong} trường")
    print(f"  đồng ý nguyên văn {dong_y} · sửa chỉ hình thức {sua_hinh_thuc} · SỬA THẬT {len(sua_that)}"
          f" · đồng thuận {bao_cao['tiLeDongThuan'] * 100:.1f}%")
    for s in sua_that:
        print(f"  {s['ma']} {s['truong']}: {s['cu']!r} -> {s['moi']!r}")
    print(f"  cờ điều kiện đổi: {len(co_doi)}")
    for c in co_doi:
        print(f"  {c['ma']} {c['co']}: {c['cu']} -> {c['moi']}")

    if tham_so.thu:
        print("\n(--thu: không ghi gì)")
        return

    for s in sua_that:
        v = next(x for x in nhan["vanBan"] if x["ma"] == s["ma"])
        v[s["truong"]] = s["moi"]
    for c in co_doi:
        v = next(x for x in nhan["vanBan"] if x["ma"] == c["ma"])
        dk = [d for d in v.get("dieuKien", []) if d != c["co"]]
        v["dieuKien"] = dk + [c["co"]] if c["moi"] else dk
    nhan.setdefault("lichSuSua", []).extend(sua_that + co_doi)
    if not thieu:
        nhan["nguoiSoat"].append({"ai": ten, "id": ids, "ngay": luc[:10], "vaiTro": "soát độc lập lượt 2",
                                  "tiLeDongThuan": bao_cao["tiLeDongThuan"], "suaThat": len(sua_that)})
        nhan["canLam"] = None
    nhan["capNhatLuc"] = luc
    TEP_NHAN.write_text(json.dumps(nhan, ensure_ascii=False, indent=2), encoding="utf-8")
    TEP_BAO_CAO.write_text(json.dumps(bao_cao, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n-> {TEP_NHAN} · {TEP_BAO_CAO}")

    if not thieu:
        print("\nTính lại P/R/F1 với nhãn đã soát hai lượt:")
        subprocess.run(["node", "scripts/danh-gia-truong.mjs"], check=True)
    else:
        print("\nSoát chưa đủ: chưa tính lại P/R/F1, chưa ghi tên vào nguoiSoat.")


if __name__ == "__main__":
    main()
