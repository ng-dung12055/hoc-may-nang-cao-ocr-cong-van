"""Phân vùng khối thể thức công văn bằng HÌNH HỌC, trước khi ghép chữ.

Vì sao cần: cách cũ gom mọi khung chữ cùng hàng ngang thành một dòng text rồi để
trình duyệt đoán ngược lại bố cục bằng các chuỗi mốc ("CỘNG HÒA...", "Số:",
"Nơi nhận:"). Cách đó sập ngay khi OCR đọc trượt đúng mấy chữ mốc — đã xảy ra
thật: "CỘNG HÒA XÃ HỎI" (hỏi thay vì nặng) và "- Số: 60VPCP-KGVX" (thừa gạch đầu
dòng) làm cả hai mốc trượt, bố cục mất sạch. Toạ độ khung chữ thì không biết đọc
sai là gì, nên phân vùng theo toạ độ bền hơn hẳn.

Module này CHỈ dùng thư viện chuẩn — không cv2, không numpy — để chạy được kiểm
thử mà không phải nạp mô hình vài GB.

Mọi ngưỡng đều là TỈ LỆ theo H (chiều cao dòng chữ) hoặc W (bề ngang vùng chữ),
không có pixel cứng: bộ mẫu thật có ảnh 960px lẫn ảnh 3024px.
"""

from dataclasses import dataclass, field
from statistics import median
import math

# --- Ngưỡng gom hàng và chia dải ---
# Dung sai gom hàng theo tâm Y. Lấy đúng luật đã chạy tốt trong group_boxes_into_lines
# thay vì hợp khoảng [y0,y1] bắc cầu: khung bao của một dòng NGHIÊNG phình cao hơn
# nét chữ thật, nên hợp khoảng làm các dòng dính dây chuyền — đo trên ảnh chụp
# điện thoại: 11 hàng cho cả trang thay vì 28, thứ tự đọc đảo ngược.
T_HANG = 0.60          # * max(cao hai bên)
T_DAI = 0.70           # * H — khe dọc để mở dải mới (đo: trong khối ≤0,48H, giữa khối ≥1,04H)

# --- Ngưỡng tìm rãnh dọc giữa hai cột ---
T_RANH_MIN = 0.40      # * H — bề rộng tối thiểu (đo: rãnh cột 0,79H và 3,79H; khe từ ≤0,34H)
CUA_SO_DAU = (0.28, 0.62)    # * W — vùng hợp lệ của rãnh phần đầu văn bản
CUA_SO_CUOI = (0.20, 0.80)   # * W — phần cuối, rãnh kém ổn định hơn

# --- Ngưỡng nhận dạng vai trò ---
T_CHAM_PHAI = 0.06     # * W — coi là chạm lề phải
T_TU_TRAI = 0.15       # * W — coi là bắt đầu từ lề trái
T_THAN_TI_LE = 0.50    # tỉ lệ hàng toàn-dòng để dải là thân bài (đo: thân 67-76%, dải khác 0%)
T_THAN_MIN_HANG = 3
T_THUT_DOAN = 0.03     # * W — thụt đầu đoạn
T_THUT_KHOI = 0.15     # * W — thụt cả khối, dấu hiệu của danh sách dưới "Kính gửi"

VAI_TRO = (
    "coQuanChuQuan", "coQuanBanHanh", "quocHieu", "tieuNgu", "soKyHieu",
    "trichYeu", "diaDanhNgayThang", "kinhGui", "noiDung", "noiNhan",
    "chucVuKy", "hoTenKy", "khac",
)


@dataclass
class Hop:
    """Một khung chữ. `cao`/`rong` là kích thước mảnh ảnh SAU khi nắn nghiêng
    (cropH/cropW), không phải chiều cao khung bao — khung bao của dòng nghiêng
    phình thêm rong*sin(góc), dùng nó làm đơn vị đo là sai ngay từ gốc."""
    x0: float
    y0: float
    x1: float
    y1: float
    cao: float
    rong: float
    chi_so: int
    text: str = ""
    prob: float | None = None
    # Toạ độ tâm sau khi bù nghiêng, do can_nghieng() điền
    xc: float = 0.0
    yc: float = 0.0


