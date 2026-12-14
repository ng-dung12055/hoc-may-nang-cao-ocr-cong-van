"""Dựng ảnh dòng huấn luyện từ corpus văn bản hành chính.

Không phải gán nhãn tay dòng nào: nhãn chính là chuỗi dùng để dựng ảnh. Đây đúng
là cách mô hình nền của VietOCR được tạo ra, chỉ khác ở chỗ corpus thu hẹp về
đúng miền công văn hành chính.

Điều quyết định chất lượng KHÔNG phải số lượng ảnh mà là mức nhiễu có giống ảnh
thật hay không. Mô hình học trên ảnh sạch tinh tươm sẽ vô dụng trước một tấm ảnh
chụp điện thoại có bóng đổ — đó chính là loại ảnh hệ thống phải xử lý hằng ngày.
Các phép làm nhiễu ở đây được chọn theo đúng những khiếm khuyết đo được trên bộ
công văn mẫu thật: nén JPEG, mờ nhòe, bóng đổ một bên, nghiêng 1-2 độ, vân giấy,
mực đậm nhạt không đều.

    python training/sinh_du_lieu.py --corpus training/du_lieu/corpus.txt \\
        --ra training/du_lieu/huan_luyen --so-luong 100000
"""
import sys

# Console Windows mặc định dùng bảng mã cp1252, in tiếng Việt là vỡ ngay. Ép UTF-8
# để chạy được trên cả Windows lẫn Linux mà không phải đặt biến môi trường.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import hashlib
import json
import pathlib
import random

# Cụm cố định của thể thức, chèn xen vào corpus để mô hình gặp chúng thật nhiều.
# Đây là chỗ mô hình nền yếu nhất: đo trên bộ mẫu thật, 4 trong 5 công văn bị đọc
# sai quốc hiệu, mỗi tệp sai một kiểu khác nhau.
CUM_THE_THUC = [
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "Độc lập - Tự do - Hạnh phúc",
    "ĐẢNG CỘNG SẢN VIỆT NAM",
    "Kính gửi:",
    "Nơi nhận:",
    "- Như trên;",
    "- Lưu: VT, VP.",
    "TL. CHỦ TỊCH",
    "KT. GIÁM ĐỐC",
    "TM. ỦY BAN NHÂN DÂN",
    "TUQ. GIÁM ĐỐC",
    "PHÓ GIÁM ĐỐC",
    "V/v báo cáo kết quả công tác",
    "V/v triển khai thực hiện",
]

# Mẫu số ký hiệu và ngày tháng — hai thứ văn thư phải nhập đúng từng ký tự, mà mô
# hình nền hay đọc lẫn chữ số. Sinh thêm nhiều biến thể để nó quen mặt.
VIET_TAT = ["UBND", "VPCP", "BTC", "SKHCN", "STTTT", "BGDĐT", "TCCB", "KGVX", "QLCB", "VP", "KTHT"]
DIA_DANH = ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Hải Phòng", "Cần Thơ", "Huế", "Nghệ An"]

# Tên cơ quan viết HOA TOÀN BỘ — đúng thứ Nghị định 30 bắt buộc ở ô cơ quan chủ quản
# và cơ quan ban hành, và cũng đúng chỗ mô hình đang yếu nhất.
TEN_CO_QUAN = [
    "HỌC VIỆN NÔNG NGHIỆP VIỆT NAM", "BỘ NÔNG NGHIỆP VÀ PTNT",
    "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC", "BỘ TÀI CHÍNH", "VĂN PHÒNG CHÍNH PHỦ",
    "NGÂN HÀNG NHÀ NƯỚC VIỆT NAM", "BỘ CÔNG THƯƠNG", "BỘ TƯ PHÁP", "BỘ Y TẾ",
    "BỘ KHOA HỌC VÀ CÔNG NGHỆ", "BỘ THÔNG TIN VÀ TRUYỀN THÔNG",
    "ỦY BAN NHÂN DÂN THÀNH PHỐ HÀ NỘI", "SỞ THÔNG TIN VÀ TRUYỀN THÔNG",
    "TỔNG CỤC THUẾ", "CỤC QUẢN LÝ LAO ĐỘNG NGOÀI NƯỚC",
    "VỤ TRƯỞNG VỤ QUẢN LÝ CHÀO BÁN CHỨNG KHOÁN", "BỘ TRƯỞNG, CHỦ NHIỆM",
    "KT. BỘ TRƯỞNG", "THỨ TRƯỞNG", "KT. GIÁM ĐỐC", "PHÓ GIÁM ĐỐC",
]

