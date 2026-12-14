"""Soát xem chữ của một tập kiểm định đã lọt vào dữ liệu huấn luyện tới mức nào.

Tập kiểm định chia THEO VĂN BẢN (chia_tap.py) chỉ bảo đảm không có ẢNH dòng nào của
văn bản để riêng nằm trong huấn luyện. Nó KHÔNG bảo đảm về CHỮ: bo_du_lieu_chuan.py
gom corpus từ MỌI tệp TXT trong data/OCR, kể cả TXT của chính 5 văn bản để riêng, rồi
sinh_du_lieu.py dựng ảnh tổng hợp từ corpus đó. Mô hình có thể chưa thấy ảnh quét của
một dòng nhưng đã thấy đúng chuỗi chữ ấy trên ảnh tổng hợp — và khi đó nó đọc dòng đó
dễ hơn một văn bản mới thật sự. Bài báo cũ ghi "possible text overlap was not audited";
script này đo đúng chỗ đó thay vì để nó thành một câu thừa nhận chung chung.

Hai con số, trả lời hai câu hỏi khác nhau:

  1. ĐỘ PHỦ theo dòng — mỗi dòng kiểm định có bao nhiêu phần chữ đã xuất hiện trong
     nhãn huấn luyện. Đo bằng n-gram ký tự (mặc định 20): dòng dài 60 ký tự có 41 cửa
     sổ 20 ký tự, đếm bao nhiêu cửa sổ có mặt trong nhãn huấn luyện. Dòng ngắn hơn n
     thì hỏi thẳng: cả dòng có là chuỗi con của nhãn huấn luyện nào không.
  2. NGUỒN RÒ RIÊNG — bao nhiêu ảnh TỔNG HỢP đã huấn luyện có chữ (>= 40 ký tự) nằm
     trong bản gõ của một văn bản kiểm định mà KHÔNG nằm trong bất kỳ tệp corpus nào
     khác. Những ảnh ấy chỉ có thể được dựng từ chính văn bản đó.

     Đếm thô "nhãn tổng hợp nằm trong bản gõ" thì KHÔNG dùng được: đo trên tập kiểm
     tra độc lập (văn bản ban hành sau khi dựng corpus, không thể rò) vẫn ra 1.326,
     nhiều hơn cả tập phát triển (939) — vì câu chữ pháp lý chung ("Căn cứ Luật Tổ
     chức Chính phủ...") có mặt ở mọi văn bản, và bản gõ càng dài càng chứa nhiều.

Độ phủ đo tách theo NGUỒN: trùng với dòng ảnh THẬT của văn bản khác phần lớn chỉ là
từ vựng pháp lý chung ("Căn cứ Luật Tổ chức Chính phủ...") — một văn bản mới hoàn
toàn cũng trùng cỡ đó. Phần đáng lo là trùng với ảnh TỔNG HỢP. Muốn biết con số nào
là "bình thường" thì chạy script trên một tập văn bản mới làm đối chứng.

So sánh KHÔNG phân biệt hoa thường: sinh_du_lieu.py viết hoa 25% số dòng sinh ra, nên
"DÂN SỰ; B) TẤT CẢ..." trên ảnh tổng hợp chính là "dân sự; b) tất cả..." trong bản gõ.

Cụm thể thức ("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "Nơi nhận:") văn bản nào cũng có,
trùng là tất yếu chứ không phải rò. Nên báo tách riêng phần THÂN BÀI.

DÒNG NGẮN LÀM PHỒNG ĐỘ PHỦ. Ô bảng "01", "chiếc", "11,06" là chuỗi con của gần như
mọi corpus, nên "phủ hết" ở dòng ngắn chẳng nói lên điều gì. Đo trên tập dev: văn
bản 9-2023-TTBLDTBXH chiếm 76% số dòng nhưng là một bảng kê — dòng trung bình 19,8 ký
tự, 77,8% số dòng lặp lại y hệt dòng khác. Nên báo thêm riêng DÒNG DÀI (>= 2n ký tự)
và tỉ lệ lặp nội bộ của từng văn bản; con số đem so giữa hai tập là con số dòng dài.

    python training/soat_trung_lap.py --tap training/du_lieu/kiem_dinh_that \\
        --ban-go training/du_lieu/quet --ra training/ket_qua/soat_trung_lap_dev.json
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import json
import pathlib
import unicodedata

GOC = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(GOC))
from do_moc import la_cum_the_thuc  # noqa: E402  — cùng một định nghĩa cụm thể thức

NHAN_HUAN_LUYEN = [GOC / "du_lieu/gop/nhan_huanluyen.txt"]
NGUON = ("tatCa", "tongHop", "anhThat")


def chuan_hoa(chuoi: str) -> str:
    """NFC, gộp khoảng trắng, bỏ phân biệt hoa thường."""
    return " ".join(unicodedata.normalize("NFC", chuoi).split()).casefold()


def doc_nhan(tep: pathlib.Path) -> list[tuple[str, str]]:
    ra = []
    for dong in tep.read_text(encoding="utf-8").splitlines():
        ten, _, nhan = dong.partition("\t")
        if nhan.strip():
            ra.append((ten, nhan))
    return ra


def ma_van_ban(ten_anh: str) -> str:
    """<mã văn bản>_<trang>_<thứ tự>.jpg -> <mã văn bản>"""
    return ten_anh.rsplit("_", 2)[0]


def tap_ngram(chuoi: list[str], n: int) -> tuple[set[str], str]:
    ra: set[str] = set()
    for c in chuoi:
        for i in range(len(c) - n + 1):
            ra.add(c[i:i + n])
    # Chuỗi nối để hỏi dòng ngắn hơn n có là chuỗi con của nhãn nào không
    return ra, "\n".join(chuoi)


def do_phu(c: str, n: int, nguon: tuple[set[str], str]) -> float:
    ngram, noi_lien = nguon
    if len(c) < n:
        return 1.0 if c and c in noi_lien else 0.0
    cua_so = [c[i:i + n] for i in range(len(c) - n + 1)]
    return sum(w in ngram for w in cua_so) / len(cua_so)


def tom_tat(dong: list[dict], nguon: str) -> dict:
    if not dong:
        return {"soDong": 0}
    ky_tu = sum(d["kyTu"] for d in dong)
    phu = [d["phu"][nguon] for d in dong]
    return {
        "soDong": len(dong),
        "phuTrungBinh": round(sum(phu) / len(dong), 4),
        # Trọng số theo ký tự: gần với cách CER tổng gộp cân các dòng
        "phuTheoKyTu": round(sum(p * d["kyTu"] for p, d in zip(phu, dong)) / max(ky_tu, 1), 4),
        "tiLeDongPhuHet": round(sum(p >= 1.0 for p in phu) / len(dong), 4),
        "tiLeDongPhuTu50": round(sum(p >= 0.5 for p in phu) / len(dong), 4),
        "tiLeDongKhongTrung": round(sum(p == 0.0 for p in phu) / len(dong), 4),
    }


def tom_tat_moi_nguon(dong: list[dict], dai_toi_thieu: int) -> dict:
    ra = {nguon: tom_tat(dong, nguon) for nguon in NGUON}
    dai = [d for d in dong if d["kyTu"] >= dai_toi_thieu]
    ra["dongDai"] = {nguon: tom_tat(dai, nguon) for nguon in NGUON}
    if dong:
        ra["kyTuTrungBinh"] = round(sum(d["kyTu"] for d in dong) / len(dong), 1)
        # Phần dòng là bản lặp y hệt một dòng khác của cùng tập con
        ra["tiLeLapNoiBo"] = round(1 - len({d["chuoi"] for d in dong}) / len(dong), 4)
    return ra


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--tap", type=pathlib.Path, required=True, help="thư mục có nhan.tsv của tập cần soát")
    bo.add_argument("--huan-luyen", type=pathlib.Path, nargs="+", default=NHAN_HUAN_LUYEN,
                    help="các tệp nhãn huấn luyện ĐÃ DÙNG (mặc định gop/nhan_huanluyen.txt)")
    bo.add_argument("--ban-go", type=pathlib.Path, default=None,
                    help="thư mục quet/ chứa <mã>/nhan_goc.txt, để đo nguồn rò sang ảnh tổng hợp")
    bo.add_argument("--corpus-goc", type=pathlib.Path, default=pathlib.Path("data/OCR"),
                    help="thư mục TXT đã gom làm corpus, để đo nguồn rò RIÊNG")
    bo.add_argument("--n", type=int, default=20, help="độ dài n-gram ký tự")
    bo.add_argument("--ra", type=pathlib.Path, default=None, help="ghi kết quả JSON")
    tham_so = bo.parse_args()
    n = tham_so.n

    huan = []
    for tep in tham_so.huan_luyen:
        huan.extend(doc_nhan(tep))
    chuoi = [(ten.startswith("th_"), chuan_hoa(nhan)) for ten, nhan in huan]
    tong_hop = [c for la_th, c in chuoi if la_th]
    print(f"Nhãn huấn luyện: {len(huan)} dòng ({len(tong_hop)} tổng hợp · "
          f"{len(huan) - len(tong_hop)} ảnh thật)")
    bo_nguon = {
        "tatCa": tap_ngram([c for _, c in chuoi], n),
        "tongHop": tap_ngram(tong_hop, n),
        "anhThat": tap_ngram([c for la_th, c in chuoi if not la_th], n),
    }

    theo_dong = []
    for ten, nhan in doc_nhan(tham_so.tap / "nhan.tsv"):
        c = chuan_hoa(nhan)
        theo_dong.append({"anh": ten, "vb": ma_van_ban(ten), "kyTu": len(c), "chuoi": c,
                          "theThuc": la_cum_the_thuc(" ".join(nhan.split())),
                          "phu": {nguon: do_phu(c, n, bo_nguon[nguon]) for nguon in NGUON}})

    dai = 2 * n
    ket_qua = {
        "tap": str(tham_so.tap), "n": n, "dongDaiTuKyTu": dai,
        "nhanHuanLuyen": [str(t) for t in tham_so.huan_luyen],
        "tatCa": tom_tat_moi_nguon(theo_dong, dai),
        "thanBai": tom_tat_moi_nguon([d for d in theo_dong if not d["theThuc"]], dai),
        "cumTheThuc": tom_tat_moi_nguon([d for d in theo_dong if d["theThuc"]], dai),
        "theoVanBan": {vb: tom_tat_moi_nguon([d for d in theo_dong if d["vb"] == vb], dai)
                       for vb in sorted({d["vb"] for d in theo_dong})},
    }

    if tham_so.ban_go:
        # Nguồn rò: nhãn tổng hợp nào nằm trọn trong bản gõ của một văn bản kiểm định.
        # Chỉ xét nhãn >= n ký tự, để một cụm ngắn chung chung không bị tính là rò.
        corpus = [chuan_hoa(t.read_text(encoding="utf-8", errors="replace"))
                  for t in sorted(tham_so.corpus_goc.rglob("*.txt"))]
        ro, rieng = {}, {}
        for vb in ket_qua["theoVanBan"]:
            tep = tham_so.ban_go / vb / "nhan_goc.txt"
            if not tep.exists():
                continue
            ban_go = chuan_hoa(tep.read_text(encoding="utf-8", errors="replace"))
            trong = [c for c in tong_hop if len(c) >= n and c in ban_go]
            ro[vb] = len(trong)
            # Mọi tệp corpus KHÁC bản gõ của chính văn bản này. So bằng nội dung vì tệp
            # trong quet/ là bản chép của tệp trong data/OCR.
            khac = "\n".join(t for t in corpus if t != ban_go)
            rieng[vb] = sum(1 for c in trong if len(c) >= 2 * n and c not in khac)
        ket_qua["nguonRo"] = {
            "soAnhTongHopDaHuanLuyen": len(tong_hop),
            "soAnhTongHopLayChuTuVanBanKiemDinh_tho": ro,
            "tong_tho": sum(ro.values()),
            "soAnhTongHopChiCoTrongVanBanKiemDinh": rieng,
            "tong": sum(rieng.values()),
        }

    in_bang(ket_qua)
    if tham_so.ra:
        tham_so.ra.parent.mkdir(parents=True, exist_ok=True)
        tham_so.ra.write_text(json.dumps(ket_qua, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\n-> {tham_so.ra}")


def in_bang(k: dict) -> None:
    print("\n" + "=" * 84)
    print(f"{'':26s} {'nguồn':>9s} {'dòng':>6s} {'phủ TB':>8s} {'phủ/ký tự':>10s}"
          f" {'phủ hết':>8s} {'≥50%':>7s} {'0%':>7s}")
    ten_nguon = {"tatCa": "mọi nhãn", "tongHop": "tổng hợp", "anhThat": "ảnh thật"}
    dai = f"dòng ≥{k['dongDaiTuKyTu']} ký tự"
    hang = [("TẤT CẢ", k["tatCa"], NGUON), ("  thân bài", k["thanBai"], NGUON),
            (f"  thân bài, {dai}", k["thanBai"]["dongDai"], NGUON),
            ("  cụm thể thức", k["cumTheThuc"], ("tatCa",))]
    hang += [(f"  {vb}", t, ("tatCa", "tongHop")) for vb, t in k["theoVanBan"].items()]
    hang += [(f"  {vb}, dòng dài", t["dongDai"], ("tongHop",)) for vb, t in k["theoVanBan"].items()]
    for ten, t, cac_nguon in hang:
        for i, nguon in enumerate(cac_nguon):
            tt = t[nguon]
            if not tt.get("soDong"):
                continue
            print(f"{ten if i == 0 else '':26s} {ten_nguon[nguon]:>9s} {tt['soDong']:6d}"
                  f" {tt['phuTrungBinh'] * 100:7.1f}% {tt['phuTheoKyTu'] * 100:9.1f}%"
                  f" {tt['tiLeDongPhuHet'] * 100:7.1f}% {tt['tiLeDongPhuTu50'] * 100:6.1f}%"
                  f" {tt['tiLeDongKhongTrung'] * 100:6.1f}%")
    print("-" * 84)
    for vb, t in k["theoVanBan"].items():
        print(f"  {vb:24s} ký tự/dòng {t['kyTuTrungBinh']:6.1f} · dòng lặp nội bộ {t['tiLeLapNoiBo'] * 100:5.1f}%")
    if "nguonRo" in k:
        r = k["nguonRo"]
        print("-" * 84)
        print(f"Ảnh tổng hợp (>= {2 * k['n']} ký tự) CHỈ có thể dựng từ bản gõ của tập này: {r['tong']}"
              f" / {r['soAnhTongHopDaHuanLuyen']}   (đếm thô, lẫn câu chữ chung: {r['tong_tho']})")
        for vb, so in r["soAnhTongHopChiCoTrongVanBanKiemDinh"].items():
            print(f"  {vb:22s} {so:6d}")
    print("=" * 84)


if __name__ == "__main__":
    main()
