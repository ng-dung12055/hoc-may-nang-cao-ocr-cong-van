"""Xuất nhãn trong phạm vi đọc được, lưu nhật ký các phần không thể xác minh."""

import argparse
import hashlib
import json
from pathlib import Path

from kiem_tra_trung_lap import do_trung_lap, nguon_phat_trien
from loai_tru_corpus import BoLocDong


def sha256(tep: Path) -> str:
    return hashlib.sha256(tep.read_bytes()).hexdigest()


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--ban-soat", type=Path, required=True,
                    help="thư mục chứa tien_do_soat.json và bao_cao_nhap.json")
    ts = bo.parse_args()
    nguon = ts.ban_soat / "tien_do_soat.json"
    tien_do = json.loads(nguon.read_text(encoding="utf-8-sig"))
    bao_cao = json.loads((ts.ban_soat / "bao_cao_nhap.json").read_text(encoding="utf-8"))
    if sha256(nguon) != bao_cao["sha256_tien_do"]:
        raise ValueError("Bản soát nguồn đã thay đổi; cần nhập lại")
    if tien_do.get("format") != "ocr-scan-review-v1":
        raise ValueError("Định dạng tiến độ không đúng")

    # Quyết định dựa trên khả năng đọc nguồn trước khi có dự đoán mô hình;
    # không bỏ dòng khó do OCR đọc sai hoặc do khoảng cách edit lớn.
    loai = {
        ("07-2013-TT-BNNPTNT", 1): [
            ("Ngày: [22 tháng 01 năm 2013]", "Ngày nhận trong dấu ĐẾN chưa xác minh; "
             "không dùng ngày ban hành thay cho ngày nhận.")],
        ("30-2026-KH-BCD-PCCC-QNG", 1): [
            ("ĐẾN Số: [371]", "Số viết tay trong dấu nhận chưa đọc chắc từ ảnh hiện có."),
            ("Ngày: [4/3]", "Ngày viết tay trong dấu nhận chưa đọc chắc từ ảnh hiện có.")],
        ("30-2026-KH-BCD-PCCC-QNG", 3): [
            ("[bảo đảm phù hợp với quy định của luật PCCC và CNCH]",
             "Dòng cuối bị cắt một phần; không suy ra chữ không nhìn thấy.")],
        ("CDC-HN-2025-07-02", 2): [
            ("[7]", "Giá trị số lượng túi bị dấu che; chưa xác minh từ nguồn rõ hơn.")],
    }
    ngoac_chu_thich = {
        ("07-2013-TT-BNNPTNT", 3): ["an toàn thực phẩm", "trồng trọt", "trình duyệt"],
        ("33-2025-TTR-THNN", 1): ["Đ/c Hiệp T/M"],
        ("36-2025-CV-VHXH-NN", 1): ["Sương"],
    }
    trang_ra, bien_doi, mien_bo_qua = [], [], []
    da_gap = set()
    for ma, doc in tien_do["docs"].items():
        for p in sorted(doc["pages"], key=lambda p: p["page"]):
            if p.get("reviewed") is not True:
                raise ValueError(f"{ma} trang {p['page']}: chưa xác nhận đã soát")
            key = (ma, p["page"])
            da_gap.add(key)
            text = p["text"]
            for dong, ly_do in loai.get(key, []):
                lines = text.splitlines()
                if lines.count(dong) != 1:
                    raise ValueError(f"{ma} trang {p['page']}: dòng cần loại không khớp duy nhất")
                vi_tri = lines.index(dong)
                lines.pop(vi_tri)
                text = "\n".join(lines)
                muc = {"ma_van_ban": ma, "trang": p["page"], "dong_nguon": dong,
                       "ly_do": ly_do, "thao_tac": "bo_khoi_ban_chu_trong_pham_vi"}
                bien_doi.append(muc)
                mien_bo_qua.append({**muc, "vung_anh": None,
                                    "trang_thai": "CAN_KHOANH_VUNG_TRUOC_KHI_DO",
                                    "phai_bo_khoi_du_doan_tuong_ung": True})
            for chu in ngoac_chu_thich.get(key, []):
                token = f"[{chu}]"
                if text.count(token) != 1:
                    raise ValueError(f"{ma} trang {p['page']}: ngoặc chú thích không khớp duy nhất")
                text = text.replace(token, chu, 1)
                bien_doi.append({"ma_van_ban": ma, "trang": p["page"],
                                 "truoc": token, "sau": chu,
                                 "thao_tac": "go_ngoac_chu_thich_khong_co_trong_anh"})
            if "CHUA_DOC_CHAC" in text:
                raise ValueError(f"{ma} trang {p['page']}: còn ký hiệu chưa đọc chắc")
            trang_ra.append({"ma_van_ban": ma, "trang": p["page"], "text": text})
    if not (set(loai) | set(ngoac_chu_thich)).issubset(da_gap):
        raise ValueError("Thiếu trang đã chỉ định trong quy ước nhãn")
    # Ghi nhận cả vùng đã bị bỏ từ bước soát trước, không tự coi nhãn toàn trang là đủ.
    mien_bo_qua.append({"ma_van_ban": "30-2026-KH-BCD-PCCC-QNG", "trang": 1,
                        "ly_do": "Ghi chú viết tay ở lề đã không có trong bản người dùng; "
                                 "chưa đọc chắc toàn bộ nội dung.",
                        "vung_anh": None, "trang_thai": "CAN_KHOANH_VUNG_TRUOC_KHI_DO",
                        "phai_bo_khoi_du_doan_tuong_ung": True})

    ra = ts.ban_soat / "nhan_theo_pham_vi"
    ra.mkdir(exist_ok=True)
    for ma in tien_do["docs"]:
        thu_muc = ra / ma
        trang_dir = thu_muc / "ban_chuan_trang"
        trang_dir.mkdir(parents=True, exist_ok=True)
        pages = [p for p in trang_ra if p["ma_van_ban"] == ma]
        for p in pages:
            (trang_dir / f"trang_{p['trang']:04d}.txt").write_text(
                p["text"].strip() + "\n", encoding="utf-8")
        (thu_muc / "ban_chuan.txt").write_text(
            "\n".join(p["text"].strip() for p in pages) + "\n", encoding="utf-8")
    pham_vi = {
        "trang_thai": "NHAN_THEO_PHAM_VI_CHUA_DU_DIEU_KIEN_DO_TOAN_TRANG",
        "chi_dao_nguoi_dung": "Phần nào không thấy có thì bỏ qua",
        "dien_giai": "Bỏ phần không thể đọc/xác minh trên ảnh; giữ mọi phần đọc được, "
                     "kể cả dòng khó, bảng và phụ lục. Không đo CER/WER toàn trang bằng "
                     "cách so đầu ra OCR đầy đủ với bản chữ đã cắt bớt.",
        "sha256_tien_do_nguon": sha256(nguon),
        "so_van_ban": len(tien_do["docs"]), "so_trang": len(trang_ra),
        "bien_doi": bien_doi, "mien_bo_qua": mien_bo_qua,
        "pham_vi_can_chot_them": "Bản soát không phiên âm đầy đủ chữ trong con dấu và "
                                "nét ký/ghi chú tay. Cần khoanh vùng tương ứng và xác định "
                                "phạm vi trước khi chấm điểm; không coi đây là toàn bộ chữ của trang.",
        "dieu_kien_truoc_khi_do": [
            "Khoanh vùng bỏ qua trên ảnh, không dựa vào lỗi dự đoán của bất kỳ mô hình nào.",
            "Loại vùng tương ứng ở cả nhãn và dự đoán; áp dụng cùng mặt nạ cho mọi mô hình.",
            "Không bỏ các dòng đọc được chỉ vì mô hình đọc sai hoặc detector bỏ sót.",
            "Báo rõ đánh giá trong phạm vi đọc được, số vùng bỏ qua và giới hạn; "
            "không gọi là độ chính xác OCR toàn trang không loại trừ.",
        ],
        "tep_nhan": [{"duong_dan": str(p.relative_to(ra)), "sha256": sha256(p)}
                      for p in sorted(ra.rglob("*.txt"))],
    }
    (ra / "pham_vi_nhan.json").write_text(
        json.dumps(pham_vi, ensure_ascii=False, indent=2), encoding="utf-8")

    tep_cu = sorted(Path("data/OCR").rglob("*.txt"))
    corpus = Path("training/du_lieu/corpus.txt")
    if not tep_cu or not corpus.is_file():
        raise ValueError("Thiếu dữ liệu đối chiếu trùng lặp")
    nhom = {"data_OCR": BoLocDong(tep_cu), "corpus_tong_hop": BoLocDong([corpus]),
            "nam_van_ban_phat_trien": BoLocDong(nguon_phat_trien(tep_cu))}
    ket_qua = []
    for ma in tien_do["docs"]:
        tep = ra / ma / "ban_chuan.txt"
        doi_chieu = {ten: do_trung_lap(tep, loc) for ten, loc in nhom.items()}
        ket_qua.append({"ma_van_ban": ma, "sha256_ban_chu": sha256(tep),
                        "doi_chieu": doi_chieu,
                        "canh_bao": [ten for ten, k in doi_chieu.items() if k["ti_le_trung"] > 0.05]})
    (ra / "bao_cao_trung_lap.json").write_text(json.dumps({
        "trang_thai": pham_vi["trang_thai"], "nguong_canh_bao": 0.05,
        "phuong_phap": "Dùng lại BoLocDong/do_trung_lap: dòng khớp chính xác hoặc gần "
                       "theo 8-gram sau chuẩn hóa NFKC/casefold; không tự loại văn bản.",
        "nguon": {ten: loc.nguon for ten, loc in nhom.items()}, "van_ban": ket_qua,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    dong = ["# Nhãn theo phạm vi đọc được", "",
            f"Đã xuất {len(tien_do['docs'])} văn bản, {len(trang_ra)} trang.", "",
            "Bản người dùng và PDF nguồn được giữ nguyên. Bản chữ này chưa đủ điều kiện "
            "đo toàn trang khi chưa có mặt nạ loại trừ tương ứng trong dự đoán.", "",
            "## Các phần đã bỏ", ""]
    for m in mien_bo_qua:
        dong.append(f"- {m['ma_van_ban']}, trang {m['trang']}: {m['ly_do']}")
    dong.extend(["", "## Truy vết và bước tiếp theo", "",
                 "- `pham_vi_nhan.json`: nhật ký biến đổi, SHA-256 nhãn và các vùng cần khoanh.",
                 "- `bao_cao_trung_lap.json`: đối chiếu lại bản chữ sau chỉnh phạm vi.",
                 f"- Văn bản có cảnh báo trùng dòng >5%: {sum(bool(k['canh_bao']) for k in ket_qua)}/{len(ket_qua)}.",
                 "- Giữ nguyên mô hình và luật trích xuất. Chưa tính CER/WER hoặc sửa bài báo.",
                 "- Tiếp theo: khoanh vùng bỏ qua, xử lý cảnh báo chồng lấp và cung cấp đúng "
                 "checkpoint lần 2. Nếu thiếu checkpoint thì không tạo số so sánh thay thế.",
                 "", "Lệnh đã chạy:", "", "```powershell",
                 f'python training/ap_dung_pham_vi_nhan.py --ban-soat "{ts.ban_soat.as_posix()}"',
                 "```", ""])
    (ra / "BAO_CAO_PHAM_VI.md").write_text("\n".join(dong), encoding="utf-8")
    print(f"Exported {len(trang_ra)} pages; {len(mien_bo_qua)} ignored entries. Output: {ra}")


if __name__ == "__main__":
    main()