@dataclass
class DonVi:
    """Đơn vị đo của trang: biên vùng chữ và chiều cao dòng."""
    XL: float
    XR: float
    W: float
    Y0: float
    Y1: float
    H: float


@dataclass
class Hang:
    hops: list[Hop]

    @property
    def yc(self) -> float:
        return sum(h.yc for h in self.hops) / len(self.hops)

    @property
    def cao(self) -> float:
        return sum(h.cao for h in self.hops) / len(self.hops)

    @property
    def tren(self) -> float:
        return self.yc - self.cao / 2

    @property
    def duoi(self) -> float:
        return self.yc + self.cao / 2

    @property
    def x0(self) -> float:
        return min(h.x0 for h in self.hops)

    @property
    def x1(self) -> float:
        return max(h.x1 for h in self.hops)


@dataclass
class Dai:
    hangs: list[Hang]
    la_than: bool = False

    @property
    def tren(self) -> float:
        return min(h.tren for h in self.hangs)

    @property
    def duoi(self) -> float:
        return max(h.duoi for h in self.hangs)

    @property
    def hops(self) -> list[Hop]:
        return [h for hang in self.hangs for h in hang.hops]


@dataclass
class Khoi:
    vai_tro: str
    cot: str               # "trai" | "phai" | "toanTrang"
    hops: list[Hop] = field(default_factory=list)


@dataclass
class KetQua:
    don_vi: DonVi
    dais: list[Dai]
    khois: list[Khoi]
    goc_nghieng: float
    ranh_dau: tuple[float, float] | None
    ranh_cuoi: tuple[float, float] | None
    hop_nghi_gop_cot: list[Hop]
    day_du: bool
    ly_do: str = ""


# ---------------------------------------------------------------------------
# Bước 1: bù nghiêng và đo đơn vị
# ---------------------------------------------------------------------------

def can_nghieng(hops: list[Hop], goc_nghieng: float) -> None:
    """Xoay tâm các khung chữ ngược lại góc nghiêng của trang, ghi vào xc/yc.

    Ảnh chụp bằng điện thoại lệch 1-2° là bình thường. Trên trang rộng 3000px,
    lệch 1° đã làm hai khung cùng một dòng chênh nhau 53px về tâm Y — xấp xỉ
    đúng dung sai gom hàng, nên không bù thì dòng bị xé đôi hoặc dính vào nhau.
    """
    if not hops:
        return
    cx = (min(h.x0 for h in hops) + max(h.x1 for h in hops)) / 2
    cy = (min(h.y0 for h in hops) + max(h.y1 for h in hops)) / 2
    rad = math.radians(-goc_nghieng)
    cos_a, sin_a = math.cos(rad), math.sin(rad)
    for h in hops:
        x = (h.x0 + h.x1) / 2 - cx
        y = (h.y0 + h.y1) / 2 - cy
        h.xc = cx + x * cos_a - y * sin_a
        h.yc = cy + x * sin_a + y * cos_a


def do_don_vi(hops: list[Hop]) -> DonVi:
    """Biên vùng chữ và chiều cao dòng.

    H là trung vị chiều cao mảnh ảnh, KHÔNG có nhánh thay thế bằng hằng số:
    trang khổ ngang có H/W nhỏ một cách hợp lệ, thay số đo bằng số ước chừng ở
    đó làm H phình 1,7 lần và mọi ranh giới dải sai theo.

    Bỏ qua khung hẹp-cao khi lấy trung vị: bộ cắt ảnh xoay 90° những khung có
    tỉ lệ cao/rộng ≥ 1,5 (số trang, dấu đầu dòng, một ký tự lẻ), nên `cao` của
    chúng thực ra là bề rộng gốc và làm lệch trung vị trên trang ít chữ.
    """
    if not hops:
        raise ValueError("Không có khung chữ nào để đo")
    XL = min(h.x0 for h in hops)
    XR = max(h.x1 for h in hops)
    Y0 = min(h.y0 for h in hops)
    Y1 = max(h.y1 for h in hops)
    W = max(XR - XL, 1.0)

    ngang = [h.cao for h in hops if h.rong >= h.cao]
    if len(ngang) >= 3:
        H = median(ngang)
    elif hops:
        H = median([h.cao for h in hops])
    else:
        H = 0.033 * W
    return DonVi(XL=XL, XR=XR, W=W, Y0=Y0, Y1=Y1, H=max(H, 1.0))


