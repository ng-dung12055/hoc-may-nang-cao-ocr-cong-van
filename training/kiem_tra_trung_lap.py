"""Kiểm tra chồng lấp dòng của tập kiểm tra độc lập với dữ liệu đã dùng."""

import argparse
import json
import pathlib
import sys
from urllib.parse import urlparse

from chia_tap import KIEM_DINH
from bo_du_lieu_chuan import ma_van_ban
from loai_tru_corpus import BoLocDong, chuan_hoa_dong


def doc_van_ban(thu_muc: pathlib.Path) -> list[tuple[pathlib.Path, dict]]:
    ra = []
    for tep in sorted(thu_muc.glob("*/ban_chuan.txt")):
        thong_tin = tep.parent / "thong_tin.json"
        if not thong_tin.exists():
            raise ValueError(f"Thiếu {thong_tin}")
        meta = json.loads(thong_tin.read_text(encoding="utf-8-sig"))
        if not isinstance(meta, dict):
            raise ValueError(f"{thong_tin}: phải là đối tượng JSON")
        bat_buoc = ("ma_van_ban", "co_quan_ban_hanh", "loai_van_ban", "nguon",
                    "muc_suy_giam", "cach_thu_nhan", "ghi_chu")
        thieu = [k for k in bat_buoc if k not in meta]
        if thieu:
            raise ValueError(f"{thong_tin}: thiếu {', '.join(thieu)}")
        if meta["ma_van_ban"] != tep.parent.name:
            raise ValueError(f"{thong_tin}: ma_van_ban phải khớp tên thư mục")
        if type(meta["muc_suy_giam"]) is not int or meta["muc_suy_giam"] not in range(6):
            raise ValueError(f"{thong_tin}: muc_suy_giam phải từ 0 đến 5")
        if meta["cach_thu_nhan"] not in ("scan", "ảnh chụp"):
            raise ValueError(f"{thong_tin}: cach_thu_nhan phải là scan hoặc ảnh chụp")
        for khoa in ("co_quan_ban_hanh", "loai_van_ban"):
            if not isinstance(meta[khoa], str) or not meta[khoa].strip():
                raise ValueError(f"{thong_tin}: {khoa} không được để trống")
        nguon = urlparse(str(meta["nguon"]))
        if nguon.scheme not in ("http", "https") or not nguon.netloc:
            raise ValueError(f"{thong_tin}: nguon phải là URL của bản chữ chính thức")
        if not (tep.parent / "ban_quet.pdf").is_file() and not any(
                p.suffix.lower() in (".jpg", ".jpeg", ".png")
                for p in tep.parent.glob("anh_*")):
            raise ValueError(f"{tep.parent}: thiếu ban_quet.pdf hoặc anh_*.jpg")
        ra.append((tep, meta))
    return ra


def nguon_phat_trien(tep_goc: list[pathlib.Path]) -> list[pathlib.Path]:
    ra, thieu = [], []
    for ma in KIEM_DINH:
        so, nam, loai = ma.split("-", 2)
        ma_chuan = f"{int(so)}/{nam}/{loai}"
        tim = [p for p in tep_goc if ma_van_ban(p.name) == ma_chuan]
        if tim:
            ra.extend(tim)
        else:
            thieu.append(ma)
    if thieu:
        raise ValueError("Không tìm thấy bản TXT phát triển: " + ", ".join(thieu))
    return ra


def do_trung_lap(tep: pathlib.Path, bo_loc: BoLocDong) -> dict:
    dong = [s for s in tep.read_text(encoding="utf-8-sig").splitlines()
            if chuan_hoa_dong(s)]
    if not dong:
        raise ValueError(f"Bản chuẩn rỗng: {tep}")
    trung = sum(bo_loc.trung(s) for s in dong)
    return {"so_dong": len(dong), "so_dong_trung": trung,
            "ti_le_trung": trung / len(dong)}


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--test", type=pathlib.Path, default=pathlib.Path("data/test_doc_lap"))
    bo.add_argument("--ocr", type=pathlib.Path, default=pathlib.Path("data/OCR"))
    bo.add_argument("--corpus", type=pathlib.Path,
                    default=pathlib.Path("training/du_lieu/corpus.txt"))
    bo.add_argument("--ra", type=pathlib.Path,
                    default=pathlib.Path("data/test_doc_lap/bao_cao_trung_lap.json"))
    bo.add_argument("--nguong", type=float, default=0.05,
                    help="cảnh báo nếu tỉ lệ dòng trùng lớn hơn ngưỡng này")
    ts = bo.parse_args()
    try:
        if not 0 <= ts.nguong <= 1:
            raise ValueError("--nguong phải nằm trong [0, 1]")
        tap = doc_van_ban(ts.test)
        if not tap:
            raise ValueError(f"Chưa có văn bản trong {ts.test}; cần thêm ban_chuan.txt")
        tep_goc = sorted(ts.ocr.rglob("*.txt")) if ts.ocr.is_dir() else []
        if not tep_goc or not ts.corpus.is_file():
            raise ValueError(f"Thiếu dữ liệu đối chiếu: {ts.ocr} hoặc {ts.corpus}")
        dev = nguon_phat_trien(tep_goc)
        # Bộ OCR chứa cả các TXT corpus ngoài 30 cặp scan: kiểm tra tất cả cho chặt.
        nhom = {"data_OCR": BoLocDong(tep_goc),
                "corpus_tong_hop": BoLocDong([ts.corpus]),
                "nam_van_ban_phat_trien": BoLocDong(dev)}
        ket_qua = []
        for tep, meta in tap:
            doi_chieu = {ten: do_trung_lap(tep, loc) for ten, loc in nhom.items()}
            canh_bao = [ten for ten, kq in doi_chieu.items()
                        if kq["ti_le_trung"] > ts.nguong]
            ket_qua.append({"ma_van_ban": meta["ma_van_ban"], "ban_chuan": str(tep),
                            "doi_chieu": doi_chieu, "canh_bao": canh_bao})
            print(f"{meta['ma_van_ban']}: " + ", ".join(
                f"{ten}={kq['so_dong_trung']}/{kq['so_dong']}"
                for ten, kq in doi_chieu.items()) + ("  CẢNH BÁO" if canh_bao else ""))
        bao_cao = {"phuong_phap": "NFKC + casefold + gộp khoảng trắng; dòng khớp "
                    "chính xác, Jaccard 8-gram >= 0.8 hoặc độ phủ 8-gram của "
                    "chuỗi ngắn hơn >= 0.8 (chỉ khi mỗi chuỗi có ít nhất 8 gram)",
                   "nguong_canh_bao": ts.nguong,
                   "nguon": {ten: loc.nguon for ten, loc in nhom.items()},
                   "van_ban": ket_qua}
        ts.ra.parent.mkdir(parents=True, exist_ok=True)
        ts.ra.write_text(json.dumps(bao_cao, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Báo cáo: {ts.ra}")
    except (ValueError, OSError, json.JSONDecodeError) as loi:
        sys.exit(str(loi))


if __name__ == "__main__":
    main()
