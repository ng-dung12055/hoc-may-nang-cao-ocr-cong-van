"""Thống kê CER/WER từ kết quả từng dòng của do_moc.py --ra, đủ để viết vào bài báo.

VÌ SAO KHÔNG DỪNG Ở CON SỐ TỔNG GỘP CỦA do_moc.py:

  · CER tổng gộp cân theo KÝ TỰ, nên văn bản nhiều dòng quyết định con số. Trên tập
    phát triển, 9-2023-TTBLDTBXH chiếm 76% số dòng — CER 0,98% thực chất là CER của một
    bảng kê. Báo thêm TRUNG BÌNH THEO VĂN BẢN (macro): mỗi văn bản một phiếu.
  · Các dòng cùng một văn bản không độc lập (cùng máy quét, cùng phông, cùng vết bẩn).
    Khoảng tin cậy phải lấy mẫu lại theo VĂN BẢN chứ không theo dòng; lấy theo dòng cho
    ra khoảng hẹp một cách giả tạo. In cả hai để thấy chênh lệch, nhưng số đem báo là
    khoảng theo văn bản.
  · So hai mô hình phải GHÉP CẶP trên cùng những dòng ấy: hiệu số CER và khoảng tin cậy
    của hiệu số, cùng số dòng tốt lên / xấu đi. Hai khoảng tin cậy riêng chồng lên nhau
    không có nghĩa là hai mô hình như nhau.

    python training/phan_tich_cer.py --ten tap_doc_lap \\
        --mo-hinh nen=data/OCR_doc_lap/do_moc/doc_lap_nen.json \\
                  lan1=data/OCR_doc_lap/do_moc/doc_lap_lan1.json \\
                  lan2=data/OCR_doc_lap/do_moc/doc_lap_lan2.json \\
        --ra training/tap_doc_lap/ket_qua_dong_doc_lap.json
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import itertools
import json
import pathlib
import random

GOC = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(GOC))
from do_moc import la_cum_the_thuc  # noqa: E402

LAN_BOOTSTRAP = 10000
HAT_GIONG = 20260927
DONG_DAI = 40  # ký tự — cùng mốc với soat_trung_lap.py (2 x n-gram 20)


def ma_van_ban(ten_anh: str) -> str:
    return ten_anh.rsplit("_", 2)[0]


def cer(dong: list[dict]) -> float:
    return sum(d["kyTuSai"] for d in dong) / max(sum(d["kyTu"] for d in dong), 1)


def wer(dong: list[dict]) -> float:
    return sum(d["tuSai"] for d in dong) / max(sum(d["tu"] for d in dong), 1)


def bootstrap(nhom: list[list[dict]], ham, lan: int, hat: int) -> list[float]:
    """Khoảng 95% bằng cách lấy lại mẫu các NHÓM (văn bản hoặc dòng) có hoàn lại."""
    ngau_nhien = random.Random(hat)
    mau = []
    for _ in range(lan):
        chon = [nhom[ngau_nhien.randrange(len(nhom))] for _ in nhom]
        mau.append(ham(chon))
    mau.sort()
    return [round(mau[int(0.025 * lan)], 6), round(mau[int(0.975 * lan) - 1], 6)]


def tom_tat(dong: list[dict], lan: int) -> dict:
    theo_vb: dict[str, list[dict]] = {}
    for d in dong:
        theo_vb.setdefault(ma_van_ban(d["anh"]), []).append(d)
    nhom_vb = list(theo_vb.values())
    macro = lambda ds: sum(cer(v) for v in ds) / len(ds)  # noqa: E731
    gop = lambda ds: cer([d for v in ds for d in v])       # noqa: E731
    dai = [d for d in dong if d["kyTu"] >= DONG_DAI]
    the_thuc = [d for d in dong if la_cum_the_thuc(d["nhan"])]
    return {
        "soDong": len(dong), "soVanBan": len(theo_vb), "soKyTu": sum(d["kyTu"] for d in dong),
        "cer": round(cer(dong), 6), "wer": round(wer(dong), 6),
        "dungNguyenDong": round(sum(d["nhan"] == d["doc"] for d in dong) / max(len(dong), 1), 6),
        "cerMacroTheoVanBan": round(macro(nhom_vb), 6),
        "ci95Cer_theoVanBan": bootstrap(nhom_vb, gop, lan, HAT_GIONG) if len(nhom_vb) > 1 else None,
        "ci95CerMacro_theoVanBan": bootstrap(nhom_vb, macro, lan, HAT_GIONG) if len(nhom_vb) > 1 else None,
        # Chỉ để thấy khoảng theo dòng hẹp giả tạo cỡ nào — không đem báo
        "ci95Cer_theoDong_thamKhao": bootstrap([[d] for d in dong], gop, min(lan, 2000), HAT_GIONG),
        "cerDongDai": round(cer(dai), 6) if dai else None, "soDongDai": len(dai),
        "cerCumTheThuc": round(cer(the_thuc), 6) if the_thuc else None, "soDongTheThuc": len(the_thuc),
        "theoVanBan": {vb: {"soDong": len(v), "cer": round(cer(v), 6), "wer": round(wer(v), 6),
                            "phanDong": round(len(v) / len(dong), 4)}
                       for vb, v in sorted(theo_vb.items())},
    }


def so_cap(a: list[dict], b: list[dict], lan: int) -> dict:
    """Hiệu CER (b - a) trên CÙNG các dòng, khoảng tin cậy theo văn bản."""
    ban_b = {d["anh"]: d for d in b}
    cap = [(d, ban_b[d["anh"]]) for d in a if d["anh"] in ban_b]
    theo_vb: dict[str, list[tuple]] = {}
    for x, y in cap:
        theo_vb.setdefault(ma_van_ban(x["anh"]), []).append((x, y))
    nhom = list(theo_vb.values())

    def hieu(ds):
        phang = [c for v in ds for c in v]
        return cer([y for _, y in phang]) - cer([x for x, _ in phang])

    return {
        "soDongGhepCap": len(cap),
        "hieuCer": round(hieu(nhom), 6),
        "ci95HieuCer_theoVanBan": bootstrap(nhom, hieu, lan, HAT_GIONG) if len(nhom) > 1 else None,
        "soDongTotLen": sum(y["kyTuSai"] < x["kyTuSai"] for x, y in cap),
        "soDongXauDi": sum(y["kyTuSai"] > x["kyTuSai"] for x, y in cap),
        "soVanBanTotLen": sum(cer([y for _, y in v]) < cer([x for x, _ in v]) for v in nhom),
        "soVanBan": len(nhom),
    }


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--ten", required=True, help="tên tập, ghi vào kết quả")
    bo.add_argument("--mo-hinh", nargs="+", required=True, help="ten=đường_dẫn_json_của_do_moc")
    bo.add_argument("--lan", type=int, default=LAN_BOOTSTRAP)
    bo.add_argument("--ra", type=pathlib.Path, default=None)
    tham_so = bo.parse_args()

    ket: dict[str, list[dict]] = {}
    nguon = {}
    for muc in tham_so.mo_hinh:
        ten, _, duong = muc.partition("=")
        du_lieu = json.loads(pathlib.Path(duong).read_text(encoding="utf-8"))
        ket[ten] = du_lieu["dong"]
        nguon[ten] = {"trongSo": du_lieu["trongSo"], "beam": du_lieu["beam"]}

    ra = {"tap": tham_so.ten, "nguon": nguon,
          "moHinh": {ten: tom_tat(d, tham_so.lan) for ten, d in ket.items()},
          "soCap": {f"{a}->{b}": so_cap(ket[a], ket[b], tham_so.lan)
                    for a, b in itertools.combinations(ket, 2)}}

    print(f"\n{tham_so.ten}")
    print(f"{'mô hình':8s} {'dòng':>5s} {'CER':>7s} {'CI95 (theo VB)':>17s} {'macro':>7s} {'WER':>7s} {'đúng dòng':>9s}"
          f" {'dòng dài':>8s}")
    for ten, t in ra["moHinh"].items():
        c = t["ci95Cer_theoVanBan"]
        print(f"{ten:8s} {t['soDong']:5d} {t['cer'] * 100:6.2f}% "
              f"{f'[{c[0] * 100:.2f}–{c[1] * 100:.2f}]' if c else '':>17s} {t['cerMacroTheoVanBan'] * 100:6.2f}%"
              f" {t['wer'] * 100:6.2f}% {t['dungNguyenDong'] * 100:8.2f}% {(t['cerDongDai'] or 0) * 100:7.2f}%")
    for ten_cap, s in ra["soCap"].items():
        c = s["ci95HieuCer_theoVanBan"]
        print(f"  {ten_cap:10s} ΔCER {s['hieuCer'] * 100:+.2f} điểm %"
              f" {f'[{c[0] * 100:+.2f}, {c[1] * 100:+.2f}]' if c else ''}"
              f" · dòng tốt lên {s['soDongTotLen']} / xấu đi {s['soDongXauDi']}"
              f" · văn bản tốt lên {s['soVanBanTotLen']}/{s['soVanBan']}")
    ten_dau = next(iter(ra["moHinh"]))
    print(f"\nTheo văn bản (CER từng mô hình):")
    for vb, t in ra["moHinh"][ten_dau]["theoVanBan"].items():
        cot = " ".join(f"{ra['moHinh'][m]['theoVanBan'].get(vb, {}).get('cer', 0) * 100:6.2f}%" for m in ra["moHinh"])
        print(f"  {vb:22s} {t['soDong']:5d} dòng ({t['phanDong'] * 100:4.1f}%)  {cot}")
    if tham_so.ra:
        tham_so.ra.parent.mkdir(parents=True, exist_ok=True)
        tham_so.ra.write_text(json.dumps(ra, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"-> {tham_so.ra}")


if __name__ == "__main__":
    main()
