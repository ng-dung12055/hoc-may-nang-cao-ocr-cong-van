"""Truy nguồn từng dòng cảnh báo; không đổi tiêu chí trùng hoặc tự loại dữ liệu."""

import argparse
from collections import defaultdict
from datetime import datetime, timezone
from difflib import SequenceMatcher
import hashlib
import html
import json
from pathlib import Path
import re
import sys

from bo_du_lieu_chuan import cap_pdf_txt
from kiem_tra_trung_lap import nguon_phat_trien
from loai_tru_corpus import BoLocDong, chuan_hoa_dong, gram


def sha256(tep):
    return hashlib.sha256(Path(tep).read_bytes()).hexdigest()


class TruyNguonDong(BoLocDong):
    """Thêm chứng cứ nguồn vào bộ lọc hiện có, giữ nguyên phép so sánh."""

    def __init__(self, tep):
        super().__init__(tep)
        self.ban_chu = []
        self.vi_tri = defaultdict(list)
        for p in tep:
            for so, raw in enumerate(p.read_text(encoding="utf-8-sig", errors="replace").splitlines(), 1):
                dong = chuan_hoa_dong(raw)
                if not dong:
                    continue
                if dong not in self.vi_tri:
                    self.ban_chu.append(dong)
                self.vi_tri[dong].append({"tep": str(p), "dong": so, "chu": raw})
        # Chỉ mục phải cùng thứ tự với BoLocDong, kể cả khi nhiều tệp lặp nội dung.
        if len(self.ban_chu) != len(self.dong):
            raise ValueError("Chỉ mục nguồn không khớp bộ lọc")

    def tim(self, raw):
        dong = chuan_hoa_dong(raw)
        g = gram(dong)
        if dong in self.chinh_xac:
            return [{"kieu": "chinh_xac", "jaccard": 1.0, "phu_test": 1.0,
                     "phu_nguon": 1.0, "chu_chuan_hoa": dong,
                     "vi_tri": self.vi_tri[dong]}]
        if len(g) < 8:
            return []
        ung_vien = defaultdict(int)
        for m in g:
            for i in self.chi_muc.get(m, ()):
                ung_vien[i] += 1
        khop = []
        for i, giao in ung_vien.items():
            ref = self.dong[i]
            if len(ref) < 8:
                continue
            jaccard = giao / (len(g) + len(ref) - giao)
            phu_ngan = giao / min(len(g), len(ref))
            if jaccard >= 0.8 or phu_ngan >= 0.8:
                chu = self.ban_chu[i]
                khop.append({"kieu": "gan_8gram", "jaccard": jaccard,
                             "phu_test": giao / len(g), "phu_nguon": giao / len(ref),
                             "chu_chuan_hoa": chu, "vi_tri": self.vi_tri[chu]})
        return sorted(khop, key=lambda x: (-x["jaccard"], -x["phu_test"], x["chu_chuan_hoa"]))


def goi_y_nhom(raw):
    """Dấu hiệu rà soát, không phải quyết định rằng dòng trùng là vô hại."""
    dong = chuan_hoa_dong(raw)
    if re.match(r"^(cộng h[oò]a xã hội chủ nghĩa việt nam|độc lập\s*[-–]\s*tự do|nơi nhận\s*:|lưu\s*:)", dong):
        return "dau_hieu_the_thuc"
    if dong.startswith("căn cứ"):
        return "dau_hieu_vien_dan_phap_luat"
    if len(dong) < 25:
        return "chuoi_ngan_can_xem_nguon"
    return "noi_dung_can_ra_soat"


def them_doan_lien_tiep(raw, hit):
    """Phân biệt tập gram rải rác với đoạn liên tiếp, không đổi cờ trùng."""
    test = chuan_hoa_dong(raw)
    ref = hit["chu_chuan_hoa"]
    match = SequenceMatcher(None, test, ref, autojunk=False).find_longest_match()
    hit["doan_lien_tiep_dai_nhat"] = {"chu": test[match.a:match.a + match.size],
                                     "so_ky_tu": match.size,
                                     "ti_le_ky_tu_test": match.size / len(test),
                                     "test_bat_dau": match.a, "nguon_bat_dau": match.b}
    hit["test_nam_nguyen_trong_nguon"] = test in ref
    return hit