# ---------------------------------------------------------------------------
# Bước 2: gom hàng và chia dải
# ---------------------------------------------------------------------------

def gom_hang(hops: list[Hop]) -> list[Hang]:
    """Gom khung chữ thành hàng theo tâm Y, dung sai co giãn theo cỡ chữ."""
    if not hops:
        return []
    hangs: list[Hang] = []
    for hop in sorted(hops, key=lambda h: h.yc):
        if hangs:
            cuoi = hangs[-1]
            if abs(hop.yc - cuoi.yc) < max(cuoi.cao, hop.cao) * T_HANG:
                cuoi.hops.append(hop)
                continue
        hangs.append(Hang([hop]))
    for hang in hangs:
        hang.hops.sort(key=lambda h: h.x0)
    return hangs


def chia_dai(hangs: list[Hang], dv: DonVi) -> list[Dai]:
    """Cắt trang thành các dải ngăn cách bởi khoảng trắng ngang đủ rộng.

    Đo biên dải bằng tâm ± nửa chiều cao chữ chứ không bằng khung bao: khung bao
    của dòng nghiêng phình ra và ăn hết biên độ giữa hai dải.
    """
    if not hangs:
        return []
    dais = [Dai([hangs[0]])]
    for hang in hangs[1:]:
        if hang.tren - dais[-1].duoi >= T_DAI * dv.H:
            dais.append(Dai([hang]))
        else:
            dais[-1].hangs.append(hang)
    return dais


def la_toan_dong(hang: Hang, dv: DonVi) -> bool:
    """Hàng trải từ lề trái tới sát lề phải — dáng một dòng thân bài."""
    return hang.x0 <= dv.XL + T_TU_TRAI * dv.W and hang.x1 >= dv.XR - T_CHAM_PHAI * dv.W


def danh_dau_than(dais: list[Dai], dv: DonVi) -> None:
    for dai in dais:
        if len(dai.hangs) < T_THAN_MIN_HANG:
            continue
        toan_dong = sum(1 for hang in dai.hangs if la_toan_dong(hang, dv))
        dai.la_than = toan_dong / len(dai.hangs) >= T_THAN_TI_LE


# ---------------------------------------------------------------------------
# Bước 3: tìm rãnh dọc giữa hai cột
# ---------------------------------------------------------------------------

def tim_ranh(hops: list[Hop], dv: DonVi, cua_so: tuple[float, float]) -> tuple[float, float] | None:
    """Khoảng trắng dọc rộng nhất mà không khung chữ nào cắt qua, trong cửa sổ.

    Loại khỏi phép tìm những khung trải HẾT cửa sổ (`x0` trước cửa sổ và `x1` sau
    cửa sổ) — đó chính là khung bị gộp hai cột, để nguyên thì nó lấp mất rãnh.
    Loại theo "trải hết cửa sổ" chứ không theo bề rộng tuyệt đối: mẫu thật có
    khung quốc hiệu rộng 0,54W, chỉ cách ngưỡng bề rộng 0,55W đúng 1,7%, đặt
    ngưỡng kiểu đó là để hành vi lật lọng theo từng tấm ảnh.
    """
    lo = dv.XL + cua_so[0] * dv.W
    hi = dv.XL + cua_so[1] * dv.W
    if hi <= lo:
        return None

    # Gộp các khoảng bị khung chữ chắn, rồi lấy khe trống rộng nhất còn lại
    chan: list[tuple[float, float]] = []
    for h in hops:
        if h.x0 <= lo and h.x1 >= hi:
            continue  # khung trải hết cửa sổ: chính là khung bị gộp hai cột
        a, b = max(h.x0, lo), min(h.x1, hi)
        if a < b:
            chan.append((a, b))
    chan.sort()
    gop: list[list[float]] = []
    for a, b in chan:
        if gop and a <= gop[-1][1]:
            gop[-1][1] = max(gop[-1][1], b)
        else:
            gop.append([a, b])

    tot: tuple[float, float] | None = None
    truoc = lo
    for a, b in [*gop, [hi, hi]]:
        if a - truoc > 0 and (tot is None or (a - truoc) > (tot[1] - tot[0])):
            tot = (truoc, a)
        truoc = max(truoc, b)

    if tot is None or (tot[1] - tot[0]) < T_RANH_MIN * dv.H:
        return None
    return tot


