"""Cắt ảnh dòng từ bản scan THẬT, gán nhãn đúng lấy từ bản gõ tay.

Đây là chỗ bộ dữ liệu data/OCR đáng giá nhất, và cũng là chỗ dễ làm hỏng nhất.

VÌ SAO KHÔNG CHỈ DÙNG ẢNH TỔNG HỢP. Mô hình học trên ảnh do mình tự dựng sẽ giỏi
trên đúng thứ mình tự dựng. Những khiếm khuyết làm OCR sai trên bản scan thật —
mực lem, giấy ố, chữ dính nhau, khung dò lệch một chút — không mô phỏng đúng được
bằng vài phép làm nhiễu. Ở đây có 30 văn bản scan thật kèm bản gõ tay từ Word, tức
NHÃN ĐÚNG ĐÃ CÓ SẴN cho khoảng 1183 trang. Chỉ còn thiếu một việc: biết dòng nào
trên ảnh ứng với đoạn nào trong bản gõ.

CÁCH GHÉP. Nối chữ OCR đọc được của cả trang theo trình tự đọc, rồi so khớp chuỗi
đó với bản gõ tay bằng difflib để tìm các ĐOẠN TRÙNG KHỚP DÀI. Các đoạn ấy là mốc
neo; từ chúng suy ra mỗi khung chữ trên ảnh ứng với khoảng nào trong bản gõ, và
khoảng đó chính là nhãn đúng của khung.

VÌ SAO CÁCH NÀY ĐỨNG VỮNG dù OCR đang sai: nó không cần OCR đọc đúng cả dòng, chỉ
cần đủ chữ đọc đúng ở QUANH dòng đó để đặt được mốc neo. Nhờ vậy giữ được đúng
những dòng OCR đọc SAI mà vẫn gán được nhãn ĐÚNG — chính là loại mẫu quý nhất để
huấn luyện, vì nó dạy mô hình đúng chỗ nó đang hỏng.

BỐN LỚP CHẶN, vì nhãn sai còn tệ hơn không có nhãn — mô hình sẽ học thuộc điều sai:

  1. Chỉ nhận khung nằm GIỮA hai mốc neo, không suy diễn ra ngoài vùng đã neo.
  2. Cắt nhãn theo ranh giới TỪ, không cắt giữa chừng một chữ.
  3. Bỏ khung có nhãn lệch quá xa chữ OCR đọc được (mặc định trên 40% ký tự) —
     lệch tới mức đó thì gần như chắc chắn là ghép nhầm chỗ chứ không phải OCR tồi.
  4. Bỏ khung có độ dài nhãn chênh lệch quá nhiều so với bề rộng ảnh.

VỀ NGƯỠNG LỆCH Ở LỚP CHẶN THỨ 3 — ghi lại cả lập luận SAI lẫn số liệu bác nó, vì
lập luận sai ấy nghe rất xuôi tai.

Lập luận: lớp chặn này loại đúng những dòng OCR đọc tệ nhất, nên dùng nó cho tập
KIỂM ĐỊNH là tự chấm điểm mình trên một đề đã bỏ hết câu khó. Mà nới ngưỡng thì
không sao, vì vị trí nhãn do MỐC NEO quyết định — neo lấy từ chữ CHUNG QUANH dòng
chứ không phải từ chính dòng đó.

Nghe rất hợp lý. Nhưng dựng ảnh đối chiếu rồi soi 12 mẫu trong dải 0,40-0,75 thì
gần như TẤT CẢ đều là nhãn HỎNG, và hỏng theo đúng một kiểu: nhãn thừa hoặc thiếu
chữ ở hai đầu, chứ không phải OCR đọc kém.

    ảnh "- Lưu: VT, V03(P5)."        nhãn "Lưu: VT, V03(P5). BỘ TRƯỞNG"
    ảnh "- Người bị giữ;"            nhãn "- Người bị giữ; - …(7)… …(8)… (chữ ký, dấu)"
    ảnh "tờ, hồ sơ nuôi con nuôi"    nhãn "sơ nuôi con nuôi"

Lý do: biểu mẫu hành chính đầy dòng chấm điền tay ("Địa chỉ email:………………"). Chuỗi
dấu chấm dài khớp được với bất cứ chuỗi dấu chấm nào khác, nên mốc neo bám nhầm và
ranh giới nhãn trượt đi. Neo đúng là vững, nhưng ở đây neo không đúng.

Và cái giá của việc giữ ngưỡng chặt thì NHỎ: cả dải 0,40-0,75 chỉ có 113 trên 8227
mẫu, tức 1,4%. Bỏ 1,4% mẫu để khỏi nhận về gần 1,4% nhãn sai là món hời.

Kết luận: dùng 0,40 cho CẢ huấn luyện lẫn kiểm định. Tham số --lech-toi-da giữ lại
để ai muốn tự kiểm chứng lại chuyện này thì đổi được.

    python training/gom_dong_that.py --ra training/du_lieu/dong_that --xem 40
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import difflib
import json
import pathlib
import unicodedata

# Ngưỡng nhận một khung: tỉ lệ ký tự lệch giữa chữ OCR đọc được và nhãn suy ra.
#
# CHỐT BẰNG CÁCH SOI TẬN MẮT từng dải, mỗi dải 12 mẫu bốc ngẫu nhiên, chứ không
# chọn cho tròn số:
#
#   dải lệch      phần mẫu   nhãn đúng khi soi tay
#   = 0             70,6%    chắc đúng — hai nguồn độc lập nói giống hệt nhau
#   0,001-0,10      13,9%    11/12   <- phần DẠY ĐƯỢC: nhãn sửa đúng chỗ OCR sai
#   0,10-0,20        5,3%     6/12       ("bố tri"->"bố trí", "TT-NHN"->"TT-NHNN")
#   0,20-0,40        4,0%     2/12
#
# Nên lấy 0,10. Hai dải trên hỏng theo cùng một kiểu và rất khó thấy nếu chỉ nhìn
# con số: biểu mẫu hành chính lặp lại y hệt hàng chục lần ("Quan hệ phối hợp",
# "Quyền hạn cụ thể"), mốc neo bám nhầm sang một dòng khác của cùng bảng rồi kéo
# theo số ô bên cạnh vào nhãn. Ca nguy hiểm nhất bắt được: ảnh ghi "Giảng viên...
# nghề nghiệp chính" mà nhãn thành "Giáo viên... nghề nghiệp cao cấp" — sai hẳn
# nội dung nhưng nhìn vẫn rất hợp lý.
LECH_TOI_DA = 0.10
NEO_TOI_THIEU = 8       # đoạn trùng ngắn hơn ngần này ký tự không đáng tin làm mốc
DAI_NHAN_TOI_THIEU = 2
# Bề rộng ảnh chia cho số ký tự phải nằm trong khoảng hợp lý của chữ in — lệch xa
# nghĩa là ghép nhầm một nhãn dài vào một khung ngắn (hoặc ngược lại).
RONG_MOI_KY_TU = (0.12, 2.5)  # theo chiều cao dòng


def chuan_hoa(chuoi: str) -> str:
    """NFC + gộp khoảng trắng. Bắt buộc NFC vì tiếng Việt có hai cách mã hoá."""
    return " ".join(unicodedata.normalize("NFC", chuoi).split())


def khoang_cach(a: str, b: str) -> int:
    truoc = list(range(len(b) + 1))
    for i, ka in enumerate(a, 1):
        hien_tai = [i]
        for j, kb in enumerate(b, 1):
            hien_tai.append(min(truoc[j] + 1, hien_tai[j - 1] + 1, truoc[j - 1] + (ka != kb)))
        truoc = hien_tai
    return truoc[len(b)]


def dong_theo_trinh_tu(ket_qua: dict) -> list[dict]:
    """Các khung chữ của một trang, theo đúng trình tự đọc mà dịch vụ đã sắp."""
    giu = (ket_qua.get("debug") or {}).get("kept") or []
    # `line` là chỉ số dải ngang, `x0` là vị trí trái — cùng nhau cho trình tự đọc
    return sorted(giu, key=lambda k: (k.get("line", 0), k.get("x0", 0.0)))


def ghep_moc_neo(chu_ocr: str, chu_dung: str) -> list[tuple[int, int, int]]:
    """Các đoạn trùng khớp đủ dài giữa chữ OCR và bản gõ tay."""
    so = difflib.SequenceMatcher(None, chu_ocr, chu_dung, autojunk=False)
    return [(i, j, n) for i, j, n in so.get_matching_blocks() if n >= NEO_TOI_THIEU]


def vi_tri_trong_ban_dung(vi_tri: int, neo: list[tuple[int, int, int]], dau: bool) -> int | None:
    """Đổi một vị trí trong chuỗi OCR sang vị trí tương ứng trong bản gõ tay.

    CHỈ nội suy bên trong vùng đã có mốc neo. Ngoài vùng đó thì trả None để nơi gọi
    bỏ khung — suy diễn ra ngoài chính là cách sinh ra nhãn sai mà nhìn vẫn hợp lý.
    """
    for i, j, n in neo:
        if i <= vi_tri < i + n:            # rơi đúng vào một đoạn trùng
            return j + (vi_tri - i)
        if vi_tri < i:                     # nằm giữa hai đoạn trùng
            return j if dau else None
    cuoi = neo[-1]
    return cuoi[1] + cuoi[2] if not dau and vi_tri <= cuoi[0] + cuoi[2] else None


def nan_theo_tu(chu: str, dau: int, cuoi: int) -> tuple[int, int]:
    """Đẩy hai đầu ra ranh giới từ gần nhất, để nhãn không bị cắt giữa chừng một chữ."""
    while dau > 0 and not chu[dau - 1].isspace() and not chu[dau].isspace():
        dau -= 1
    while cuoi < len(chu) and not chu[cuoi - 1].isspace() and not chu[cuoi].isspace():
        cuoi += 1
    return dau, cuoi


def gan_nhan_mot_trang(ket_qua: dict, chu_dung: str, tu_vi_tri: int,
                       lech_toi_da: float = LECH_TOI_DA,
                       he_so_cua_so: int = 1) -> tuple[list[dict], int, bool]:
    """Gán nhãn đúng cho từng khung chữ của một trang.

    Trả về (khung đã gán, vị trí kết thúc trong bản gõ tay, có neo được không).
    Vị trí kết thúc để trang sau tìm tiếp từ đó — bản gõ dài hàng chục nghìn ký tự,
    dò lại từ đầu mỗi trang vừa chậm vừa dễ neo nhầm vào một đoạn giống hệt chỗ khác.
    """
    khung = dong_theo_trinh_tu(ket_qua)
    if not khung:
        return [], tu_vi_tri, False

    manh, vi_tri = [], []
    for k in khung:
        chu = chuan_hoa(k.get("text", ""))
        vi_tri.append((len(" ".join(manh)) + (1 if manh else 0), chu))
        manh.append(chu)
    chu_ocr = " ".join(manh)
    if len(chu_ocr) < NEO_TOI_THIEU:
        return [], tu_vi_tri, False

    # Cửa sổ tìm kiếm: rộng gấp ba trang hiện tại và lùi lại một chút, đủ chỗ cho
    # phần bản gõ có mà bản scan không có (mục lục, chú thích cuối trang). Sau mỗi
    # trang không neo được thì nơi gọi nới hệ số này ra, xem chú thích ở vòng lặp.
    dau_cua_so = max(0, tu_vi_tri - len(chu_ocr) * he_so_cua_so // 2)
    cua_so = chu_dung[dau_cua_so:dau_cua_so + len(chu_ocr) * (2 * he_so_cua_so + 1) + 200]
    neo = ghep_moc_neo(chu_ocr, cua_so)
    if not neo:
        return [], tu_vi_tri, False

    ra = []
    for chi_so, (bat_dau, chu) in enumerate(vi_tri):
        if not chu:
            continue
        d = vi_tri_trong_ban_dung(bat_dau, neo, dau=True)
        c = vi_tri_trong_ban_dung(bat_dau + len(chu), neo, dau=False)
        if d is None or c is None or c <= d:
            continue
        d, c = nan_theo_tu(cua_so, d, c)
        nhan = chuan_hoa(cua_so[d:c])
        if len(nhan) < DAI_NHAN_TOI_THIEU:
            continue
        lech = khoang_cach(chu, nhan) / max(len(nhan), 1)
        if lech > lech_toi_da:
            continue
        k = khung[chi_so]
        cao = max(float(k.get("cropH") or 1), 1.0)
        rong_moi_ky_tu = float(k.get("cropW") or 0) / cao / max(len(nhan), 1)
        if not RONG_MOI_KY_TU[0] <= rong_moi_ky_tu <= RONG_MOI_KY_TU[1]:
            continue
        ra.append({"khung": k, "nhan": nhan, "ocr": chu, "lech": round(lech, 3)})

    cuoi_neo = neo[-1]
    return ra, dau_cua_so + cuoi_neo[1] + cuoi_neo[2], True


def cat_anh(anh, quad, ti_le_le: float):
    """Cắt ảnh dòng theo tứ giác, nới thêm lề — đúng cách dịch vụ OCR vẫn làm."""
    import cv2
    import numpy as np

    p = np.array(quad, dtype=np.float32)
    ngang = ((p[1] - p[0]) + (p[2] - p[3])) / 2.0
    doc = ((p[3] - p[0]) + (p[2] - p[1])) / 2.0
    dai_ngang, cao_doc = float(np.linalg.norm(ngang)), float(np.linalg.norm(doc))
    if ti_le_le > 0 and 1.0 <= cao_doc < dai_ngang:
        lech_n = ngang / dai_ngang * (ti_le_le * cao_doc)
        lech_d = doc / cao_doc * (ti_le_le * cao_doc)
        p = np.array([p[0] - lech_n - lech_d, p[1] + lech_n - lech_d,
                      p[2] + lech_n + lech_d, p[3] - lech_n + lech_d], dtype=np.float32)

    rong = int(max(np.linalg.norm(p[0] - p[1]), np.linalg.norm(p[2] - p[3])))
    cao = int(max(np.linalg.norm(p[0] - p[3]), np.linalg.norm(p[1] - p[2])))
    if rong < 8 or cao < 8:
        return None
    chuan = np.float32([[0, 0], [rong, 0], [rong, cao], [0, cao]])
    ra = cv2.warpPerspective(anh, cv2.getPerspectiveTransform(p, chuan), (rong, cao),
                             borderMode=cv2.BORDER_REPLICATE, flags=cv2.INTER_CUBIC)
    return np.rot90(ra) if ra.shape[0] / ra.shape[1] >= 1.5 else ra


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--quet", type=pathlib.Path, default=pathlib.Path("training/du_lieu/quet"))
    bo.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu/dong_that"))
    bo.add_argument("--le", type=float, default=0.12, help="khớp OCR_CROP_MARGIN của dịch vụ")
    bo.add_argument("--xem", type=int, default=0, help="xuất N mẫu ra HTML để soi bằng mắt")
    # Đừng nới ngưỡng này nếu chưa đọc phần ghi ở đầu tệp: đã thử nới lên 0,75 và
    # soi tận mắt, dải 0,40-0,75 gần như toàn nhãn hỏng ở hai đầu do dòng chấm điền
    # tay trong biểu mẫu làm mốc neo bám nhầm.
    bo.add_argument("--lech-toi-da", type=float, default=LECH_TOI_DA,
                    help="tỉ lệ ký tự lệch tối đa giữa chữ OCR đọc và nhãn suy ra")
    tham_so = bo.parse_args()

    import cv2
    import numpy as np

    if not tham_so.quet.is_dir():
        sys.exit(f"Không thấy {tham_so.quet}. Chạy quet_scan.py trước.")
    tham_so.ra.mkdir(parents=True, exist_ok=True)

    nhan_ra, thong_ke, mau_xem, chi_tiet = [], {}, [], []
    for thu_muc in sorted(p for p in tham_so.quet.iterdir() if p.is_dir()):
        tep_nhan = thu_muc / "nhan_goc.txt"
        trang = sorted(thu_muc.glob("trang_*.json"))
        if not tep_nhan.exists() or not trang:
            continue
        chu_dung = chuan_hoa(tep_nhan.read_text(encoding="utf-8", errors="replace"))
        vi_tri, so_khung, so_nhan, muc = 0, 0, 0, 0
        truot_lien, buoc_trung_binh, so_trang_neo = 0, 0.0, 0
        for tep in trang:
            ket_qua = json.loads(tep.read_text(encoding="utf-8"))
            muc = (ket_qua.get("nguon") or {}).get("mucNhieu", 0)
            gan, vi_tri_moi, neo_duoc = gan_nhan_mot_trang(
                chu_dung=chu_dung, ket_qua=ket_qua, tu_vi_tri=vi_tri,
                lech_toi_da=tham_so.lech_toi_da, he_so_cua_so=1 + truot_lien)
            so_khung += len(dong_theo_trinh_tu(ket_qua))

            if neo_duoc:
                # Học nhịp: trung bình mỗi trang tiêu bao nhiêu ký tự của bản gõ.
                if vi_tri_moi > vi_tri:
                    so_trang_neo += 1
                    buoc_trung_binh += (vi_tri_moi - vi_tri - buoc_trung_binh) / so_trang_neo
                vi_tri, truot_lien = vi_tri_moi, 0
            else:
                # KHÔNG để con trỏ đứng yên. Trang không neo được thường là bảng
                # biểu hoặc phụ lục — trình tự đọc của OCR khác hẳn bản gõ. Giữ
                # nguyên con trỏ thì mọi trang SAU đó cũng lệch theo và mất sạch:
                # đo thật, tỉ lệ gán được nhãn tụt từ 92% ở hai trang đầu xuống 66%
                # khi chạy cả tệp. Đẩy con trỏ đi đúng một nhịp trung bình rồi nới
                # cửa sổ tìm kiếm ra, để trang sau còn cơ hội bắt lại.
                truot_lien += 1
                vi_tri += int(buoc_trung_binh) if so_trang_neo else 0
            if not gan:
                continue
            ten_anh = (ket_qua.get("nguon") or {}).get("anh")
            duong_anh = thu_muc / ten_anh if ten_anh else None
            if not duong_anh or not duong_anh.exists():
                continue
            anh = cv2.imdecode(np.frombuffer(duong_anh.read_bytes(), np.uint8), cv2.IMREAD_COLOR)
            if anh is None:
                continue
            for thu_tu, m in enumerate(gan):
                quad = m["khung"].get("quad")
                if not quad:
                    continue
                cat = cat_anh(anh, quad, tham_so.le)
                if cat is None:
                    continue
                ten = f"{thu_muc.name}_{tep.stem[-4:]}_{thu_tu:03d}.jpg"
                cv2.imwrite(str(tham_so.ra / ten), cat, [cv2.IMWRITE_JPEG_QUALITY, 95])
                nhan_ra.append(f"{ten}\t{m['nhan']}")
                chi_tiet.append(f"{ten}\t{m['lech']}\t{m['ocr']}")
                so_nhan += 1
                if len(mau_xem) < tham_so.xem and thu_tu % 3 == 0:
                    mau_xem.append({"anh": ten, "nhan": m["nhan"], "ocr": m["ocr"], "lech": m["lech"]})
        thong_ke[thu_muc.name] = {"muc": muc, "khung": so_khung, "nhan": so_nhan}
        print(f"{thu_muc.name:22s} nhiễu {muc} · {so_nhan:5d}/{so_khung:5d} khung gán được nhãn"
              f" ({so_nhan / max(so_khung, 1) * 100:5.1f}%)", flush=True)

    (tham_so.ra / "nhan.tsv").write_text("\n".join(nhan_ra) + "\n", encoding="utf-8")
    # Tệp phụ để soi lại: độ lệch và chữ OCR đọc được của từng dòng. Không dùng khi
    # huấn luyện, nhưng thiếu nó thì không cách nào biết ngưỡng đang cắt mất cái gì.
    (tham_so.ra / "chi_tiet.tsv").write_text("\n".join(chi_tiet) + "\n", encoding="utf-8")

    theo_muc: dict[int, list[int]] = {}
    for t in thong_ke.values():
        theo_muc.setdefault(t["muc"], [0, 0])
        theo_muc[t["muc"]][0] += t["nhan"]
        theo_muc[t["muc"]][1] += t["khung"]
    print("\n" + "=" * 60)
    print(f"TỔNG: {len(nhan_ra)} ảnh dòng thật có nhãn đúng -> {tham_so.ra}")
    for muc in sorted(theo_muc):
        n, k = theo_muc[muc]
        ten = "bản sạch" if muc == 0 else f"nhiễu mức {muc}"
        print(f"  {ten:14s} {n:6d}/{k:6d} khung  ({n / max(k, 1) * 100:5.1f}%)")
    print("=" * 60)

    if mau_xem:
        html = ["<meta charset='utf-8'><style>body{font-family:sans-serif}",
                "td{border-bottom:1px solid #ddd;padding:6px;vertical-align:middle}",
                "img{max-width:760px}.s{color:#b00}</style><table>"]
        for m in mau_xem:
            html.append(f"<tr><td><img src='{m['anh']}'></td><td><b>nhãn:</b> {m['nhan']}<br>"
                        f"<span class=s><b>OCR:</b> {m['ocr']}</span><br>lệch {m['lech']}</td></tr>")
        (tham_so.ra / "xem_thu.html").write_text("\n".join(html) + "</table>", encoding="utf-8")
        print(f"Mở {tham_so.ra / 'xem_thu.html'} để soi {len(mau_xem)} mẫu bằng mắt.")


if __name__ == "__main__":
    main()
