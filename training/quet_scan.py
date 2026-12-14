"""Quét toàn bộ PDF scan trong data/OCR qua dịch vụ OCR, lưu kết quả từng trang.

Đây là bước tốn thời gian nhất nhưng chỉ phải chạy MỘT lần: 30 văn bản, 1183 trang.
Kết quả dùng cho cả hai việc phía sau, nên tách riêng ra để khỏi quét lại:

    · do_moc_scan.py    — đo tỉ lệ lỗi mốc, tách theo mức nhiễu
    · gom_dong_that.py  — cắt ảnh dòng THẬT kèm nhãn đúng, làm dữ liệu huấn luyện

    python training/quet_scan.py                      # quét tất cả
    python training/quet_scan.py --so-trang 3         # 3 trang đầu mỗi văn bản
    python training/quet_scan.py --dich-vu http://127.0.0.1:8020 http://127.0.0.1:8021

Tập kiểm tra độc lập (xem tap_doc_lap.py) đi qua CÙNG script này, đọc danh sách văn
bản từ danh mục đã đóng băng thay vì từ data/OCR:

    # Nhóm A, đúng quy trình dựng tập phát triển: ảnh nhúng nguyên khối, mô hình nền
    python training/quet_scan.py --danh-muc training/tap_doc_lap/danh_muc.json --nhom A         --ra data/OCR_doc_lap/quet_nen --dich-vu http://127.0.0.1:8020
    # Đo trường: dựng ảnh trang như trình duyệt (pdf.js scale 2 = 144 dpi), mọi trang
    python training/quet_scan.py --danh-muc training/tap_doc_lap/danh_muc.json --nhom A B         --moi-trang --dung-anh-dpi 144 --ra data/OCR_doc_lap/quet_truong --dich-vu ...

CHẠY LẠI ĐƯỢC: trang nào đã có tệp .json thì bỏ qua. Một mẻ 1183 trang chắc chắn
sẽ bị ngắt giữa chừng vì lý do nào đó, nên tính sẵn cho việc chạy tiếp.

ẢNH LẤY THẲNG TỪ PDF, KHÔNG DỰNG LẠI. Mỗi trang scan là một ảnh nhúng duy nhất;
lấy nguyên khối byte đó thì không thêm một đời nén JPEG nào nữa. Dựng lại trang
bằng bộ vẽ rồi lưu ảnh mới là tự bịa thêm khiếm khuyết vào chính dữ liệu dùng để
huấn luyện — mô hình sẽ học cả những vết không có trên bản gốc.
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import json
import pathlib
import queue
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import bo_du_lieu_chuan as bo  # noqa: E402

DPI_DU_PHONG = 200  # chỉ dùng khi trang không có ảnh nhúng để lấy nguyên
dem_khoa = threading.Lock()


def anh_cua_trang(tep_pdf, chi_so: int, dung_anh_dpi: int = 0) -> tuple[bytes, str]:
    """Byte ảnh của một trang, ưu tiên lấy nguyên ảnh nhúng.

    `dung_anh_dpi` > 0 thì DỰNG trang như trình duyệt làm khi văn thư tải tệp lên:
    serverOcrService.ts vẽ trang bằng pdf.js ở scale 2 (144 dpi) rồi gửi PNG. Đo trích
    xuất trường phải đi đúng đường đó — ảnh nhúng ~200 dpi nét hơn ảnh hệ thống thật
    sự nhận, đo trên ảnh nhúng là đo một hệ thống không tồn tại.
    """
    try:
        import pymupdf
    except ImportError:
        import fitz as pymupdf  # Các bản PyMuPDF cũ chỉ có tên module fitz.

    with pymupdf.open(tep_pdf) as tai_lieu:
        trang = tai_lieu[chi_so]
        if dung_anh_dpi:
            return trang.get_pixmap(dpi=dung_anh_dpi).tobytes("png"), "png"
        anh = trang.get_images(full=True)
        if len(anh) == 1:
            khoi = tai_lieu.extract_image(anh[0][0])
            # Chỉ nhận khi ảnh phủ gần hết trang: vài trang có mỗi con dấu rời
            if khoi["width"] >= 600 and khoi["height"] >= 800:
                return khoi["image"], khoi["ext"]
        return trang.get_pixmap(dpi=DPI_DU_PHONG).tobytes("png"), "png"


def goi_ocr(dich_vu: str, ten: str, du_lieu: bytes, het_gio: int) -> dict:
    ranh = uuid.uuid4().hex
    than = b"".join([
        f"--{ranh}\r\n".encode(),
        f'Content-Disposition: form-data; name="file"; filename="{ten}"\r\n'.encode(),
        b"Content-Type: application/octet-stream\r\n\r\n",
        du_lieu,
        f"\r\n--{ranh}--\r\n".encode(),
    ])
    yeu_cau = urllib.request.Request(
        f"{dich_vu.rstrip('/')}/ocr?debug=1", data=than,
        headers={"Content-Type": f"multipart/form-data; boundary={ranh}"})
    with urllib.request.urlopen(yeu_cau, timeout=het_gio) as tra_loi:
        return json.loads(tra_loi.read().decode("utf-8"))


def lam_mot_trang(viec: dict, dich_vu: str, dem: dict, tong: int) -> str | None:
    """Quét một trang bằng ĐÚNG dịch vụ được giao cho luồng này.

    MỖI LUỒNG MỘT DỊCH VỤ, cố định, không chia luân phiên. Đã thử chia luân phiên
    kèm hỏi /health trước mỗi trang, và cách đó SAI: dịch vụ chạy uvicorn một tiến
    trình, mà hàm xử lý OCR chiếm trọn vòng lặp sự kiện suốt 20-35 giây mỗi trang.
    Trong khoảng ấy /health KHÔNG trả lời được. Nên khi hai luồng cùng nhắm vào một
    dịch vụ, luồng đến sau thấy nó "chết" rồi bỏ luôn trang — dịch vụ vẫn khoẻ, chỉ
    là đang bận. Đo trên mẻ thật: mất vài chục trang vì đúng lý do đó.

    Ràng buộc mỗi luồng vào một dịch vụ thì không bao giờ có hai luồng nhắm cùng
    chỗ, khỏi cần hỏi thăm gì cả, và tải chia đều tự nhiên. Dịch vụ có treo thật thì
    hết giờ ở chính lượt gọi OCR sẽ bắt được.
    """
    ra_json = viec["thu_muc"] / f"trang_{viec['trang']:04d}.json"
    if ra_json.exists():
        return None
    try:
        du_lieu, duoi = anh_cua_trang(viec["pdf"], viec["trang"] - 1, viec.get("dung_anh_dpi", 0))
        ra_anh = viec["thu_muc"] / f"trang_{viec['trang']:04d}.{duoi}"
        ra_anh.write_bytes(du_lieu)
        ket_qua = goi_ocr(dich_vu, ra_anh.name, du_lieu, viec["het_gio"])
    except (urllib.error.URLError, OSError, ValueError) as loi:
        return f"  LỖI {viec['ma']} trang {viec['trang']} ({dich_vu}): {type(loi).__name__} {loi}"

    ket_qua["nguon"] = {"ma": viec["ma"], "trang": viec["trang"],
                        "anh": ra_anh.name, "mucNhieu": viec["mucNhieu"]}
    # Ghi qua tệp tạm rồi đổi tên: bị ngắt giữa chừng thì không để lại tệp .json
    # dở dang mà lần chạy sau lại tưởng là đã xong.
    tam = ra_json.with_suffix(".dang-ghi")
    tam.write_text(json.dumps(ket_qua, ensure_ascii=False), encoding="utf-8")
    tam.replace(ra_json)
    with dem_khoa:
        dem["xong"] += 1
        n = dem["xong"]
    if n % 20 == 0:
        troi = time.time() - dem["bat_dau"]
        print(f"  {n}/{tong} trang · {troi / n:.1f}s/trang · còn ~{(tong - n) * troi / n / 60:.0f} phút",
              flush=True)
    return None


def cap_tu_danh_muc(danh_muc: pathlib.Path, nhom: list[str], moi_trang: bool) -> list[dict]:
    """Cặp PDF ↔ bản gõ lấy từ danh mục đã đóng băng của tập kiểm tra độc lập.

    Kiểm SHA-256 từng tệp trước khi quét: danh mục đóng băng đúng những byte ấy, tệp
    đổi (tải lại, bị ghi đè) thì kết quả không còn là của tập đã đăng ký.
    """
    import hashlib

    goc = pathlib.Path("data/OCR_doc_lap")
    cap = []
    for v in json.loads(danh_muc.read_text(encoding="utf-8"))["vanBan"]:
        if v["nhom"] not in nhom:
            continue
        pdf = goc / "goc" / v["pdf"]["tep"]
        if hashlib.sha256(pdf.read_bytes()).hexdigest() != v["pdf"]["sha256"]:
            sys.exit(f"{pdf} không khớp SHA-256 trong danh mục — dừng.")
        txt = goc / "ban_go" / f"{v['docid']}.txt" if v.get("banGo") else None
        cap.append({"ma": v["ma"], "pdf": pdf, "txt": txt, "mucNhieu": 0,
                    "soTrang": None if moi_trang else v["soTrangDung"]})
    return cap


def main() -> None:
    bo_doc = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo_doc.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu/quet"))
    bo_doc.add_argument("--so-trang", type=int, default=0, help="0 = mọi trang")
    bo_doc.add_argument("--dich-vu", nargs="+", default=["http://127.0.0.1:8020"])
    # Trang nặng nhất trong bộ mất khoảng 35 giây; 300 là rộng rãi mà vẫn phát hiện
    # được dịch vụ treo trong vài phút thay vì nửa tiếng.
    bo_doc.add_argument("--het-gio", type=int, default=300, help="giây chờ tối đa mỗi trang")
    bo_doc.add_argument("--danh-muc", type=pathlib.Path, default=None,
                        help="danh_muc.json của tập kiểm tra độc lập, thay cho data/OCR")
    bo_doc.add_argument("--nhom", nargs="+", default=["A"], help="nhóm văn bản trong danh mục")
    bo_doc.add_argument("--moi-trang", action="store_true",
                        help="bỏ giới hạn soTrangDung của danh mục, quét mọi trang")
    bo_doc.add_argument("--dung-anh-dpi", type=int, default=0,
                        help="dựng ảnh trang ở dpi này thay vì lấy ảnh nhúng (144 = như trình duyệt)")
    # Trang 1 mang gần hết phần thể thức (số, ngày, cơ quan, trích yếu). Quét trang 1
    # của mọi văn bản trước thì có số đo trường sơ bộ sau vài chục phút thay vì chờ
    # hết mẻ vài giờ — kết quả cuối vẫn tính trên đủ mọi trang.
    bo_doc.add_argument("--trang-dau-truoc", action="store_true",
                        help="xếp hàng theo số trang: trang 1 của mọi văn bản, rồi trang 2...")
    # Thêm máy cho một mẻ ĐANG chạy mà không phải dừng nó: chạy tiến trình thứ hai trên
    # dịch vụ khác với hàng đợi đảo ngược. Mỗi trang kiểm tệp .json ngay lúc bốc việc,
    # nên hai tiến trình gặp nhau ở giữa rồi dừng, chỉ có thể trùng đúng trang gặp nhau.
    bo_doc.add_argument("--dao-nguoc", action="store_true", help="quét theo thứ tự ngược")
    tham_so = bo_doc.parse_args()

    cap = cap_tu_danh_muc(tham_so.danh_muc, tham_so.nhom, tham_so.moi_trang) if tham_so.danh_muc         else bo.cap_pdf_txt()
    if not cap:
        sys.exit("Không thấy cặp PDF/TXT nào. Kiểm tra data/OCR.")

    try:
        import pymupdf
    except ImportError:
        import fitz as pymupdf
    viec = []
    for c in cap:
        thu_muc = tham_so.ra / c["ma"].replace("/", "-")
        thu_muc.mkdir(parents=True, exist_ok=True)
        if c.get("txt"):
            (thu_muc / "nhan_goc.txt").write_bytes(c["txt"].read_bytes())
        with pymupdf.open(c["pdf"]) as tai_lieu:
            so_trang = min(tai_lieu.page_count, c.get("soTrang") or tai_lieu.page_count)
        het = min(so_trang, tham_so.so_trang) if tham_so.so_trang else so_trang
        for t in range(1, het + 1):
            viec.append({"ma": c["ma"], "pdf": c["pdf"], "trang": t, "thu_muc": thu_muc,
                         "mucNhieu": c["mucNhieu"], "het_gio": tham_so.het_gio,
                         "dung_anh_dpi": tham_so.dung_anh_dpi})

    if tham_so.trang_dau_truoc:
        viec.sort(key=lambda v: v["trang"])
    if tham_so.dao_nguoc:
        viec.reverse()
    con_lai = [v for v in viec if not (v["thu_muc"] / f"trang_{v['trang']:04d}.json").exists()]
    print(f"{len(cap)} văn bản · {len(viec)} trang · còn phải quét {len(con_lai)}")
    if not con_lai:
        print("Đã quét đủ, không có gì để làm.")
        return

    print(f"{len(tham_so.dich_vu)} dịch vụ · mỗi dịch vụ một luồng riêng\n")
    dem = {"xong": 0, "bat_dau": time.time()}
    hang_doi: queue.Queue = queue.Queue()
    for v in con_lai:
        hang_doi.put(v)

    def mot_luong(dich_vu: str) -> None:
        """Một luồng bám một dịch vụ, rút việc từ hàng đợi chung cho tới hết.

        Hàng đợi chung chứ không chia sẵn phần: trang nặng nhẹ rất khác nhau, chia
        sẵn thì luồng bốc phải nhiều trang nặng sẽ chạy lê thê trong khi các luồng
        khác đã xong và ngồi không.
        """
        while True:
            try:
                viec_nay = hang_doi.get_nowait()
            except queue.Empty:
                return
            loi = lam_mot_trang(viec_nay, dich_vu, dem, len(con_lai))
            if loi:
                print(loi, flush=True)

    with ThreadPoolExecutor(max_workers=len(tham_so.dich_vu)) as bom:
        for tuong_lai in [bom.submit(mot_luong, d) for d in tham_so.dich_vu]:
            tuong_lai.result()

    troi = time.time() - dem["bat_dau"]
    thieu = len(con_lai) - dem["xong"]
    print(f"\nXong {dem['xong']}/{len(con_lai)} trang trong {troi / 60:.1f} phút -> {tham_so.ra}")
    if thieu:
        print(f"Còn {thieu} trang chưa quét được. Chạy lại lệnh này, nó bỏ qua phần đã xong.")


if __name__ == "__main__":
    main()