# Tỉ lệ ảnh sinh ra ở dạng VIẾT HOA TOÀN BỘ.
#
# Đo trên chính bộ nhãn đang dùng: chỉ 4,3% nhãn ảnh thật và 4,0% nhãn tổng hợp là
# chữ hoa toàn bộ. Mô hình gần như không thấy dạng viết ấy nên trôi dần sang chữ
# thường, và hạ ngay chính dòng quan trọng nhất của công văn: ảnh ghi "HỌC VIỆN
# NÔNG NGHIỆP VIỆT NAM" mà đọc ra "Học Viện Nông NGHIỆP Việt Nam".
#
# 0,25 để mặt chữ hoa đủ dày mà không lấn át phần thân bài — thân bài vẫn là phần
# chiếm nhiều chữ nhất trên một trang công văn thật.
TI_LE_VIET_HOA = 0.25


def dong_the_thuc(rng: random.Random) -> str:
    """Sinh một dòng mang đúng dáng thể thức hành chính."""
    kieu = rng.randrange(5)
    if kieu == 4:
        return rng.choice(TEN_CO_QUAN)
    if kieu == 0:
        return rng.choice(CUM_THE_THUC)
    if kieu == 1:
        return f"Số: {rng.randrange(1, 9999)}/{rng.choice(VIET_TAT)}-{rng.choice(VIET_TAT)}"
    if kieu == 2:
        return (f"{rng.choice(DIA_DANH)}, ngày {rng.randrange(1, 29):02d} "
                f"tháng {rng.randrange(1, 13)} năm {rng.randrange(2015, 2027)}")
    return f"- Lưu: VT, {rng.choice(VIET_TAT)}, ({rng.randrange(2, 20):02d}b)."


def cat_dong(van_ban: str, rng: random.Random, toi_da: int = 78) -> list[str]:
    """Cắt corpus thành các đoạn dài cỡ một dòng công văn thật (khoảng 60-80 ký tự)."""
    dong, hien_tai = [], []
    do_dai = 0
    for tu in van_ban.split():
        if do_dai + len(tu) + 1 > toi_da and hien_tai:
            dong.append(" ".join(hien_tai))
            hien_tai, do_dai = [], 0
        hien_tai.append(tu)
        do_dai += len(tu) + 1
    if hien_tai:
        dong.append(" ".join(hien_tai))
    return [d for d in dong if len(d) >= 8]