def viet_html(bao_cao, tep):
    esc = html.escape
    rows = []
    for vb in bao_cao["van_ban"]:
        for d in vb["dong_trung"]:
            refs = []
            for nhom, chi_tiet in d["doi_chieu"].items():
                if not chi_tiet["trung"]:
                    continue
                hit = chi_tiet["khop_hang_dau"][0]
                ref = hit["vi_tri"][0]
                refs.append(f"<details><summary>{esc(nhom)}: {esc(hit['kieu'])}; "
                            f"Jaccard {hit['jaccard']:.3f}; phủ test {hit['phu_test']:.3f}; "
                            f"{chi_tiet['so_chuoi_nguon_khop']} chuỗi nguồn</summary>"
                            f"<p>Đoạn liên tiếp dài nhất: {hit['doan_lien_tiep_dai_nhat']['so_ky_tu']} ký tự "
                            f"({hit['doan_lien_tiep_dai_nhat']['ti_le_ky_tu_test']:.1%} dòng test): "
                            f"<b>{esc(hit['doan_lien_tiep_dai_nhat']['chu'])}</b></p>"
                            f"<p>{esc(ref['tep'])}, dòng {ref['dong']}</p>"
                            f"<pre>{esc(ref['chu'])}</pre></details>")
            rows.append(f"<tr data-group='{d['goi_y_nhom']}'><td>{esc(vb['ma_van_ban'])}<br>"
                        f"trang {d['trang']}, dòng {d['dong_trang']}</td>"
                        f"<td>{esc(d['goi_y_nhom'])}<pre>{esc(d['chu'])}</pre></td>"
                        f"<td>{''.join(refs)}</td></tr>")
    text = """<!doctype html><html lang="vi"><meta charset="utf-8">
<title>Đối chiếu từng dòng trùng với dữ liệu OCR đã dùng</title>
<style>body{font:15px system-ui;margin:24px}table{border-collapse:collapse;width:100%}
td,th{border:1px solid #ccc;padding:10px;vertical-align:top}pre{white-space:pre-wrap;
overflow-wrap:anywhere;font:14px system-ui;max-width:650px}summary{cursor:pointer}
.note{background:#fff3cf;padding:16px}select{padding:8px;margin:12px 0}</style>
<h1>Rà soát trùng lặp theo từng dòng</h1>
<p class="note">Các nhóm là dấu hiệu tự động để đọc chứng cứ, chưa phải xác nhận của người rà soát.
Không loại dòng khó, không đổi ngưỡng 5%, không gọi tập này sạch chỉ vì có mẫu thể thức chung.
Mở từng nguồn đối chiếu; JSON chứa tối đa ba chuỗi khớp đầu và số lượng tất cả chuỗi khớp.</p>
<label>Lọc dấu hiệu: <select id="filter"><option value="">Tất cả</option>
<option>dau_hieu_the_thuc</option><option>dau_hieu_vien_dan_phap_luat</option>
<option>chuoi_ngan_can_xem_nguon</option><option>noi_dung_can_ra_soat</option></select></label>
<table><thead><tr><th>Văn bản/vị trí nhãn</th><th>Dòng kiểm tra</th><th>Chứng cứ nguồn</th></tr></thead><tbody>
""" + "\n".join(rows) + """</tbody></table><script>
document.getElementById('filter').addEventListener('change',e=>{
document.querySelectorAll('tbody tr').forEach(r=>r.hidden=Boolean(e.target.value)&&r.dataset.group!==e.target.value);
});</script></html>"""
    tep.write_text(text, encoding="utf-8")


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--nhan", type=Path, default=Path("data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi"))
    a.add_argument("--ocr", type=Path, default=Path("data/OCR"))
    a.add_argument("--corpus", type=Path, default=Path("training/du_lieu/corpus.txt"))
    a.add_argument("--ra", type=Path, default=Path("output/phan_tich_trung_lap"))
    args = a.parse_args()
    cac_tep = sorted(args.ocr.rglob("*.txt"))
    if not cac_tep or not args.corpus.is_file():
        raise ValueError("Thiếu nguồn đối chiếu OCR/corpus")
    if args.ocr.resolve() != Path("data/OCR").resolve():
        raise ValueError("Đối chiếu 30 cặp dùng GOC hiện có; --ocr phải là data/OCR")
    caps = cap_pdf_txt()
    dev = nguon_phat_trien(cac_tep)
    nguon = {"data_OCR": cac_tep, "corpus_tong_hop": [args.corpus],
             "nam_van_ban_phat_trien": dev,
             "txt_cua_cac_cap_scan": sorted({c["txt"] for c in caps})}
    loc = {ten: TruyNguonDong(tep) for ten, tep in nguon.items()}
    taphan = sorted(args.nhan.glob("*/ban_chuan_trang/trang_*.txt"))
    if not taphan:
        raise ValueError("Không có nhãn trang; không tự tạo nhãn từ OCR")
    ban_quet_cu = defaultdict(list)
    for p in sorted(args.ocr.rglob("*.pdf")):
        ban_quet_cu[sha256(p)].append(str(p))
    vans = {}
    hashes = {str(p): sha256(p) for p in set(cac_tep + [args.corpus])}
    for p in taphan:
        ma = p.parent.parent.name
        trang = int(p.stem.split("_")[-1])
        hashes[str(p)] = sha256(p)
        vb = vans.setdefault(ma, {"ma_van_ban": ma, "so_dong": 0, "dong_trung": [],
                                 "theo_nhom_nguon": {ten: {"so_dong_trung": 0, "so_dong_chinh_xac": 0,
                                 "so_dong_chinh_xac_tu_60_ky_tu": 0} for ten in loc}})
        for so, raw in enumerate(p.read_text(encoding="utf-8-sig").splitlines(), 1):
            if not chuan_hoa_dong(raw):
                continue
            vb["so_dong"] += 1
            doi_chieu = {}
            for ten, l in loc.items():
                khop = l.tim(raw)
                # Khóa kiểm tra: công cụ giải thích không được làm đổi kết quả bộ lọc.
                if bool(khop) != l.trung(raw):
                    raise ValueError(f"Không khớp bộ lọc: {p}:{so}")
                if khop:
                    t = vb["theo_nhom_nguon"][ten]
                    t["so_dong_trung"] += 1
                    if khop[0]["kieu"] == "chinh_xac":
                        t["so_dong_chinh_xac"] += 1
                        t["so_dong_chinh_xac_tu_60_ky_tu"] += len(chuan_hoa_dong(raw)) >= 60
                doi_chieu[ten] = {"trung": bool(khop), "so_chuoi_nguon_khop": len(khop),
                                  "khop_hang_dau": [them_doan_lien_tiep(raw, h) for h in khop[:3]]}
            if any(x["trung"] for x in doi_chieu.values()):
                vb["dong_trung"].append({"tep_nhan": str(p), "trang": trang, "dong_trang": so,
                    "chu": raw, "goi_y_nhom": goi_y_nhom(raw), "doi_chieu": doi_chieu})
    for ma, vb in vans.items():
        p = Path("data/test_ung_vien/scan_that") / ma / "ban_quet.pdf"
        if not p.is_file():
            raise ValueError(f"Thiếu PDF ứng viên: {p}")
        hashes[str(p)] = sha256(p)
        vb["pdf_cu_trung_sha256"] = ban_quet_cu.get(hashes[str(p)], [])
        vb["canh_bao"] = []
        for ten, v in vb["theo_nhom_nguon"].items():
            v["ti_le_trung"] = v["so_dong_trung"] / vb["so_dong"]
            if v["ti_le_trung"] > 0.05:
                vb["canh_bao"].append(ten)
    report = {"schema": "overlap-source-audit-v1", "generated_at": datetime.now(timezone.utc).isoformat(),
              "purpose": "Data audit only; not OCR performance and not a declaration of an untouched test set",
              "phuong_phap": "Giữ BoLocDong: exact hoặc Jaccard 8-gram >=0.8 hoặc phủ chuỗi ngắn >=0.8; cảnh báo >5% dòng",
              "ghi_chu": "60 ký tự chỉ là nhóm báo cáo độ dài, không thay ngưỡng trùng hay loại dòng. Gợi ý thể thức/viện dẫn không được tự coi là vô hại. Độ phủ 8-gram là độ phủ tập, có thể đến từ những vị trí rải rác trong đoạn rất dài; không đồng nghĩa sao chép liên tiếp.",
              "nguon": {ten: [str(p) for p in tep] for ten, tep in nguon.items()},
              "so_cap_scan": len(caps), "sha256_tep": hashes, "van_ban": list(vans.values())}
    args.ra.mkdir(parents=True, exist_ok=True)
    (args.ra / "trung_lap_tung_dong.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    viet_html(report, args.ra / "doi_chieu_trung_lap.html")
    lines = ["# Báo cáo truy nguồn dòng trùng", "", "Giữ nguyên bộ lọc/ngưỡng; đây là kiểm tra dữ liệu, không phải kết quả CER/WER.", "",
             "| Văn bản | Số dòng | 70 TXT: trùng/exact ≥60 ký tự | TXT cặp scan: trùng/exact ≥60 | Corpus: trùng/exact ≥60 | Dev: trùng/exact ≥60 |", "|---|---:|---:|---:|---:|---:|"]
    for vb in report["van_ban"]:
        cells = [f"{vb['ma_van_ban']}", str(vb["so_dong"])]
        for ten in ("data_OCR", "txt_cua_cac_cap_scan", "corpus_tong_hop", "nam_van_ban_phat_trien"):
            v = vb["theo_nhom_nguon"][ten]
            cells.append(f"{v['so_dong_trung']}/{v['so_dong_chinh_xac_tu_60_ky_tu']}")
        lines.append("| " + " | ".join(cells) + " |")
    lines += ["", "## Diễn giải", "", "- Exact ≥60 ký tự là dòng dài khớp hoàn toàn sau chuẩn hóa; chưa phải bằng chứng cả văn bản từng được dùng huấn luyện.",
              "- 70 TXT là toàn bộ nguồn đã có; TXT cặp scan là tập con được ghép bằng công cụ của repo. Cột corpus cho biết chồng lấp với corpus hiện trên máy, không chứng minh tệp nào thực sự đi vào checkpoint còn thiếu.",
              "- Độ phủ 8-gram là độ phủ tập, không yêu cầu các gram nằm cạnh nhau. Với một đoạn corpus rất dài, gram rải rác có thể gây cảnh báo dù không có cả dòng test nằm liên tiếp. HTML/JSON bổ sung đoạn chữ liên tiếp dài nhất của ba chuỗi khớp đầu, không đổi cờ trùng.",
              "- Quốc hiệu/tiêu ngữ, viện dẫn và chuỗi ngắn được đánh dấu để đọc nguồn. Chúng vẫn tính vào tỷ lệ, không được tự loại để hạ cảnh báo.",
              f"- PDF trùng byte với dữ liệu cũ: {sum(bool(v['pdf_cu_trung_sha256']) for v in report['van_ban'])}/{len(vans)}. Không trùng byte chưa chứng minh không trùng nội dung hoặc ảnh đã được biến đổi.",
              f"- Có cảnh báo trên ít nhất một nguồn: {sum(bool(v['canh_bao']) for v in report['van_ban'])}/{len(vans)}; tập vẫn chưa được xác nhận độc lập.",
              "", "## File và lệnh", "", "`python training/phan_tich_trung_lap.py`", "", "Mở `doi_chieu_trung_lap.html` để xem vị trí và dòng nguồn; `trung_lap_tung_dong.json` lưu chứng cứ cùng SHA-256.",
              "Không sửa nguồn, corpus, nhãn hoặc kết quả accuracy cũ. Chỉ sau khi rà soát chồng lấp/phạm vi nhãn và có checkpoint mới có thể chạy benchmark."]
    (args.ra / "BAO_CAO_TRUNG_LAP.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Đã đối chiếu {len(vans)} văn bản; {len(taphan)} trang. Báo cáo: {args.ra}")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (ValueError, OSError) as loi:
        sys.exit(str(loi))