# ---------------------------------------------------------------------------
# Bước 4: gom đoạn văn trong thân bài
# ---------------------------------------------------------------------------

def gom_doan(dais_than: list[Dai], dv: DonVi) -> list[list[Hop]]:
    """Gom các hàng thân bài thành đoạn, dựa vào thụt đầu dòng và dòng kết sớm."""
    hangs = [hang for dai in dais_than for hang in dai.hangs]
    if not hangs:
        return []
    le_trai = min(hang.x0 for hang in hangs)
    doan: list[list[Hang]] = []
    for hang in hangs:
        mo_doan = not doan or (hang.x0 - le_trai) >= T_THUT_DOAN * dv.W
        if not mo_doan:
            truoc = doan[-1][-1]
            # Dòng trước kết thúc sớm ⇒ nó là dòng cuối của một đoạn
            mo_doan = truoc.x1 < dv.XR - T_TU_TRAI * dv.W
        if mo_doan:
            doan.append([hang])
        else:
            doan[-1].append(hang)
    return [[h for hang in nhom for h in hang.hops] for nhom in doan]


# ---------------------------------------------------------------------------
# Bước 5: gán vai trò — thuần vị trí, không đọc một ký tự nào
# ---------------------------------------------------------------------------

def _cot_cua(hangs: list[Hang], cat: float) -> tuple[list[Hang], list[Hang], list[Hang]]:
    """Chia hàng thành (trái, phải, cưỡi lên ranh)."""
    trai, phai, cuoi_ranh = [], [], []
    for hang in hangs:
        ben_trai = [h for h in hang.hops if h.x1 <= cat]
        ben_phai = [h for h in hang.hops if h.x0 >= cat]
        vat = [h for h in hang.hops if h.x0 < cat < h.x1]
        if vat:
            cuoi_ranh.append(Hang(vat))
        if ben_trai:
            trai.append(Hang(ben_trai))
        if ben_phai:
            phai.append(Hang(ben_phai))
    return trai, phai, cuoi_ranh


def khoanh_vung_dau(hangs: list[Hang], dv: DonVi) -> tuple[int, tuple[float, float] | None]:
    """Số hàng thuộc khối thể thức đầu văn bản, và rãnh giữa hai cột của nó.

    Nới dần từ trên xuống, dừng khi một trong hai điều xảy ra:
      · rãnh giữa hai cột biến mất — hàng vừa thêm vắt ngang cả hai cột;
      · cột phải đã quá 3 hàng — theo Nghị định 30, cột phải phần đầu chỉ gồm
        quốc hiệu, tiêu ngữ và địa danh - ngày tháng, không hơn.

    Điều kiện thứ hai là thứ tách được danh sách "Kính gửi" ra khỏi phần đầu: nó
    thụt vào giữa trang nên trông y hệt một hàng cột phải, mà nếu để lẫn vào thì
    nó chắn mất rãnh và cả khối thể thức sập theo.
    """
    tot_k, tot_ranh = 0, None
    for k in range(2, len(hangs) + 1):
        hops = [h for hang in hangs[:k] for h in hang.hops]
        ranh = tim_ranh(hops, dv, CUA_SO_DAU)
        if ranh is None:
            break
        cat = (ranh[0] + ranh[1]) / 2
        so_hang_phai = sum(1 for hang in hangs[:k] if any(h.x0 >= cat for h in hang.hops))
        if so_hang_phai > 3:
            break
        # Hàng vừa thêm vắt ngang rãnh: hoặc là khung bị gộp hai cột (nằm ở đỉnh
        # trang, cần giữ lại để xẻ đôi), hoặc là dòng "Kính gửi" một dòng nằm dưới
        # khối thể thức. Phân biệt bằng thứ tự: quốc hiệu và tiêu ngữ đã đủ thì
        # mọi thứ vắt ngang sau đó là phần thân, không phải phần đầu.
        vat = any(h.x0 < cat < h.x1 for h in hangs[k - 1].hops)
        if vat and so_hang_phai >= 2:
            break
        tot_k, tot_ranh = k, ranh
    return tot_k, tot_ranh


