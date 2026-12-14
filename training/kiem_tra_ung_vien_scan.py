"""Sàng lọc trùng lặp sơ bộ trên OCR nháp của các bản quét ứng viên."""

import argparse
import hashlib
import json
from pathlib import Path

from kiem_tra_trung_lap import nguon_phat_trien
from loai_tru_corpus import BoLocDong, chuan_hoa_dong


def sha256(tep: Path) -> str:
    """Tính dấu vân tay của đúng tệp PDF trên đĩa."""
    return hashlib.sha256(tep.read_bytes()).hexdigest()


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--thu-muc", type=Path,
                    default=Path("data/test_ung_vien/scan_that"))
    bo.add_argument("--ocr-cu", type=Path, default=Path("data/OCR"))
    bo.add_argument("--corpus", type=Path,
                    default=Path("training/du_lieu/corpus.txt"))
    bo.add_argument("--nguong", type=float, default=0.05)
    ts = bo.parse_args()
    if not 0 <= ts.nguong <= 1:
        bo.error("--nguong phải nằm trong [0, 1]")

    danh_sach = json.loads((ts.thu_muc / "danh_sach_uu_tien.json")
                           .read_text(encoding="utf-8"))
    tep_cu = sorted(ts.ocr_cu.rglob("*.txt"))
    if not tep_cu or not ts.corpus.is_file():
        bo.error("Thiếu data/OCR/*.txt hoặc corpus tổng hợp")
    nhom = {
        "data_OCR": BoLocDong(tep_cu),
        "corpus_tong_hop": BoLocDong([ts.corpus]),
        "nam_van_ban_phat_trien": BoLocDong(nguon_phat_trien(tep_cu)),
    }
    sha_cu = {sha256(p) for p in ts.ocr_cu.rglob("*.pdf")}
    ket_qua = []
    for muc in danh_sach:
        ma = muc["ma_van_ban"]
        thu_muc = ts.thu_muc / ma
        pdf = thu_muc / "ban_quet.pdf"
        nguon = json.loads((thu_muc / "nguon.json").read_text(encoding="utf-8"))
        ban_nhap = thu_muc / "ban_nhap_da_xoay_CHUA_SOAT.json"
        if not ban_nhap.exists():
            ban_nhap = thu_muc / "ban_nhap_tesseract_CHUA_SOAT.json"
        nhap = json.loads(ban_nhap.read_text(encoding="utf-8"))
        dau_van = sha256(pdf)
        if nhap["pdf_sha256"] != dau_van or nguon["sha256"] != dau_van:
            raise ValueError(f"{ma}: SHA-256 không khớp PDF nguồn")
        if not nhap["pages"]:
            raise ValueError(f"{ma}: OCR nháp rỗng")
        dong = [(trang["page"], s.strip()) for trang in nhap["pages"]
                for s in trang["text"].splitlines() if chuan_hoa_dong(s)]
        doi_chieu = {}
        for ten, bo_loc in nhom.items():
            # Giữ từng dòng trùng để người soát phân biệt câu mẫu và nội dung riêng.
            khop = [{"trang": so_trang, "dong_ocr_nhap": s,
                     "kieu_khop": "chinh_xac" if chuan_hoa_dong(s)
                     in bo_loc.chinh_xac else "gan_dung_8gram"}
                    for so_trang, s in dong if bo_loc.trung(s)]
            doi_chieu[ten] = {"so_dong": len(dong), "so_dong_trung": len(khop),
                              "ti_le_trung": len(khop) / len(dong) if dong else None,
                              "dong_trung_de_soat": khop}
        canh_bao = [ten for ten, kq in doi_chieu.items()
                    if kq["ti_le_trung"] is not None
                    and kq["ti_le_trung"] > ts.nguong]
        ket_qua.append({
            **muc,
            "nguon_pdf": nguon["pdf_url"],
            "sha256": dau_van,
            "trung_sha256_pdf_cu": dau_van in sha_cu,
            "so_trang": len(nhap["pages"]),
            "ban_ocr_nhap": str(ban_nhap),
            "so_dong_ocr_nhap": len(dong),
            "doi_chieu_so_bo": doi_chieu,
            "canh_bao": canh_bao,
        })
        print(f"{ma}: {len(nhap['pages'])} trang; "
              + ", ".join(f"{ten} {kq['so_dong_trung']}/{len(dong)}"
                          for ten, kq in doi_chieu.items())
              + (" CẢNH BÁO" if canh_bao else ""))

    bao_cao = {
        "trang_thai": "SO_BO_TU_OCR_NHAP_CHUA_SOAT_KHONG_PHAI_TAP_TEST",
        "canh_bao_phuong_phap": "OCR nháp có lỗi nên tỷ lệ trùng có thể bị đánh giá thấp; "
                              "dòng thể thức/pháp lý chung có thể tạo dương tính giả. "
                              "Phải chạy lại kiem_tra_trung_lap.py trên ban_chuan.txt đã soát.",
        "nguong_canh_bao": ts.nguong,
        "phuong_phap": "Cùng BoLocDong với kiem_tra_trung_lap.py: NFKC, "
                        "casefold, dòng khớp chính xác hoặc gần theo 8-gram.",
        "so_pdf_cu_da_kiem_sha256": len(sha_cu),
        "van_ban": ket_qua,
    }
    ra = ts.thu_muc / "bao_cao_trung_lap_so_bo.json"
    ra.write_text(json.dumps(bao_cao, ensure_ascii=False, indent=2),
                  encoding="utf-8")
    print(f"Báo cáo: {ra}")


if __name__ == "__main__":
    main()
