"""Dựng TẬP KIỂM TRA ĐỘC LẬP: văn bản mô hình chưa từng thấy, dưới bất kỳ dạng nào.

VÌ SAO CẦN TẬP NÀY. Năm văn bản để riêng của chia_tap.py không còn "sạch" theo hai
nghĩa. Một: chúng được soi khi CHỌN mô hình (lần 2 thay lần 1 vì hồi quy chữ hoa đo
trên chính 5 văn bản đó). Hai: chữ của chúng đã lọt vào ảnh tổng hợp đem huấn luyện —
soat_trung_lap.py đo được 939 ảnh tổng hợp lấy chữ từ bản gõ của 5 văn bản ấy, và
73% số dòng kiểm định nằm trọn trong nhãn tổng hợp. Con số CER trên đó là số của tập
PHÁT TRIỂN, không phải ước lượng cho văn bản mới.

CÁCH LÀM CHO SẠCH: TÁCH THEO THỜI GIAN. Mọi tệp TXT làm corpus đều có từ ngày
4/6/2026 (ngày dựng data/OCR). Văn bản BAN HÀNH SAU ngày đó thì không thể nằm trong
corpus, trong ảnh thật hay trong ảnh tổng hợp — không cần tin lời ai, ngày ban hành
nói lên điều đó. Lấy mốc 15/6/2026 cho có khoảng đệm.

CÙNG NGUỒN, CÙNG LOẠI, CHỈ KHÁC THỜI GIAN. Bản quét lấy từ vanban.chinhphu.vn, đúng
nguồn của data/OCR (cùng kiểu tệp *-signed.pdf: mỗi trang một ảnh JPEG ~200 dpi, trang
đầu kèm tem chữ ký số). Bản gõ đối chiếu lấy từ Công báo (congbao.chinhphu.vn), một
nguồn ĐỘC LẬP với bản quét. Như vậy chênh lệch đo được là do văn bản mới, không phải
do đổi sang một phân phối ảnh khác.

HAI NHÓM, VÌ HAI CÂU HỎI CẦN HAI LOẠI NHÃN:

  A. Nhận dạng dòng — Nghị định, Thông tư quét có bản DOCX trên Công báo. Đo CER/WER
     theo ĐÚNG quy trình của tập phát triển (quet_scan -> gom_dong_that -> do_moc), để
     con số đặt cạnh Bảng 1 được.
  B. Công văn quét — loại văn bản hệ thống tiếp nhận nhiều nhất, trích yếu dạng "V/v".
     Không có bản gõ, chỉ dùng cho đo trích xuất trường (danh_gia_truong.mjs).
  C. Mở rộng cho đo trường: MỌI công văn, thông báo, công điện quét còn lại trong
     khoảng thời gian — lấy hết chứ không bốc mẫu, nên không có chỗ cho chọn lọc.
     Đo trường trên 20 văn bản thì khoảng tin cậy rộng tới mức gần như vô nghĩa.

Cả hai nhóm dùng cho đo trường: nhãn trường lấy từ metadata do chính cơ quan ban hành
công bố trên cổng, rồi soát lại với phần đầu văn bản in trên ảnh.

QUY TẮC CHỌN CỐ ĐỊNH TRƯỚC KHI CHẠY MÔ HÌNH NÀO, có hạt giống ngẫu nhiên, ghi vào
danh_muc.json kèm SHA-256 từng tệp. Sau khi đóng băng, KHÔNG sửa mô hình, cấu hình hay
luật bóc tách dựa trên kết quả tập này — sửa là biến nó thành tập phát triển thứ hai.

    python training/tap_doc_lap.py gom          # metadata trang chi tiết (có cache)
    python training/tap_doc_lap.py tai          # tải PDF, phân loại quét/điện tử
    python training/tap_doc_lap.py cong-bao     # tìm và tải bản DOCX trên Công báo
    python training/tap_doc_lap.py chon         # áp quy tắc chọn, ghi danh_muc.json
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import concurrent.futures as cf
import datetime as dt
import hashlib
import html
import json
import pathlib
import random
import re
import unicodedata
import urllib.parse
import urllib.request
import zipfile

GOC = pathlib.Path("data/OCR_doc_lap")
CACHE = GOC / "cache_chi_tiet"
TEP_GOC = GOC / "goc"
BAN_GO = GOC / "ban_go"
METADATA = GOC / "metadata.json"
UNG_VIEN = GOC / "ung_vien.json"
CONG_BAO = GOC / "cong_bao_docx.json"
DANH_MUC = pathlib.Path("training/tap_doc_lap/danh_muc.json")

# Dải docid của trang chi tiết vanban.chinhphu.vn phủ 15/6 - 25/9/2026 (dò tay: docid
# 218406 ban hành 11/6, 219626 ban hành 25/9). Lấy rộng hai đầu, lọc theo ngày sau.
DOCID = (218300, 219640)
TU_NGAY = dt.date(2026, 6, 15)     # corpus dựng ngày 4/6/2026, chừa khoảng đệm
DEN_NGAY = dt.date(2026, 9, 25)
HAT_GIONG = 20260927
SO_NHOM_A, SO_NHOM_B = 12, 8
# Tập phát triển có một văn bản chiếm 76% số dòng, nên CER tổng gộp thực chất là CER
# của một văn bản. Chặn số trang mỗi văn bản để các văn bản đóng góp xấp xỉ nhau.
TRANG_TOI_DA_A = 5
TOI_DA_MOI_CO_QUAN_A = 2
LOAI_NHOM_C = {"Công văn", "Thông báo", "Công điện"}

UA = {"User-Agent": "Mozilla/5.0 (nghien cuu NCKH EPU; tap kiem tra doc lap OCR)"}

# Cổng văn bản có lẫn chữ Kirin trông y hệt chữ Latin trong số ký hiệu ("365/2026/NĐ-СР"
# với С, Р Kirin). So chuỗi thẳng thì hai số hiệu giống hệt nhau lại thành khác nhau.
KIRIN_LATIN = str.maketrans("АВСЕНКМОРТХасеорху", "ABCEHKMOPTXaceopxy")


def chuan_so_hieu(so: str) -> str:
    return re.sub(r"\s+", "", unicodedata.normalize("NFC", so or "").translate(KIRIN_LATIN)).upper()


def tai_url(url: str, het_gio: int = 120) -> bytes:
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=het_gio).read()


def ngay_ban_hanh(r: dict) -> dt.date | None:
    try:
        return dt.datetime.strptime((r.get("Ngày ban hành") or "")[:10], "%d-%m-%Y").date()
    except ValueError:
        return None


# ---------------------------------------------------------------- gom
def doc_chi_tiet(docid: int) -> dict | None:
    """Metadata một văn bản từ bảng "Số ký hiệu / Ngày ban hành / ..." của trang chi tiết."""
    tep = CACHE / f"{docid}.html"
    if tep.exists():
        h = tep.read_text(encoding="utf-8")
    else:
        try:
            h = tai_url(f"https://vanban.chinhphu.vn/?pageid=27160&docid={docid}", 60).decode("utf-8", "replace")
        except OSError:
            return None
        tep.write_text(h, encoding="utf-8")
    c = h.find('class="Content"')
    if c < 0:
        return None
    bang = h[c:h.find("</table>", c)]
    kq: dict = {"docid": docid}
    for nhan, gia_tri in re.findall(r'<td class="col1"[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>', bang, flags=re.S):
        nhan = html.unescape(re.sub(r"<[^>]+>", "", nhan)).strip()
        kq[nhan] = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", gia_tri))).strip()
    kq.pop("Tài liệu đính kèm", None)
    i = h.find('<tr class="doc-list">')
    khoi = h[i:h.find("</table>", i)] if i >= 0 else ""
    kq["tep"] = re.findall(r'href="(https://datafiles\.chinhphu\.vn/[^"]+)"[^>]*class="view-file"', khoi)
    return kq if kq.get("Số ký hiệu") else None


def lenh_gom() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    with cf.ThreadPoolExecutor(6) as bom:
        kq = [r for r in bom.map(doc_chi_tiet, range(DOCID[0], DOCID[1] + 1)) if r]
    METADATA.write_text(json.dumps(kq, ensure_ascii=False, indent=1), encoding="utf-8")
    trong = [r for r in kq if (d := ngay_ban_hanh(r)) and TU_NGAY <= d <= DEN_NGAY]
    print(f"{len(kq)} văn bản có metadata · {len(trong)} ban hành {TU_NGAY:%d/%m}-{DEN_NGAY:%d/%m/%Y} -> {METADATA}")


# ---------------------------------------------------------------- tai
def phan_loai_pdf(tep: pathlib.Path) -> dict:
    """Bản QUÉT: mọi trang là đúng một ảnh lớn và gần như không có chữ.

    Ngưỡng 250 ký tự là để chừa tem chữ ký số (~194 ký tự) mà trang đầu bản quét nào
    của Văn phòng Chính phủ cũng có — đó là chữ vẽ đè lên ảnh, không phải lớp chữ gốc.
    """
    import pymupdf

    with pymupdf.open(tep) as tai_lieu:
        so_trang = tai_lieu.page_count
        trang_quet = 0
        for trang in tai_lieu:
            anh = [a for a in trang.get_images(full=True) if a[2] >= 1000 and a[3] >= 1400]
            if len(anh) == 1 and len(trang.get_text().strip()) <= 250:
                trang_quet += 1
    loai = "quet" if trang_quet == so_trang else ("dien-tu" if trang_quet == 0 else "lai")
    return {"loai": loai, "soTrang": so_trang, "trangQuet": trang_quet}


def lenh_tai() -> None:
    import pymupdf  # noqa: F401  — báo thiếu ngay từ đầu thay vì giữa chừng
    TEP_GOC.mkdir(parents=True, exist_ok=True)
    metadata = json.loads(METADATA.read_text(encoding="utf-8"))
    can = [r for r in metadata if (d := ngay_ban_hanh(r)) and TU_NGAY <= d <= DEN_NGAY
           # Văn bản hợp nhất là bản dựng lại bằng máy từ nhiều văn bản gốc, không phải
           # văn bản được ký rồi quét — không đại diện cho thứ văn thư nhận.
           and r.get("Loại văn bản") != "Văn bản hợp nhất"]

    def mot(r: dict) -> dict:
        pdf = []
        for url in r["tep"]:
            if not url.lower().endswith(".pdf"):
                continue
            tep = TEP_GOC / f"{r['docid']}_{url.rsplit('/', 1)[1]}"
            if not tep.exists():
                try:
                    tep.write_bytes(tai_url(url, 300))
                except OSError as loi:
                    pdf.append({"url": url, "loai": "loi-tai", "loi": str(loi)[:80]})
                    continue
            try:
                pdf.append({"url": url, "tep": tep.name, **phan_loai_pdf(tep),
                            "sha256": hashlib.sha256(tep.read_bytes()).hexdigest()})
            except Exception as loi:  # noqa: BLE001 — PDF hỏng thì ghi lại, không dừng cả mẻ
                pdf.append({"url": url, "tep": tep.name, "loai": "loi-mo", "loi": str(loi)[:80]})
        return {**r, "pdf": pdf}

    with cf.ThreadPoolExecutor(6) as bom:
        kq = list(bom.map(mot, can))
    UNG_VIEN.write_text(json.dumps(kq, ensure_ascii=False, indent=1), encoding="utf-8")
    dem: dict = {}
    for r in kq:
        for p in r["pdf"]:
            khoa = (r.get("Loại văn bản"), p["loai"])
            dem[khoa] = dem.get(khoa, 0) + 1
    for (loai, lp), so in sorted(dem.items(), key=lambda x: (str(x[0][0]), x[0][1])):
        print(f"  {loai or '?':28s} {lp:8s} {so:4d}")
    print(f"-> {UNG_VIEN}")


# ---------------------------------------------------------------- cong-bao
CONG_BAO_LOAI = {"Nghị định": ("nghi-dinh-l1", 20), "Thông tư": ("thong-tu-l3", 50)}


def docx_thanh_chu(du_lieu: bytes) -> str:
    """Chữ của DOCX theo đúng trình tự trong thân, kể cả chữ trong bảng.

    Không dùng python-docx: nó duyệt đoạn và bảng thành hai danh sách riêng, mất trình
    tự giữa chúng — mà gom_dong_that.py neo nhãn theo trình tự.
    """
    import io

    xml = zipfile.ZipFile(io.BytesIO(du_lieu)).read("word/document.xml").decode("utf-8")
    doan = []
    for p in re.findall(r"<w:p[ >].*?</w:p>", xml, flags=re.S):
        # Ngắt dòng mềm và tab là chữ cách trên giấy; bỏ qua thì "VIỆT NAM" + "Độc lập"
        # dính thành "VIỆT NAMĐộc lập" và mốc neo của gom_dong_that.py trượt theo.
        p = re.sub(r"<w:(?:tab|br|cr)(?: [^>]*)?/>", "<w:t> </w:t>", p)
        chu = "".join(re.findall(r"<w:t(?: [^>]*)?>(.*?)</w:t>", p, flags=re.S))
        if chu.strip():
            doan.append(html.unescape(chu))
    return "\n\n".join(doan)


def lenh_cong_bao() -> None:
    """Công báo liệt kê mỗi văn bản kèm đường tải PDF và DOCX; tên tệp mang số ký hiệu."""
    viec = []
    for loai, (duong, so_trang) in CONG_BAO_LOAI.items():
        for t in range(1, so_trang + 1):
            duoi = ".htm" if t == 1 else f"/trang-{t}.htm"
            viec.append(f"https://congbao.chinhphu.vn/van-ban-dang-cong-bao/{duong}{duoi}")

    def trang(url: str) -> str:
        try:
            return tai_url(url, 60).decode("utf-8", "replace")
        except OSError:
            return ""

    ban_do: dict[str, dict] = {}
    with cf.ThreadPoolExecutor(6) as bom:
        for h in bom.map(trang, viec):
            for m in re.finditer(r"(https://g7\.cdnchinhphu\.vn/api/download/stream\?Url=[^\"']+?file_name=([^\"'&]+))", h):
                ten = urllib.parse.unquote(html.unescape(m.group(2)))
                if not ten.lower().endswith(".docx"):
                    continue
                so = chuan_so_hieu(re.sub(r"^\d{4}_\d+_", "", ten).rsplit(".", 1)[0])
                ban_do.setdefault(so, {"url": html.unescape(m.group(1)), "ten": ten})
    CONG_BAO.write_text(json.dumps(ban_do, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Công báo: {len(ban_do)} văn bản có DOCX -> {CONG_BAO}")

    # Tải DOCX cho các bản quét Nghị định/Thông tư trong khoảng thời gian
    BAN_GO.mkdir(parents=True, exist_ok=True)
    ung_vien = json.loads(UNG_VIEN.read_text(encoding="utf-8"))
    co, thieu = 0, 0
    for r in ung_vien:
        if r.get("Loại văn bản") not in CONG_BAO_LOAI or not any(p["loai"] == "quet" for p in r["pdf"]):
            continue
        so = chuan_so_hieu(r["Số ký hiệu"])
        if so not in ban_do:
            thieu += 1
            continue
        dich = BAN_GO / f"{r['docid']}.docx"
        if not dich.exists():
            try:
                dich.write_bytes(tai_url(ban_do[so]["url"], 120))
            except OSError as loi:
                print(f"  không tải được DOCX {r['Số ký hiệu']}: {loi}")
                thieu += 1
                continue
        dich.with_suffix(".txt").write_text(docx_thanh_chu(dich.read_bytes()), encoding="utf-8")
        co += 1
    print(f"Bản quét Nghị định/Thông tư có DOCX Công báo: {co} · không tìm thấy: {thieu}")


# ---------------------------------------------------------------- chon
def lenh_chon(ghi_de: bool) -> None:
    if DANH_MUC.exists() and not ghi_de:
        sys.exit(f"{DANH_MUC} đã đóng băng. Chọn lại sau khi đã chạy mô hình là phá tính độc lập"
                 " của tập — chỉ dùng --ghi-de khi CHƯA chạy mô hình nào trên nó.")
    ung_vien = json.loads(UNG_VIEN.read_text(encoding="utf-8"))
    ngau_nhien = random.Random(HAT_GIONG)

    def ban_quet(r: dict) -> dict | None:
        quet = [p for p in r["pdf"] if p["loai"] == "quet"]
        # Một văn bản nhiều tệp (văn bản chính + phụ lục): lấy tệp đầu tiên, là văn bản chính
        return quet[0] if len(quet) == len(r["pdf"]) and quet else None

    # ---- Nhóm A: bản quét có bản gõ Công báo đủ dài để neo nhãn
    hop_le_a = []
    for r in ung_vien:
        p = ban_quet(r)
        txt = BAN_GO / f"{r['docid']}.txt"
        if (r.get("Loại văn bản") in CONG_BAO_LOAI and p and txt.exists()
                and len(txt.read_text(encoding="utf-8")) >= 3000):
            hop_le_a.append((r, p))
    hop_le_a.sort(key=lambda x: x[0]["docid"])
    ngau_nhien.shuffle(hop_le_a)
    nhom_a, dem_co_quan = [], {}
    for r, p in hop_le_a:
        # Tối đa 2 văn bản mỗi cơ quan: một cơ quan là một máy quét, một phông, một lối
        # trình bày. Tập phát triển có 4 cơ quan cho 5 văn bản; tập này phải đa dạng
        # ít nhất cỡ đó, không thì con số chỉ nói về một phòng văn thư.
        cq = r.get("Cơ quan ban hành")
        if dem_co_quan.get(cq, 0) >= TOI_DA_MOI_CO_QUAN_A:
            continue
        dem_co_quan[cq] = dem_co_quan.get(cq, 0) + 1
        nhom_a.append((r, p))
        if len(nhom_a) == SO_NHOM_A:
            break

    # ---- Nhóm B: công văn quét
    hop_le_b = sorted(((r, p) for r in ung_vien if r.get("Loại văn bản") == "Công văn"
                       and (p := ban_quet(r))), key=lambda x: x[0]["docid"])
    ngau_nhien.shuffle(hop_le_b)
    nhom_b = hop_le_b[:SO_NHOM_B]

    # ---- Nhóm C: phần còn lại của văn bản điều hành quét, lấy hết
    da_chon = {r["docid"] for r, _ in nhom_a + nhom_b}
    nhom_c = sorted(((r, p) for r in ung_vien if r.get("Loại văn bản") in LOAI_NHOM_C
                     and r["docid"] not in da_chon and (p := ban_quet(r))), key=lambda x: x[0]["docid"])

    van_ban = []
    for nhom, ds in (("A", nhom_a), ("B", nhom_b), ("C", nhom_c)):
        for i, (r, p) in enumerate(ds, 1):
            muc = {
                "ma": f"{nhom}{i:02d}", "nhom": nhom, "docid": r["docid"],
                "soKyHieu": r["Số ký hiệu"], "ngayBanHanh": r["Ngày ban hành"][:10],
                "loaiVanBan": r.get("Loại văn bản"), "coQuanBanHanh": r.get("Cơ quan ban hành"),
                "nguoiKy": r.get("Người ký"), "trichYeu": r.get("Trích yếu"),
                "nguonMetadata": f"https://vanban.chinhphu.vn/?pageid=27160&docid={r['docid']}",
                "pdf": {"url": p["url"], "tep": p["tep"], "sha256": p["sha256"], "soTrang": p["soTrang"]},
                # Nhóm A đo dòng trên TRANG_TOI_DA_A trang đầu; đo trường thì mọi nhóm quét hết
                "soTrangDung": min(p["soTrang"], TRANG_TOI_DA_A) if nhom == "A" else p["soTrang"],
            }
            if nhom == "A":
                docx = BAN_GO / f"{r['docid']}.docx"
                muc["banGo"] = {"nguon": "congbao.chinhphu.vn (DOCX)", "tep": docx.name,
                                "sha256": hashlib.sha256(docx.read_bytes()).hexdigest()}
            van_ban.append(muc)

    danh_muc = {
        "moTa": "Tập kiểm tra độc lập: bản quét văn bản hành chính ban hành SAU ngày dựng corpus huấn luyện",
        "dongBangLuc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "quyTacChon": {
            "khoangThoiGian": [TU_NGAY.isoformat(), DEN_NGAY.isoformat()],
            "lyDoMocThoiGian": "mọi tệp TXT làm corpus (data/OCR) có từ 2026-06-04",
            "nguonBanQuet": "vanban.chinhphu.vn, docid %d-%d, mọi trang là ảnh quét" % DOCID,
            "nhomA": (f"Nghị định/Thông tư quét, có DOCX trên Công báo >= 3000 ký tự; xáo với hạt giống "
                      f"{HAT_GIONG}; tối đa {TOI_DA_MOI_CO_QUAN_A} văn bản mỗi cơ quan; lấy {SO_NHOM_A}; "
                      f"dùng {TRANG_TOI_DA_A} trang đầu"),
            "nhomB": f"Công văn quét; xáo với hạt giống {HAT_GIONG}; lấy {SO_NHOM_B}; dùng mọi trang",
            "nhomC": f"Mọi {', '.join(sorted(LOAI_NHOM_C))} quét còn lại (không bốc mẫu); chỉ đo trường",
            "soUngVienHopLe": {"A": len(hop_le_a), "B": len(hop_le_b), "C": len(nhom_c)},
            "hatGiong": HAT_GIONG,
        },
        "camKet": ("Không sửa mô hình, cấu hình dịch vụ OCR hay luật bóc tách trường dựa trên kết quả tập "
                   "này. Mô hình đem đo là trọng số đã chọn trước (vgg_transformer_hanhchinh.pth, lần 2)."),
        "vanBan": van_ban,
    }
    DANH_MUC.parent.mkdir(parents=True, exist_ok=True)
    DANH_MUC.write_text(json.dumps(danh_muc, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Hợp lệ: nhóm A {len(hop_le_a)} · nhóm B {len(hop_le_b)} · nhóm C lấy hết {len(nhom_c)}")
    for v in van_ban:
        print(f"  {v['ma']} {v['ngayBanHanh']} {v['soKyHieu']:22s} {v['coQuanBanHanh'][:28]:28s}"
              f" {v['soTrangDung']}/{v['pdf']['soTrang']} trang")
    print(f"-> {DANH_MUC}")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    lenh = bo.add_subparsers(dest="lenh", required=True)
    lenh.add_parser("gom")
    lenh.add_parser("tai")
    lenh.add_parser("cong-bao")
    p_chon = lenh.add_parser("chon")
    p_chon.add_argument("--ghi-de", action="store_true")
    tham_so = bo.parse_args()
    GOC.mkdir(parents=True, exist_ok=True)
    if tham_so.lenh == "gom":
        lenh_gom()
    elif tham_so.lenh == "tai":
        lenh_tai()
    elif tham_so.lenh == "cong-bao":
        lenh_cong_bao()
    else:
        lenh_chon(tham_so.ghi_de)


if __name__ == "__main__":
    main()