def dung_anh(chu: str, phong, rng: random.Random):
    """Dựng một ảnh dòng rồi làm nhiễu cho giống ảnh quét/ảnh chụp thật."""
    from PIL import Image, ImageDraw, ImageFilter

    khung = phong.getbbox(chu)
    le = rng.randrange(6, 18)
    rong = (khung[2] - khung[0]) + le * 2
    cao = (khung[3] - khung[1]) + le * 2

    # Nền giấy: hơi ngà và không đều màu, không phải trắng tinh
    nen = rng.randrange(238, 253)
    anh = Image.new("RGB", (rong, cao), (nen, nen, max(nen - rng.randrange(0, 6), 0)))
    but = ImageDraw.Draw(anh)
    dam = rng.randrange(15, 75)  # mực đậm nhạt khác nhau giữa các bản in
    but.text((le - khung[0], le - khung[1]), chu, font=phong, fill=(dam, dam, dam + rng.randrange(0, 12)))

    # Bóng đổ một bên: khiếm khuyết đặc trưng của ảnh chụp bằng điện thoại
    if rng.random() < 0.35:
        phu = Image.new("L", (rong, cao), 0)
        ve = ImageDraw.Draw(phu)
        manh = rng.randrange(20, 55)
        for x in range(rong):
            ve.line([(x, 0), (x, cao)], fill=int(manh * (1 - x / rong)))
        anh = Image.composite(Image.new("RGB", (rong, cao), (0, 0, 0)), anh, phu.point(lambda v: v))

    if rng.random() < 0.6:
        anh = anh.filter(ImageFilter.GaussianBlur(rng.uniform(0.2, 0.9)))
    if rng.random() < 0.4:
        anh = anh.rotate(rng.uniform(-1.8, 1.8), expand=True, fillcolor=(nen, nen, nen))

    # Vân giấy và hạt nhiễu cảm biến
    if rng.random() < 0.5:
        diem = anh.load()
        for _ in range(int(rong * cao * rng.uniform(0.004, 0.02))):
            x, y = rng.randrange(anh.width), rng.randrange(anh.height)
            lech = rng.randrange(-28, 12)
            r, g, b = diem[x, y]
            diem[x, y] = (max(r + lech, 0), max(g + lech, 0), max(b + lech, 0))

    # Nén JPEG chất lượng thấp — mọi ảnh gửi lên hệ thống đều đã qua bước này
    if rng.random() < 0.7:
        import io as _io
        dem = _io.BytesIO()
        anh.save(dem, "JPEG", quality=rng.randrange(45, 92))
        dem.seek(0)
        anh = Image.open(dem).convert("RGB")
    return anh


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--corpus", type=pathlib.Path, required=True,
                    help="tệp .txt chứa văn bản hành chính, mỗi đoạn một dòng")
    bo.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu/huan_luyen"))
    bo.add_argument("--so-luong", type=int, default=100_000)
    bo.add_argument("--phong", type=pathlib.Path, default=pathlib.Path("C:/Windows/Fonts/times.ttf"),
                    help="Times New Roman — phông Nghị định 30 bắt buộc cho văn bản hành chính")
    bo.add_argument("--hat-giong", type=int, default=20260810)
    bo.add_argument("--loai-tru", type=pathlib.Path, action="append", default=[],
                    help="lọc cả nhãn cuối/mẫu thể thức; tự thêm 5 văn bản phát triển")
    tham_so = bo.parse_args()

    from PIL import ImageFont

    bo_loc = None
    tep_exclude = []
    if tham_so.loai_tru:
        from loai_tru_corpus import BoLocDong, tep_loai_tru
        tep_exclude = tep_loai_tru(tham_so.loai_tru)
        bo_loc = BoLocDong(tep_exclude)

    if not tham_so.corpus.exists():
        sys.exit(f"Không thấy corpus {tham_so.corpus}")
    if not tham_so.phong.exists():
        sys.exit(f"Không thấy phông {tham_so.phong}")

    rng = random.Random(tham_so.hat_giong)
    kho_dong = []
    for doan in tham_so.corpus.read_text(encoding="utf-8").splitlines():
        kho_dong.extend(cat_dong(doan.strip(), rng))
    if not kho_dong:
        sys.exit("Corpus rỗng sau khi cắt dòng")
    print(f"Corpus cho {len(kho_dong)} dòng khác nhau")

    tham_so.ra.mkdir(parents=True, exist_ok=True)
    if (tham_so.ra / "nhan.tsv").exists() and bo_loc:
        sys.exit("Đã có nhan.tsv; chọn --ra mới để giữ hồ sơ sinh dữ liệu sạch")
    nhan = []
    so_loai, so_thu = 0, 0
    while len(nhan) < tham_so.so_luong:
        i = len(nhan)
        so_thu += 1
        if so_thu > max(tham_so.so_luong * 100, 100):
            sys.exit("Quá nhiều nhãn bị loại; không tự nới ngưỡng để sinh đủ ảnh")
        # Một phần tư là cụm thể thức: đây là chỗ mô hình nền yếu nhất nên cần
        # gặp chúng dày hơn nhiều so với tần suất tự nhiên trong corpus.
        chu = dong_the_thuc(rng) if rng.random() < 0.25 else rng.choice(kho_dong)
        # Viết hoa cả dòng cho một phần mẫu: xem TI_LE_VIET_HOA
        if rng.random() < TI_LE_VIET_HOA:
            chu = chu.upper()
        # Corpus sạch vẫn chưa đủ: mẫu cố định và chuỗi cắt/viết hoa phải lọc lại.
        # Chỉ áp dụng cho dữ liệu HUẤN LUYỆN, không xóa dòng của tập kiểm tra.
        if bo_loc and bo_loc.trung(chu):
            so_loai += 1
            continue
        co = rng.randrange(22, 42)  # cỡ chữ theo độ phân giải quét khác nhau
        phong = ImageFont.truetype(str(tham_so.phong), co)
        ten = f"{i:07d}.jpg"
        dung_anh(chu, phong, rng).save(tham_so.ra / ten, "JPEG", quality=95)
        nhan.append(f"{ten}\t{chu}")
        if (i + 1) % 5000 == 0:
            print(f"  {i + 1}/{tham_so.so_luong}", flush=True)

    (tham_so.ra / "nhan.tsv").write_text("\n".join(nhan) + "\n", encoding="utf-8")
    print(f"Đã sinh {len(nhan)} ảnh dòng vào {tham_so.ra}")
    if bo_loc:
        def sha(p):
            return hashlib.sha256(p.read_bytes()).hexdigest()
        report = {"schema": "synthetic-training-exclusion-v1", "so_anh": len(nhan),
                  "so_nhan_de_xuat": so_thu, "so_nhan_bi_loai": so_loai,
                  "hat_giong": tham_so.hat_giong,
                  "phuong_phap": "BoLocDong hiện có, áp dụng trên nhãn cuối trước khi vẽ; không nới ngưỡng",
                  "sha256_corpus": sha(tham_so.corpus), "sha256_font": sha(tham_so.phong),
                  "sha256_script": sha(pathlib.Path(__file__)),
                  "sha256_nhan": sha(tham_so.ra / "nhan.tsv"),
                  "nguon_loai_tru": {str(p): sha(p) for p in tep_exclude}}
        (tham_so.ra / "bao_cao_loai_tru.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Loại {so_loai}/{so_thu} nhãn đề xuất, kể cả mẫu thể thức cố định")


if __name__ == "__main__":
    main()