def _gan_vung_dau(hangs_dau: list[Hang], dv: DonVi, ranh: tuple[float, float] | None,
                  khois: list[Khoi]) -> list[Hop]:
    if not hangs_dau:
        return []
    if ranh is None:
        khois.append(Khoi("khac", "toanTrang", [h for hang in hangs_dau for h in hang.hops]))
        return []

    cat = (ranh[0] + ranh[1]) / 2
    hangs = hangs_dau
    trai, phai, cuoi_ranh = _cot_cua(hangs, cat)

    # Cột phải: quốc hiệu, tiêu ngữ, rồi địa danh - ngày tháng
    for i, hang in enumerate(phai):
        vt = "quocHieu" if i == 0 else ("tieuNgu" if i == 1 else "diaDanhNgayThang")
        khois.append(Khoi(vt, "phai", hang.hops))

    # Cột trái: cụm tên cơ quan nằm ngang hàng với quốc hiệu/tiêu ngữ, rồi tới
    # số ký hiệu và trích yếu. Ranh giới lấy theo vị trí dọc của tiêu ngữ chứ
    # không theo nội dung chữ.
    moc_duoi_tieu_ngu = phai[1].duoi if len(phai) >= 2 else (phai[0].duoi if phai else dv.Y0)
    co_quan = [hang for hang in trai if hang.yc <= moc_duoi_tieu_ngu]
    con_lai = [hang for hang in trai if hang.yc > moc_duoi_tieu_ngu]
    if not co_quan and trai:
        co_quan, con_lai = trai[:1], trai[1:]

    for i, hang in enumerate(co_quan):
        vt = "coQuanBanHanh" if i == len(co_quan) - 1 else "coQuanChuQuan"
        khois.append(Khoi(vt, "trai", hang.hops))
    for i, hang in enumerate(con_lai):
        khois.append(Khoi("soKyHieu" if i == 0 else "trichYeu", "trai", hang.hops))

    # Khung vắt ngang rãnh mà chưa xẻ được vẫn phải nằm trong một khối nào đó:
    # bỏ đi là mất chữ khỏi bản dựng, mà mất chữ thì không ai nhìn ra được.
    vat = [h for hang in cuoi_ranh for h in hang.hops]
    if vat:
        khois.append(Khoi("khac", "toanTrang", vat))
    return vat


def _gan_vung_cuoi(dais_cuoi: list[Dai], dv: DonVi, khois: list[Khoi]) -> tuple[float, float] | None:
    hops = [h for dai in dais_cuoi for h in dai.hops]
    if not hops:
        return None
    ranh = tim_ranh(hops, dv, CUA_SO_CUOI)
    if ranh is None:
        khois.append(Khoi("noiNhan", "toanTrang", hops))
        return None

    cat = (ranh[0] + ranh[1]) / 2
    hangs = [hang for dai in dais_cuoi for hang in dai.hangs]
    trai, phai, cuoi_ranh = _cot_cua(hangs, cat)

    if trai:
        khois.append(Khoi("noiNhan", "trai", [h for hang in trai for h in hang.hops]))
    # Cột phải: quyền hạn/chức vụ ở trên, họ tên người ký ở hàng cuối, phần kẹp
    # giữa là chữ trên vành con dấu đóng đè — không phải nội dung văn bản.
    if len(phai) == 1:
        khois.append(Khoi("hoTenKy", "phai", phai[0].hops))
    elif phai:
        chuc_vu = [phai[0]]
        for truoc, hang in zip(phai, phai[1:]):
            if hang.tren - truoc.duoi < T_DAI * dv.H:
                chuc_vu.append(hang)
            else:
                break
        khois.append(Khoi("chucVuKy", "phai", [h for hang in chuc_vu for h in hang.hops]))
        khois.append(Khoi("hoTenKy", "phai", phai[-1].hops))
        giua = [hang for hang in phai[len(chuc_vu):-1]]
        if giua:
            khois.append(Khoi("khac", "phai", [h for hang in giua for h in hang.hops]))
    for hang in cuoi_ranh:
        khois.append(Khoi("khac", "toanTrang", hang.hops))
    return ranh


