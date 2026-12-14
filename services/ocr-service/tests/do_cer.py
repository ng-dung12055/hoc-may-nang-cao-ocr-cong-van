"""Đo tỉ lệ lỗi ký tự của dịch vụ OCR trên các công văn có bản gõ tay đối chiếu.

Mọi con số chất lượng OCR ghi trong README đều đo bằng chính script này — chạy lại
được thì mới kiểm chứng được, khỏi phải tin lời ai.

    docker compose up -d ocr-service
    python services/ocr-service/tests/do_cer.py data/congvan/<ảnh>.jpg

Không truyền tệp thì tự dò trong data/congvan và Downloads theo tên trong moc_chuan/.

VÌ SAO ĐO CER CHỨ KHÔNG ĐẾM TỪ BỊA: đếm từ thừa thì một cấu hình cắt cụt cả dòng
lại "thắng" một cấu hình đọc đủ mà thừa vài chữ. CER phạt cả chữ thừa lẫn chữ
thiếu, nên không tự lừa được mình theo hướng nào cả.
"""
import sys

# Console Windows mặc định dùng bảng mã cp1252, in tiếng Việt là vỡ ngay.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import json
import pathlib
import unicodedata
import urllib.request
import uuid

GOC = pathlib.Path(__file__).resolve().parent
MOC_CHUAN = GOC / "moc_chuan"
# Chỗ tìm ảnh gốc: ảnh nằm ngoài git vì dung lượng, nhãn thì nằm trong git.
THU_MUC_ANH = [
    pathlib.Path("data/congvan"),
    pathlib.Path.home() / "Downloads",
]


def chuan_hoa(chuoi: str) -> str:
    """NFC + gộp khoảng trắng.

    Bắt buộc NFC: tiếng Việt có hai cách mã hoá cùng một chữ (dựng sẵn và tổ hợp
    dấu). Không chuẩn hoá thì hai chuỗi trông y hệt nhau vẫn tính ra khác nhau.
    """
    return " ".join(unicodedata.normalize("NFC", chuoi).split())


def khoang_cach(a, b) -> int:
    """Levenshtein, dùng chung cho chuỗi ký tự và danh sách từ."""
    truoc = list(range(len(b) + 1))
    for i, ka in enumerate(a, 1):
        hien_tai = [i]
        for j, kb in enumerate(b, 1):
            hien_tai.append(min(truoc[j] + 1, hien_tai[j - 1] + 1, truoc[j - 1] + (ka != kb)))
        truoc = hien_tai
    return truoc[len(b)]


def goi_ocr(anh: pathlib.Path, dich_vu: str) -> dict:
    """Đẩy ảnh lên dịch vụ OCR bằng multipart/form-data (không cần requests)."""
    ranh = uuid.uuid4().hex
    than = b"".join([
        f"--{ranh}\r\n".encode(),
        f'Content-Disposition: form-data; name="file"; filename="{anh.name}"\r\n'.encode(),
        b"Content-Type: application/octet-stream\r\n\r\n",
        anh.read_bytes(),
        f"\r\n--{ranh}--\r\n".encode(),
    ])
    yeu_cau = urllib.request.Request(
        f"{dich_vu.rstrip('/')}/ocr", data=than,
        headers={"Content-Type": f"multipart/form-data; boundary={ranh}"})
    with urllib.request.urlopen(yeu_cau, timeout=900) as tra_loi:
        return json.loads(tra_loi.read().decode("utf-8"))


def tim_anh(ten_moc: str) -> pathlib.Path | None:
    """Ảnh gốc của một mốc chuẩn: khớp lỏng theo mã văn bản trong tên tệp."""
    ma = ten_moc.split("-")[0]
    for thu_muc in THU_MUC_ANH:
        if not thu_muc.is_dir():
            continue
        for tep in thu_muc.iterdir():
            if tep.suffix.lower() in (".jpg", ".jpeg", ".png") and ma in tep.stem.replace(" ", ""):
                return tep
    return None


# Thứ tự các ô thể thức theo Nghị định 30/2020/NĐ-CP, Phụ lục I. Dùng để dựng lại
# văn bản theo TRÌNH TỰ ĐỌC trước khi đo.
THU_TU_O = ["coQuanChuQuan", "coQuanBanHanh", "quocHieu", "tieuNgu", "soKyHieu",
            "diaDanhNgayThang", "trichYeu", "kinhGui", "noiDung", "noiNhan",
            "chucVuKy", "hoTenKy"]


