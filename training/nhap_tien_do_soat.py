"""Lưu bản soát của người gán nhãn; chưa tự đóng băng thành tập kiểm tra."""

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from kiem_tra_trung_lap import do_trung_lap, nguon_phat_trien
from loai_tru_corpus import BoLocDong


def dau_van(tep: Path) -> str:
    return hashlib.sha256(tep.read_bytes()).hexdigest()


def kiem_tra(tien_do: dict, goc: Path) -> list[dict]:
    """Kiểm tra toàn bộ đầu vào trước khi ghi bất kỳ bản chữ nào."""
    if tien_do.get("format") != "ocr-scan-review-v1":
        raise ValueError("Định dạng tiến độ không đúng")
    ds = json.loads((goc / "danh_sach_uu_tien.json").read_text(encoding="utf-8"))
    docs = tien_do.get("docs")
    if not isinstance(docs, dict) or set(docs) != {m["ma_van_ban"] for m in ds}:
        raise ValueError("Danh sách văn bản phải khớp danh sách ứng viên")
    ket_qua = []
    for muc in ds:
        ma = muc["ma_van_ban"]
        thu_muc = goc / ma
        nhap = json.loads((thu_muc / "ban_nhap_AI_DOI_CHIEU_CHUA_XAC_NHAN.json")
                         .read_text(encoding="utf-8"))
        nguon = json.loads((thu_muc / "nguon.json").read_text(encoding="utf-8"))
        doc = docs[ma]
        sha = dau_van(thu_muc / "ban_quet.pdf")
        if any(s != sha for s in (doc.get("sha256"), nhap["pdf_sha256"], nguon["sha256"])):
            raise ValueError(f"{ma}: SHA-256 không khớp PDF nguồn")
        trang = doc.get("pages")
        if not isinstance(trang, list) or not all(isinstance(p, dict) for p in trang):
            raise ValueError(f"{ma}: danh sách trang không hợp lệ")
        so = [p.get("page") for p in trang]
        if any(type(n) is not int for n in so) or len(set(so)) != len(so):
            raise ValueError(f"{ma}: số trang không hợp lệ hoặc bị trùng")
        ban_cu = {p["page"]: p["text"] for p in nhap["pages"]}
        if set(so) != set(ban_cu):
            raise ValueError(f"{ma}: thiếu/thừa trang")
        chi_tiet = []
        for p in sorted(trang, key=lambda p: p["page"]):
            n = p["page"]
            if not isinstance(p.get("text"), str) or not p["text"].strip():
                raise ValueError(f"{ma} trang {n}: bản chữ rỗng hoặc không hợp lệ")
            if type(p.get("reviewed")) is not bool:
                raise ValueError(f"{ma} trang {n}: cờ xác nhận không hợp lệ")
            cu = ban_cu[n]
            chi_tiet.append({
                **p,
                "da_sua_so_voi_ban_ai": p["text"] != cu,
                "dau_chua_doc_chac_con_lai": re.findall(r"\[CHUA_DOC_CHAC[^\]]*\]", p["text"]),
                "doan_trong_ngoac_vuong": re.findall(r"\[[^\]\n]*\]", p["text"]),
                "dong_chua_doc_chac_truoc_soat": [s for s in cu.splitlines()
                                                 if "CHUA_DOC_CHAC" in s],
                "ghi_chu_ai_truoc_soat": next(x for x in nhap["pages"]
                                               if x["page"] == n).get("review_notes", []),
            })
        ket_qua.append({**muc, "sha256_pdf": sha, "nguon": nguon, "pages": chi_tiet})
    return ket_qua


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--tien-do", type=Path, required=True)
    bo.add_argument("--goc", type=Path, default=Path("data/test_ung_vien/scan_that"))
    bo.add_argument("--kiem-tra-trung-lap", action="store_true")
    ts = bo.parse_args()
    du_lieu = ts.tien_do.read_bytes()
    sha = hashlib.sha256(du_lieu).hexdigest()
    tien_do = json.loads(du_lieu.decode("utf-8-sig"))
    docs = kiem_tra(tien_do, ts.goc)
    ra = ts.goc / "soat_nguoi" / sha[:12]
    ra.mkdir(parents=True, exist_ok=True)
    # Giữ nguyên từng byte đầu vào; không thay HTML hoặc các kết quả đo cũ.
    (ra / "tien_do_soat.json").write_bytes(du_lieu)
    for doc in docs:
        thu_muc = ra / doc["ma_van_ban"]
        trang_ra = thu_muc / "ban_chuan_trang_CHUA_DONG_BANG"
        trang_ra.mkdir(parents=True, exist_ok=True)
        for p in doc["pages"]:
            (trang_ra / f"trang_{p['page']:04d}.txt").write_text(p["text"], encoding="utf-8")
        (thu_muc / "ban_chuan_nguoi_CHUA_DONG_BANG.txt").write_text(
            "\n".join(p["text"].strip() for p in doc["pages"]) + "\n", encoding="utf-8")
    trang = [p for d in docs for p in d["pages"]]
    bao_cao = {
        "trang_thai": "DA_NHAP_CHO_KIEM_TRA_PHAM_VI_NHAN",
        "ngay_nhap_utc": datetime.now(timezone.utc).isoformat(),
        "tep_nguon": str(ts.tien_do.resolve()), "sha256_tien_do": sha,
        "ngay_luu_trong_tien_do": tien_do.get("saved_at"),
        "so_van_ban": len(docs), "so_trang": len(trang),
        "so_trang_nguoi_danh_dau_da_soat": sum(p["reviewed"] for p in trang),
        "so_trang_da_sua": sum(p["da_sua_so_voi_ban_ai"] for p in trang),
        "so_trang_con_chua_doc_chac": sum(bool(p["dau_chua_doc_chac_con_lai"]) for p in trang),
        "canh_bao": "Cờ đã soát là xác nhận trong file của người dùng, không phải "
                    "chứng nhận độc lập. Giữ nguyên ngoặc vuông và nội dung được cung cấp; "
                    "cần xác nhận nguồn chữ bị che, chữ viết tay/dấu và phạm vi nhãn "
                    "trước khi đóng băng. Chưa dùng để tính CER/WER.",
        "van_ban": docs,
    }
    (ra / "bao_cao_nhap.json").write_text(json.dumps(bao_cao, ensure_ascii=False, indent=2),
                                         encoding="utf-8")
    dong = ["# Bản soát do người dùng cung cấp", "",
            f"- Văn bản: {len(docs)}; trang: {len(trang)}.",
            f"- Trang được đánh dấu đã soát: {bao_cao['so_trang_nguoi_danh_dau_da_soat']}.",
            f"- Trang sửa so với bản AI: {bao_cao['so_trang_da_sua']}.",
            f"- Trang còn CHUA_DOC_CHAC: {bao_cao['so_trang_con_chua_doc_chac']}.", "",
            bao_cao["canh_bao"], "", "## Các đoạn còn ngoặc vuông", ""]
    for doc in docs:
        for p in doc["pages"]:
            if p["doan_trong_ngoac_vuong"]:
                dong.append(f"- {doc['ma_van_ban']} trang {p['page']}: "
                            + "; ".join(p["doan_trong_ngoac_vuong"]))
    (ra / "BAO_CAO_NHAP.md").write_text("\n".join(dong) + "\n", encoding="utf-8")
    print(f"Imported {len(docs)} documents / {len(trang)} pages: {ra}")
    if ts.kiem_tra_trung_lap:
        tep_cu = sorted(Path("data/OCR").rglob("*.txt"))
        corpus = Path("training/du_lieu/corpus.txt")
        if not tep_cu or not corpus.is_file():
            raise ValueError("Thiếu dữ liệu đối chiếu trùng lặp")
        nhom = {"data_OCR": BoLocDong(tep_cu),
                "corpus_tong_hop": BoLocDong([corpus]),
                "nam_van_ban_phat_trien": BoLocDong(nguon_phat_trien(tep_cu))}
        ket_qua = []
        for doc in docs:
            tep = ra / doc["ma_van_ban"] / "ban_chuan_nguoi_CHUA_DONG_BANG.txt"
            doi_chieu = {ten: do_trung_lap(tep, loc) for ten, loc in nhom.items()}
            ket_qua.append({"ma_van_ban": doc["ma_van_ban"], "sha256_ban_chu": dau_van(tep),
                            "doi_chieu": doi_chieu,
                            "canh_bao": [ten for ten, k in doi_chieu.items()
                                         if k["ti_le_trung"] > 0.05]})
            print(doc["ma_van_ban"] + ": " + ", ".join(
                f"{ten}={k['so_dong_trung']}/{k['so_dong']}" for ten, k in doi_chieu.items()))
        (ra / "bao_cao_trung_lap_ban_soat.json").write_text(json.dumps({
            "trang_thai": "BAN_SOAT_NGUOI_CHUA_DONG_BANG_KHONG_PHAI_KET_QUA_OCR",
            "sha256_tien_do": sha, "nguong_canh_bao": 0.05,
            "phuong_phap": "Dùng lại do_trung_lap và BoLocDong: dòng chuẩn hóa NFKC/casefold, "
                           "khớp chính xác hoặc gần theo 8-gram. Ngoặc vuông chưa được gỡ.",
            "nguon": {ten: loc.nguon for ten, loc in nhom.items()},
            "van_ban": ket_qua}, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