# Số hàng tối thiểu mỗi bên để tin rằng một dải THẬT SỰ là hai cột.
#
# Một dải chỉ có 1-2 hàng ngắn (tiêu đề mục, dòng căn giữa) rất dễ hở một khoảng
# trắng dọc trông như rãnh. Cắt nhầm ở đó thì đảo lộn thứ tự của văn bản một cột
# vốn đang đúng — hỏng thêm chứ không sửa được gì. Khối "Nơi nhận" cạnh khối ký,
# hay bảng hai cột thật, luôn có nhiều hàng ở cả hai bên.
T_HANG_MOI_COT = 2


def _tach_cot_dai_khac(hangs: list[Hang], dv: DonVi, khois: list[Khoi]) -> None:
    """Xếp một dải chưa rõ vai trò theo TRÌNH TỰ ĐỌC, tách đôi nếu là hai cột.

    Trang ruột (trang tiếp của công văn nhiều trang, trang chỉ có phụ lục) không có
    dải thân bài nào đạt ngưỡng, nên trước đây cả trang rơi vào một khối "khac" giữ
    nguyên trình tự VẬT LÝ. Ở trang cuối phần thân, khối "Nơi nhận" bên trái nằm
    ngang hàng với khối ký bên phải, nên bản dựng ra cài răng lược:

        Nơi nhận: KT. BỘ TRƯỞNG - Ban Bí thư Trung ương Đảng; THỨ TRƯỞNG - Thủ tướng...

    Đo trên 43 trang ruột: 11 trang có hai cột cạnh nhau, CER 3,36% theo chuỗi
    nhưng chỉ 1,14% khi bỏ thứ tự — nghĩa là hai phần ba số lỗi đếm được ở đó là do
    thứ tự, không phải do đọc sai chữ.
    """
    hops = [h for hang in hangs for h in hang.hops]
    if not hops:
        return
    ranh = tim_ranh(hops, dv, CUA_SO_CUOI)
    cat = (ranh[0] + ranh[1]) / 2 if ranh is not None else None
    _, phai_ca_dai, _ = _cot_cua(hangs, cat) if cat is not None else ([], [], [])

    # CHỈ cắt cột trong ĐÚNG dải dọc mà cột phải thật sự có chữ.
    #
    # Cắt trên cả dải là hỏng: thân bài một cột có những hàng ngắn (đầu mục "Điều 2.
    # Đối tượng áp dụng", dòng cuối đoạn) kết thúc trước chỗ cắt, nên chúng rơi vào
    # "cột trái" và bị kéo lên trước toàn bộ phần thân — đảo lộn thứ tự của phần vốn
    # đang đúng, đổi một lỗi lấy một lỗi khác. Khối ký chỉ chiếm một dải hẹp ở cuối
    # trang, nên khoanh theo dải đó rồi để phần trên và phần dưới nguyên trình tự.
    if cat is not None and len(phai_ca_dai) >= T_HANG_MOI_COT:
        tren = min(h.tren for h in phai_ca_dai)
        duoi = max(h.duoi for h in phai_ca_dai)
        trong = [hang for hang in hangs if hang.duoi > tren and hang.tren < duoi]
        truoc = [hang for hang in hangs if hang.duoi <= tren]
        sau = [hang for hang in hangs if hang.tren >= duoi]
        trai, phai, cuoi_ranh = _cot_cua(trong, cat)
        if len(trai) >= T_HANG_MOI_COT and len(phai) >= T_HANG_MOI_COT:
            if truoc:
                khois.append(Khoi("khac", "toanTrang", [h for hang in truoc for h in hang.hops]))
            # Trái trước, phải sau — đúng thứ người đọc quét mắt trên giấy.
            khois.append(Khoi("khac", "trai", [h for hang in trai for h in hang.hops]))
            khois.append(Khoi("khac", "phai", [h for hang in phai for h in hang.hops]))
            # Hàng cưỡi lên rãnh không thuộc cột nào; giữ lại chứ không bỏ, vì bỏ là
            # mất chữ khỏi bản dựng mà không ai nhìn ra được.
            if cuoi_ranh:
                khois.append(Khoi("khac", "toanTrang", [h for hang in cuoi_ranh for h in hang.hops]))
            if sau:
                khois.append(Khoi("khac", "toanTrang", [h for hang in sau for h in hang.hops]))
            return
    khois.append(Khoi("khac", "toanTrang", hops))