def theo_trinh_tu_doc(bo_cuc: dict) -> str:
    """Dựng lại văn bản theo trình tự đọc của thể thức, từ các khối đã phân vùng.

    VÌ SAO KHÔNG ĐO THẲNG TRÊN `text`: trường đó giữ nguyên trình tự VẬT LÝ trên
    giấy, mà phần đầu công văn là hai cột nằm cạnh nhau — "BỘ TÀI CHÍNH" và "CỘNG
    HOÀ XÃ HỘI..." rơi vào cùng một dòng. Đo Levenshtein trên đó thì phần lớn lỗi
    đếm được là do THỨ TỰ chứ không phải do đọc sai chữ, và con số hết mang ý
    nghĩa "OCR chính xác đến đâu". Dựng lại theo ô thể thức mới đúng thứ người
    dùng đọc trên màn hình, cũng đúng thứ hệ thống lưu vào hồ sơ.
    """
    khoi = bo_cuc.get("blocks") or []
    ra: list[str] = []
    for vai_tro in THU_TU_O:
        for b in khoi:
            if b.get("role") == vai_tro:
                ra.extend(d["text"] for d in b.get("lines", []) if d.get("text", "").strip())

    # KHÔNG bỏ sót khối ngoài danh sách thể thức.
    #
    # `layout.py` còn phát ra vai trò "khac" cho mọi thứ không khớp ô thể thức nào —
    # bảng biểu phụ lục, chân trang, dải chữ giữa trang. Vòng lặp trên chỉ duyệt 12 vai
    # trò đã biết nên các khối đó BIẾN MẤT khỏi văn bản đem đo, im lặng: phép đo báo
    # một CER đẹp hơn vì phần khó nhất không được tính, và cái thước tự nói dối về
    # chính thứ nó đo. Nối phần còn lại theo trình tự vật lý — không đúng trình tự đọc
    # bằng các ô thể thức, nhưng có mặt vẫn hơn là bị nuốt.
    da_xet = set(THU_TU_O)
    for b in khoi:
        if b.get("role") not in da_xet:
            ra.extend(d["text"] for d in b.get("lines", []) if d.get("text", "").strip())
    return "\n".join(ra)


def do_mot(anh: pathlib.Path, moc: pathlib.Path, dich_vu: str) -> None:
    ket_qua = goi_ocr(anh, dich_vu)
    bo_cuc = ket_qua.get("layout") or {}
    dung_tho = moc.read_text(encoding="utf-8")
    dung = chuan_hoa(dung_tho)

    van_ban = theo_trinh_tu_doc(bo_cuc) if bo_cuc.get("blocks") else ket_qua.get("text", "")
    doc = chuan_hoa(van_ban)

    sai_kt = khoang_cach(dung, doc)
    sai_tu = khoang_cach(dung.split(), doc.split())

    # Đo thêm trên `text` thô để thấy rõ phần lỗi do trình tự vật lý gây ra.
    # KHÔNG dùng số này làm chỉ số chất lượng OCR — xem chú thích theo_trinh_tu_doc.
    tho = chuan_hoa(ket_qua.get("text", ""))
    cer_tho = khoang_cach(dung, tho) / max(len(dung), 1) * 100

    print(f"\n{anh.name}  ({moc.name})")
    print(f"  CER theo trình tự đọc: {sai_kt / max(len(dung), 1) * 100:6.2f}%   "
          f"({sai_kt} lỗi / {len(dung)} ký tự)")
    print(f"  WER theo trình tự đọc: {sai_tu / max(len(dung.split()), 1) * 100:6.2f}%")
    print(f"  CER trên `text` thô  : {cer_tho:6.2f}%   (giữ trình tự vật lý hai cột)")
    print(f"  Độ tin cậy dịch vụ   : {ket_qua.get('confidence')}%   "
          f"· {ket_qua.get('durationMs', 0) / 1000:.1f}s"
          f" · phân vùng {'ĐỦ' if bo_cuc.get('complete') else 'THIẾU'}")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("anh", nargs="*", type=pathlib.Path, help="ảnh cần đo; bỏ trống thì tự dò")
    bo.add_argument("--dich-vu", default="http://127.0.0.1:8000")
    tham_so = bo.parse_args()

    if not MOC_CHUAN.is_dir():
        sys.exit(f"Không thấy {MOC_CHUAN}")
    cong_viec: list[tuple[pathlib.Path, pathlib.Path]] = []
    for moc in sorted(MOC_CHUAN.glob("*.txt")):
        anh = tham_so.anh.pop(0) if tham_so.anh else tim_anh(moc.stem)
        if anh is None:
            print(f"BỎ QUA {moc.stem}: không thấy ảnh gốc (ảnh nằm ngoài git vì dung lượng)")
            continue
        cong_viec.append((anh, moc))
    if not cong_viec:
        sys.exit("Không có cặp ảnh/mốc chuẩn nào để đo.")
    for anh, moc in cong_viec:
        do_mot(anh, moc, tham_so.dich_vu)


if __name__ == "__main__":
    main()
