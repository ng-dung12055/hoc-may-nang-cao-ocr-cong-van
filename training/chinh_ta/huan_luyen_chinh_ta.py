"""Huấn luyện mô hình soát chính tả cho chữ OCR tiếng Việt.

Mô hình là **kênh nhiễu** (noisy channel) cổ điển:

    từ đúng ĉ = argmax_c  P(c | ngữ cảnh) · P(chữ OCR đọc ra | c)

- P(c | ngữ cảnh): mô hình ngôn ngữ bigram ÂM TIẾT, nội suy tuyến tính với unigram
  (Jelinek-Mercer). Học từ corpus văn bản hành chính trong `du_lieu/corpus.txt`.
- P(chữ OCR | c): mô hình lỗi, tính theo khoảng cách sửa có trọng số (đổi dấu thanh
  rẻ hơn đổi chữ cái) — cài ở phía trình duyệt, `src/app/services/kiemTraChinhTa.ts`.

Script này làm ba việc:

1. Chia corpus theo DÒNG thành train / val / test (80/10/10, cố định hạt giống).
2. Đếm unigram + bigram trên train; chọn hệ số nội suy λ bằng perplexity trên val
   (siêu tham số học từ dữ liệu, không đặt tay). Ghi mô hình ra
   `public/models/chinh-ta-vi.json` để trình duyệt nạp.
3. Sinh tập val/test CÓ NHÃN bằng cách bơm lỗi kiểu OCR vào câu sạch (đổi dấu thanh,
   mất dấu mũ/móc, nhầm nét rn↔m, c↔e, thêm/bớt chữ). Tập này để
   `scripts/danh-gia-chinh-ta.mjs` tinh chỉnh ngưỡng và đo P/R/F1 trên chính mã chạy
   thật trong trình duyệt.

    python training/chinh_ta/huan_luyen_chinh_ta.py
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import argparse
import collections
import json
import math
import pathlib
import random
import re
import unicodedata

GOC = pathlib.Path(__file__).resolve().parent
DU_AN = GOC.parent.parent

# Dấu thanh dạng tổ hợp (NFD) → số thanh. 0 = thanh ngang.
DAU_THANH = {"́": 1, "̀": 2, "̉": 3, "̃": 4, "̣": 5}
SO_THANH = {v: k for k, v in DAU_THANH.items()}
# Dấu mũ/trăng/móc — đổi hình chữ cái (a→â, o→ơ...), không phải thanh
DAU_MU = {"̂", "̆", "̛"}

CHU_VIET = set("abcdefghijklmnopqrstuvwxyzđ")
NGUYEN_AM = set("aăâeêioôơuưy")

# Một "từ" là một dãy chữ cái liền nhau (kể cả dấu tổ hợp nếu văn bản là NFD)
MAU_TU = re.compile(r"[^\W\d_]+", re.UNICODE)


def tach_thanh(am_tiet: str):
    """'Việt' → ('viêt', 5). Trả None nếu có hơn một dấu thanh (chắc chắn sai)."""
    thanh = 0
    con = []
    for ch in unicodedata.normalize("NFD", am_tiet):
        if ch in DAU_THANH:
            if thanh:
                return None
            thanh = DAU_THANH[ch]
        else:
            con.append(ch)
    return unicodedata.normalize("NFC", "".join(con)), thanh


def khoa(am_tiet: str):
    """Khoá tra từ điển: gốc không thanh + số thanh. 'Hoà' và 'hòa' cùng khoá 'hoa2'
    — vị trí đặt dấu kiểu cũ/kiểu mới đều đúng, không được tính là lỗi."""
    t = tach_thanh(am_tiet.lower())
    if t is None:
        return None
    goc, thanh = t
    return f"{goc}{thanh}"


def bo_dau(s: str) -> str:
    """Bộ khung không dấu: 'Đường' → 'duong'."""
    s = unicodedata.normalize("NFD", s.lower()).replace("đ", "d")
    return "".join(ch for ch in s if not unicodedata.combining(ch))


def la_chu_viet(tu: str) -> bool:
    return all(ch in CHU_VIET for ch in bo_dau(tu))


def cac_tu(dong: str):
    """Liệt kê (vị trí đầu, vị trí cuối, từ, liền với từ trước?) trong một dòng.

    "Liền" = giữa hai từ chỉ có khoảng trắng. Dấu câu, chữ số, ký hiệu cắt mạch ngữ
    cảnh — bigram không bắc qua chúng. Phía trình duyệt dùng đúng luật này.
    """
    truoc_cuoi = None
    for m in MAU_TU.finditer(dong):
        lien = truoc_cuoi is not None and dong[truoc_cuoi:m.start()].isspace()
        yield m.start(), m.end(), m.group(), lien
        truoc_cuoi = m.end()


def tach_cau(van_ban: str) -> list[str]:
    cau = []
    for d in van_ban.splitlines():
        d = unicodedata.normalize("NFC", d.strip())
        cau.extend(c.strip() for c in re.split(r"(?<=[.;:])\s+", d) if len(c.strip()) >= 20)
    return cau


def doc_van_ban(corpus: pathlib.Path, thu_muc: pathlib.Path) -> list[list[str]]:
    """Trả danh sách VĂN BẢN, mỗi văn bản là danh sách câu.

    Chia train/val/test theo văn bản chứ không theo câu: văn bản hành chính lặp
    khuôn ("Căn cứ Luật...", "Điều 1. Phạm vi điều chỉnh") nên chia theo câu thì câu
    gần y hệt nằm cả hai bên, perplexity đo ra đẹp hơn thật.
    """
    van_ban = []
    if corpus.exists():
        # corpus.txt: mỗi dòng là một văn bản đã gom sẵn
        for d in corpus.read_text(encoding="utf-8").splitlines():
            if c := tach_cau(d):
                van_ban.append(c)
    if thu_muc.exists():
        for tep in sorted(thu_muc.glob("*.txt")):
            if c := tach_cau(tep.read_text(encoding="utf-8", errors="replace")):
                van_ban.append(c)
    return van_ban


# ---------------------------------------------------------------- đếm n-gram

def dem(dong_list: list[str]):
    uni = collections.Counter()
    bi = collections.Counter()
    be_mat = collections.defaultdict(collections.Counter)  # khoá → dạng viết hay gặp
    for d in dong_list:
        truoc = None
        for _, _, tu, lien in cac_tu(d):
            k = khoa(tu) if la_chu_viet(tu) else None
            if k is None:
                truoc = None
                continue
            uni[k] += 1
            be_mat[k][tu.lower()] += 1
            if lien and truoc is not None:
                bi[(truoc, k)] += 1
            truoc = k
    return uni, bi, be_mat


class MoHinhBigram:
    """P(w|p) = λ·c(p,w)/c(p) + (1-λ)·P1(w),  P1(w) = (c(w)+1)/(N+V+1).

    Đúng công thức `xacSuat` bên TypeScript — đổi một bên phải đổi bên kia.
    """

    def __init__(self, uni, bi, lam):
        self.uni, self.bi, self.lam = uni, bi, lam
        self.N = sum(uni.values())
        self.V = len(uni)

    def p1(self, w):
        return (self.uni.get(w, 0) + 1) / (self.N + self.V + 1)

    def p2(self, p, w):
        cp = self.uni.get(p, 0)
        bigram = self.bi.get((p, w), 0) / cp if cp else 0.0
        return self.lam * bigram + (1 - self.lam) * self.p1(w)


def perplexity(mh: MoHinhBigram, dong_list: list[str]) -> float:
    tong_log, so = 0.0, 0
    for d in dong_list:
        truoc = None
        for _, _, tu, lien in cac_tu(d):
            k = khoa(tu) if la_chu_viet(tu) else None
            if k is None:
                truoc = None
                continue
            p = mh.p2(truoc, k) if (lien and truoc is not None) else mh.p1(k)
            tong_log += math.log(p)
            so += 1
            truoc = k
    return math.exp(-tong_log / max(so, 1))


# ---------------------------------------------------------------- bơm lỗi OCR

# Nhầm nét hay gặp của OCR (cả Tesseract lẫn VietOCR): chữ dính, chữ hở, nét móc
NHAM_NET = [
    ("rn", "m"), ("m", "rn"), ("n", "u"), ("u", "n"), ("c", "e"), ("e", "c"),
    ("h", "b"), ("b", "h"), ("l", "i"), ("i", "l"), ("t", "f"), ("o", "c"),
    ("cl", "d"), ("d", "cl"), ("n", "h"), ("h", "n"), ("a", "o"), ("o", "a"),
    ("y", "v"), ("v", "y"), ("g", "q"), ("ii", "u"), ("nh", "rh"), ("i", "t"),
]
DOI_MU = {"a": ["ă", "â"], "ă": ["a", "â"], "â": ["a", "ă"], "o": ["ô", "ơ"],
          "ô": ["o", "ơ"], "ơ": ["o", "ô"], "u": ["ư"], "ư": ["u"], "e": ["ê"],
          "ê": ["e"], "d": ["đ"], "đ": ["d"]}


def dat_thanh(goc: str, thanh: int) -> str:
    """Đặt dấu thanh vào gốc không thanh. Chỉ cần đúng ĐỦ để ra chữ đọc được —
    phía kiểm tra so theo khoá nên vị trí dấu không ảnh hưởng nhãn."""
    if thanh == 0:
        return goc
    chu = list(goc)
    vi_tri = [i for i, c in enumerate(chu) if bo_dau(c) in NGUYEN_AM]
    # bỏ 'u' của 'qu' và 'i' của 'gi' khi theo sau còn nguyên âm khác
    if len(vi_tri) > 1 and goc.startswith("qu") and vi_tri[0] == 1:
        vi_tri = vi_tri[1:]
    if len(vi_tri) > 1 and goc.startswith("gi") and vi_tri[0] == 1:
        vi_tri = vi_tri[1:]
    if not vi_tri:
        return goc
    co_mu = [i for i in vi_tri if chu[i] in "ăâêôơư"]
    if co_mu:
        i = co_mu[-1]
    elif len(vi_tri) == 1:
        i = vi_tri[0]
    elif vi_tri[-1] < len(chu) - 1 or len(vi_tri) == 3:
        i = vi_tri[1] if len(vi_tri) == 3 else vi_tri[-1]
    else:
        i = vi_tri[0]
    chu[i] = unicodedata.normalize("NFC", chu[i] + SO_THANH[thanh])
    return "".join(chu)


def giu_hoa_thuong(mau: str, tu: str) -> str:
    if mau.isupper() and len(mau) > 1:
        return tu.upper()
    if mau[:1].isupper():
        return tu[:1].upper() + tu[1:]
    return tu


def bom_loi(tu: str, rng: random.Random):
    """Trả (từ đã hỏng, loại lỗi) hoặc None nếu không làm hỏng được."""
    thap = tu.lower()
    t = tach_thanh(thap)
    if t is None:
        return None
    goc, thanh = t
    loai = rng.choices(["thanh", "mu", "net", "them_bot"], [0.35, 0.25, 0.25, 0.15])[0]
    moi = None
    if loai == "thanh":
        moi = dat_thanh(goc, rng.choice([x for x in range(6) if x != thanh]))
    elif loai == "mu":
        cho = [i for i, c in enumerate(goc) if c in DOI_MU]
        if cho:
            i = rng.choice(cho)
            moi = dat_thanh(goc[:i] + rng.choice(DOI_MU[goc[i]]) + goc[i + 1:], thanh)
    elif loai == "net":
        rng.shuffle(cap := NHAM_NET[:])
        for a, b in cap:
            vt = [m.start() for m in re.finditer(re.escape(a), goc)]
            if vt:
                i = rng.choice(vt)
                moi = dat_thanh(goc[:i] + b + goc[i + len(a):], thanh)
                break
    else:
        if len(goc) >= 2:
            i = rng.randrange(len(goc))
            moi = goc[:i] + goc[i + 1:] if rng.random() < 0.6 else goc[:i] + goc[i] + goc[i:]
            moi = dat_thanh(moi, thanh)
    if not moi or moi == thap or khoa(moi) == khoa(thap):
        return None
    return giu_hoa_thuong(tu, moi), loai


def sinh_tap_co_nhan(dong_list, uni, ty_le, rng):
    """Mỗi dòng → {"dung", "nhieu", "loi": [[đầu, cuối, từ đúng, loại, từ-có-thật?]]}.

    Vị trí lỗi tính trên chuỗi NHIỄU. "từ-có-thật" = từ hỏng tình cờ lại là một âm
    tiết có trong từ điển (lỗi "từ thật", chỉ bắt được nhờ ngữ cảnh).
    """
    ra = []
    for d in dong_list:
        phan, loi, con_tro, do_lech = [], [], 0, 0
        for dau, cuoi, tu, _ in cac_tu(d):
            if len(tu) < 2 or not la_chu_viet(tu) or khoa(tu) not in uni:
                continue
            if rng.random() >= ty_le:
                continue
            kq = bom_loi(tu, rng)
            if kq is None:
                continue
            hong, loai = kq
            phan.append(d[con_tro:dau])
            vt = dau + do_lech
            loi.append([vt, vt + len(hong), tu, loai, khoa(hong) in uni])
            phan.append(hong)
            do_lech += len(hong) - len(tu)
            con_tro = cuoi
        phan.append(d[con_tro:])
        ra.append({"dung": d, "nhieu": "".join(phan), "loi": loi})
    return ra


# ---------------------------------------------------------------- chạy

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--corpus", default=str(GOC / "du_lieu" / "corpus.txt"))
    ap.add_argument("--thu-muc-van-ban", default=str(GOC / "du_lieu" / "ban_go"),
                    help="thư mục .txt, mỗi tệp một văn bản")
    ap.add_argument("--ra-mo-hinh", default=str(DU_AN / "public" / "models" / "chinh-ta-vi.json"))
    ap.add_argument("--ra-du-lieu", default=str(GOC / "du_lieu"))
    ap.add_argument("--ty-le-loi", type=float, default=0.06, help="tỉ lệ từ bị bơm lỗi ở val/test")
    ap.add_argument("--bigram-toi-thieu", type=int, default=2, help="bỏ bigram gặp ít hơn ngần này lần")
    ap.add_argument("--hat-giong", type=int, default=2026)
    a = ap.parse_args()

    rng = random.Random(a.hat_giong)
    van_ban = doc_van_ban(pathlib.Path(a.corpus), pathlib.Path(a.thu_muc_van_ban))
    rng.shuffle(van_ban)
    n = len(van_ban)
    chia = lambda tu, den: [c for vb in van_ban[int(n * tu): int(n * den)] for c in vb]
    train, val, test = chia(0, 0.8), chia(0.8, 0.9), chia(0.9, 1.0)
    print(f"Corpus: {n} văn bản · câu train {len(train)} · val {len(val)} · test {len(test)}")

    uni, bi, be_mat = dem(train)
    # Từ chỉ gặp 1 lần trong 3,5 MB văn bản hành chính phần lớn là lỗi gõ của chính
    # nguồn → bỏ khỏi từ điển, không thì bộ soát coi lỗi là đúng.
    uni = collections.Counter({k: c for k, c in uni.items() if c >= 2})
    bi = collections.Counter({(p, w): c for (p, w), c in bi.items()
                              if c >= a.bigram_toi_thieu and p in uni and w in uni})
    N = sum(uni.values())
    print(f"Từ điển: {len(uni)} âm tiết · {N} lượt · {len(bi)} bigram (≥{a.bigram_toi_thieu} lần)")

    # λ: quét lưới, chọn theo perplexity trên VAL (sạch)
    bang_lam = []
    for lam in [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95]:
        pp = perplexity(MoHinhBigram(uni, bi, lam), val)
        bang_lam.append((lam, pp))
        print(f"  λ={lam:<4} perplexity(val) = {pp:8.2f}")
    lam_tot, pp_val = min(bang_lam, key=lambda x: x[1])
    mh = MoHinhBigram(uni, bi, lam_tot)
    pp_test_uni = perplexity(MoHinhBigram(uni, bi, 0.0), test)
    pp_test = perplexity(mh, test)
    print(f"Chọn λ={lam_tot} · perplexity test: unigram {pp_test_uni:.2f} → bigram {pp_test:.2f}")

    # OOV trên test — bao nhiêu âm tiết đúng mà từ điển không biết (sẽ bị báo nhầm)
    oov = tong = 0
    for d in test:
        for _, _, tu, _ in cac_tu(d):
            if la_chu_viet(tu) and len(tu) >= 2:
                tong += 1
                oov += khoa(tu) not in uni
    print(f"Tỉ lệ từ ngoài từ điển trên test: {oov / tong:.4%}")

    # Ghi mô hình: từ xếp theo tần suất giảm dần, bigram là mảng phẳng [i, j, đếm, ...]
    tu_list = sorted(uni, key=lambda k: -uni[k])
    chi_so = {k: i for i, k in enumerate(tu_list)}
    mo_hinh = {
        "phienBan": 1,
        "moTa": "Mô hình kênh nhiễu soát chính tả OCR tiếng Việt — bigram âm tiết nội suy Jelinek-Mercer",
        "soLuot": N,
        "tu": [[k, be_mat[k].most_common(1)[0][0], uni[k]] for k in tu_list],
        "bigram": [x for (p, w), c in sorted(bi.items(), key=lambda kv: -kv[1])
                   for x in (chi_so[p], chi_so[w], c)],
        "sieuThamSo": {
            "lambda": lam_tot,
            # gamma/theta được scripts/danh-gia-chinh-ta.mjs tinh chỉnh trên val và
            # ghi đè vào đây; giá trị này chỉ là điểm xuất phát
            "gamma": 2.0,
            "theta": 3.0,
            "chiPhiThanh": 0.5,
            "chiPhiMu": 0.5,
            "chiPhiNet": 0.7,
        },
        "danhGiaHuanLuyen": {
            "soCau": {"train": len(train), "val": len(val), "test": len(test)},
            "perplexityVal": [{"lambda": l, "pp": round(p, 3)} for l, p in bang_lam],
            "perplexityTest": {"unigram": round(pp_test_uni, 3), "bigram": round(pp_test, 3)},
            "tyLeNgoaiTuDienTest": round(oov / tong, 6),
        },
    }
    ra = pathlib.Path(a.ra_mo_hinh)
    ra.parent.mkdir(parents=True, exist_ok=True)
    ra.write_text(json.dumps(mo_hinh, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Đã ghi mô hình: {ra} ({ra.stat().st_size / 1024:.0f} KB)")

    # Tập có nhãn: chỉ lấy câu vừa phải để đánh giá nhanh
    thu_muc = pathlib.Path(a.ra_du_lieu)
    for ten, tap in (("val", val), ("test", test)):
        mau = [c for c in tap if len(c) <= 300][:3000]
        nhan = sinh_tap_co_nhan(mau, uni, a.ty_le_loi, random.Random(a.hat_giong + len(ten)))
        duong = thu_muc / f"{ten}_loi_ocr.jsonl"
        with duong.open("w", encoding="utf-8") as f:
            for x in nhan:
                f.write(json.dumps(x, ensure_ascii=False) + "\n")
        so_loi = sum(len(x["loi"]) for x in nhan)
        tu_that = sum(1 for x in nhan for l in x["loi"] if l[4])
        print(f"Tập {ten}: {len(nhan)} câu · {so_loi} lỗi bơm vào ({tu_that} lỗi rơi trúng từ có thật) → {duong}")


if __name__ == "__main__":
    main()
