"""Lọc dòng của tập kiểm tra/phát triển khỏi nguồn tạo corpus tổng hợp."""

import pathlib
import unicodedata
from collections import defaultdict

from chia_tap import KIEM_DINH
from bo_du_lieu_chuan import ma_van_ban, moi_tep_txt


def chuan_hoa_dong(chuoi: str) -> str:
    """Chuẩn hóa để so nội dung, giữ nguyên dấu tiếng Việt."""
    return " ".join(unicodedata.normalize("NFKC", chuoi).casefold().split())


def gram(chuoi: str, n: int = 8) -> set[str]:
    return {chuoi[i:i + n] for i in range(max(0, len(chuoi) - n + 1))}


def tep_loai_tru(cac_duong_dan: list[pathlib.Path]) -> list[pathlib.Path]:
    """Nạp bản chuẩn độc lập và luôn thêm năm văn bản phát triển."""
    tep = []
    for duong_dan in cac_duong_dan:
        if duong_dan.is_file() and duong_dan.suffix.lower() == ".txt":
            tep.append(duong_dan)
        elif duong_dan.is_dir():
            tep.extend(sorted(duong_dan.rglob("ban_chuan.txt")))
            if not any(duong_dan.rglob("ban_chuan.txt")):
                raise ValueError(f"Không có ban_chuan.txt trong {duong_dan}")
        else:
            raise ValueError(f"Không tìm thấy nguồn loại trừ: {duong_dan}")

    txt_goc = moi_tep_txt()
    thieu = []
    for ma in KIEM_DINH:
        # Mã trong chia_tap dùng dấu gạch; ma_van_ban dùng dấu gạch chéo.
        so, nam, loai = ma.split("-", 2)
        can = f"{int(so)}/{nam}/{loai}"
        tim = [p for p in txt_goc if ma_van_ban(p.name) == can]
        if not tim:
            thieu.append(ma)
        else:
            tep.extend(tim)
    if thieu:
        raise ValueError("Thiếu TXT của năm văn bản phát triển: " + ", ".join(thieu))
    return list(dict.fromkeys(p.resolve() for p in tep))


class BoLocDong:
    """Tra cứu trùng khớp chính xác hoặc phủ 8-gram >= 0,8.

    Dùng thêm độ phủ một chiều để bắt một dòng test nằm trong đoạn corpus dài.
    """

    def __init__(self, tep: list[pathlib.Path]):
        self.chinh_xac = set()
        self.dong = []
        self.chi_muc = defaultdict(set)
        self.nguon = [str(p) for p in tep]
        for p in tep:
            for raw in p.read_text(encoding="utf-8-sig", errors="replace").splitlines():
                dong = chuan_hoa_dong(raw)
                if not dong or dong in self.chinh_xac:
                    continue
                self.chinh_xac.add(dong)
                g = gram(dong)
                i = len(self.dong)
                self.dong.append(g)
                for m in g:
                    self.chi_muc[m].add(i)

    def trung(self, raw: str) -> bool:
        dong = chuan_hoa_dong(raw)
        if not dong:
            return False
        if dong in self.chinh_xac:
            return True
        g = gram(dong)
        if len(g) < 8:
            return False
        ung_vien = defaultdict(int)
        for m in g:
            for i in self.chi_muc.get(m, ()):
                ung_vien[i] += 1
        for i, giao in ung_vien.items():
            ref = self.dong[i]
            if len(ref) < 8:
                continue
            if (giao / (len(g) + len(ref) - giao) >= 0.8
                    or giao / min(len(g), len(ref)) >= 0.8):
                return True
        return False

    def loc(self, van_ban: str) -> tuple[str, int]:
        """Giữ ranh giới dòng; trả nội dung sau lọc và số dòng bị loại."""
        giu, loai = [], 0
        for dong in van_ban.splitlines():
            if self.trung(dong):
                loai += 1
            else:
                giu.append(dong)
        return "\n".join(giu), loai