def phan_vung(hops: list[Hop], goc_nghieng: float = 0.0) -> KetQua:
    """Phân trang thành các khối thể thức. Không đọc nội dung chữ ở bất kỳ bước nào."""
    can_nghieng(hops, goc_nghieng)
    dv = do_don_vi(hops)
    hangs = gom_hang(hops)
    dais = chia_dai(hangs, dv)
    danh_dau_than(dais, dv)

    chi_so_than = [i for i, d in enumerate(dais) if d.la_than]
    khois: list[Khoi] = []
    if not chi_so_than:
        # Trang không có thân bài (trang tiếp của PDF, trang chỉ có nơi nhận):
        # vẫn giữ đủ chữ, chỉ không khẳng định được vai trò — nhưng vẫn phải xếp
        # theo trình tự đọc, vì đây chính là loại trang hay có khối ký nằm cạnh
        # khối "Nơi nhận".
        for dai in dais:
            _tach_cot_dai_khac(dai.hangs, dv, khois)
        return KetQua(dv, dais, khois, goc_nghieng, None, None, [], False,
                      "không nhận ra dải thân bài")

    dau, cuoi = chi_so_than[0], chi_so_than[-1]
    dais_than = [dais[i] for i in range(dau, cuoi + 1)]
    dais_cuoi = dais[cuoi + 1:]

    # Khoanh vùng thể thức đầu văn bản, phần còn lại trước thân bài là "Kính gửi"
    hangs_truoc_than = [hang for dai in dais[:dau] for hang in dai.hangs]
    so_hang_dau, ranh_dau = khoanh_vung_dau(hangs_truoc_than, dv)
    hangs_dau = hangs_truoc_than[:so_hang_dau]
    hangs_kinh_gui = hangs_truoc_than[so_hang_dau:]
    if hangs_kinh_gui:
        khois.append(Khoi("kinhGui", "toanTrang", [h for hang in hangs_kinh_gui for h in hang.hops]))

    vat_ranh = _gan_vung_dau(hangs_dau, dv, ranh_dau, khois)
    for nhom in gom_doan(dais_than, dv):
        khois.append(Khoi("noiDung", "toanTrang", nhom))
    ranh_cuoi = _gan_vung_cuoi(dais_cuoi, dv, khois)

    # Khung cưỡi lên ranh mà chưa tách được thì đóng cửa an toàn: báo chưa đầy đủ
    # để trình duyệt lùi về cách cũ, thay vì vẽ ra một công văn thiếu quốc hiệu.
    day_du = ranh_dau is not None and not vat_ranh
    ly_do = ""
    if ranh_dau is None:
        ly_do = "không tìm được rãnh giữa hai cột ở phần đầu"
    elif vat_ranh:
        ly_do = f"{len(vat_ranh)} khung còn cưỡi lên rãnh, chưa tách được"
    return KetQua(dv, dais, khois, goc_nghieng, ranh_dau, ranh_cuoi, vat_ranh, day_du, ly_do)


def hop_can_tach(hops: list[Hop], goc_nghieng: float = 0.0) -> list[tuple[Hop, tuple[float, float]]]:
    """Các khung bị gộp hai cột, kèm cửa sổ toạ độ nên tìm chỗ cắt.

    Gọi trước khi nhận dạng: main.py sẽ chiếu lượng mực bên trong từng khung này
    để tìm rãnh trắng rồi xẻ tứ giác làm đôi.
    """
    if not hops:
        return []
    can_nghieng(hops, goc_nghieng)
    dv = do_don_vi(hops)
    dais = chia_dai(gom_hang(hops), dv)
    danh_dau_than(dais, dv)
    chi_so_than = [i for i, d in enumerate(dais) if d.la_than]
    hangs_truoc = [hang for dai in (dais[:chi_so_than[0]] if chi_so_than else dais) for hang in dai.hangs]
    so_hang_dau, ranh = khoanh_vung_dau(hangs_truoc, dv)
    if ranh is None:
        # Chưa thấy rãnh vì mọi hàng đầu đều bị gộp hai cột: thử cả khối, phép
        # chiếu mực bên trong từng khung sẽ tự quyết định có cắt được hay không.
        hops_dau = [h for hang in hangs_truoc[:3] for h in hang.hops]
        rong = [h for h in hops_dau if (h.x1 - h.x0) >= 0.55 * dv.W]
        cua_so = (dv.XL + CUA_SO_DAU[0] * dv.W, dv.XL + CUA_SO_DAU[1] * dv.W)
        return [(h, cua_so) for h in rong]
    cat = (ranh[0] + ranh[1]) / 2
    hops_dau = [h for hang in hangs_truoc[:max(so_hang_dau, 1)] for h in hang.hops]
    return [(h, ranh) for h in hops_dau if h.x0 < cat < h.x1]


def sang_json(kq: KetQua, page_w: int, page_h: int) -> dict:
    """Chuyển kết quả sang dạng gửi cho trình duyệt, toạ độ chuẩn hoá 0..1."""
    dv = kq.don_vi
    cao_vung = max(dv.Y1 - dv.Y0, 1.0)

    def khung(hops: list[Hop]) -> list[float]:
        return [
            round((min(h.x0 for h in hops) - dv.XL) / dv.W, 4),
            round((min(h.y0 for h in hops) - dv.Y0) / cao_vung, 4),
            round((max(h.x1 for h in hops) - dv.XL) / dv.W, 4),
            round((max(h.y1 for h in hops) - dv.Y0) / cao_vung, 4),
        ]

    def theo_thu_tu_doc(hops: list[Hop]) -> list[Hop]:
        """Sắp khung theo thứ tự đọc: gom hàng trước, TRONG hàng mới xét X.

        Không sắp thẳng theo (yc, x0): hai khung cùng một dòng gần như không bao
        giờ trùng tâm Y, chỉ cần lệch một pixel là khung bên phải chen lên trước.
        Đo trên công văn 139/HVN-TCCB: "Số: 139" có yc=256,0 còn "/HVN- TCCB" có
        yc=254,5 — lệch 1,5px trên dòng cao 38px (3,9%) — nên khối số ký hiệu ghép
        ra "/HVN- TCCB Số: 139". Dung sai của gom_hang co theo cỡ chữ (0,60 lần
        chiều cao dòng) nên nuốt được cả lệch tâm lẫn nghiêng trang còn sót lại.
        """
        return [h for hang in gom_hang(hops) for h in hang.hops]

    blocks = []
    for khoi in kq.khois:
        hops = [h for h in khoi.hops if h.text]
        if not hops:
            continue
        hops = theo_thu_tu_doc(hops)
        probs = [h.prob for h in hops if h.prob is not None]
        blocks.append({
            "role": khoi.vai_tro,
            "column": khoi.cot,
            "bbox": khung(hops),
            "conf": round(sum(probs) / len(probs), 4) if probs else None,
            "text": " ".join(h.text for h in hops),
            "lines": [{"text": h.text, "conf": h.prob, "bbox": khung([h])} for h in hops],
        })
    return {
        "schema": 1,
        "pageWidth": page_w,
        "pageHeight": page_h,
        "contentBox": [round(dv.XL), round(dv.Y0), round(dv.XR), round(dv.Y1)],
        "lineHeight": round(dv.H, 2),
        "skewDegrees": round(kq.goc_nghieng, 3),
        "complete": kq.day_du,
        "reason": kq.ly_do,
        "blocks": blocks,
    }
