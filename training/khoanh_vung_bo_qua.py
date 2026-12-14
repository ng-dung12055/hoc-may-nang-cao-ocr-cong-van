"""Khoanh vùng đã bỏ trong bản soát, tạo hồ sơ hình học và bản PDF đối chiếu."""

import argparse
import hashlib
import json
from pathlib import Path

import fitz


def sha256(tep: Path) -> str:
    return hashlib.sha256(tep.read_bytes()).hexdigest()


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--nhan", type=Path, required=True)
    bo.add_argument("--goc", type=Path, default=Path("data/test_ung_vien/scan_that"))
    bo.add_argument("--pdf", type=Path, default=Path("output/pdf/vung_bo_qua_ocr.pdf"))
    ts = bo.parse_args()
    pham_vi = json.loads((ts.nhan / "pham_vi_nhan.json").read_text(encoding="utf-8"))
    for tep in pham_vi["tep_nhan"]:
        if sha256(ts.nhan / tep["duong_dan"]) != tep["sha256"]:
            raise ValueError("Nhãn đã đổi sau khi xác định phạm vi")
    # Tọa độ đo trên ảnh soát của các vùng đã được xem, trước mọi dự đoán OCR.
    # Một mục chữ viết tay có hai hình chữ nhật vì không lấy phần thân bài xen giữa.
    toa_do = [
        [[0.157, 0.247, 0.234, 0.269]],
        [[0.770, 0.147, 0.975, 0.169]],
        [[0.834, 0.167, 0.975, 0.186]],
        [[0.165, 0.854, 0.900, 0.880]],
        [[0.809, 0.464, 0.922, 0.580]],
        [[0.025, 0.195, 0.190, 0.350], [0.020, 0.378, 0.160, 0.800]],
    ]
    if len(pham_vi["mien_bo_qua"]) != len(toa_do):
        raise ValueError("Danh sách loại trừ đã đổi; không gán tọa độ theo danh sách cũ")
    can = [("07-2013-TT-BNNPTNT", 1), ("30-2026-KH-BCD-PCCC-QNG", 1),
           ("30-2026-KH-BCD-PCCC-QNG", 1), ("30-2026-KH-BCD-PCCC-QNG", 3),
           ("CDC-HN-2025-07-02", 2), ("30-2026-KH-BCD-PCCC-QNG", 1)]
    cac_vung = []
    for n, (muc, hop, key) in enumerate(zip(pham_vi["mien_bo_qua"], toa_do, can), 1):
        if (muc["ma_van_ban"], muc["trang"]) != key:
            raise ValueError("Thứ tự mục loại trừ đã thay đổi")
        for k, xyxy in enumerate(hop, 1):
            ma, page = key
            anh = ts.goc / "anh_soat" / ma / f"trang_{page:04d}.jpg"
            from PIL import Image
            with Image.open(anh) as im:
                wh = list(im.size)
            vung = {"id": f"V{n:02d}" + (f"_{k}" if len(hop) > 1 else ""),
                    "ma_van_ban": ma, "trang": page,
                    "ly_do": muc["ly_do"], "anh_toa_do": str(anh),
                    "sha256_anh": sha256(anh), "kich_thuoc_pixel": wh,
                    "sha256_pdf": sha256(ts.goc / ma / "ban_quet.pdf"),
                    "xyxy_chuan_hoa": xyxy,
                    "huong_anh": "cùng hướng với ảnh trong soat_tay.html",
                    "nguoi_khoanh": "AI", "xac_nhan_nguoi_thu_hai": False,
                    "can_kiem_tra_giao_cat_voi_chu_giu_lai": True,
                    "phai_ap_dung_cung_quy_tac_cho_moi_mo_hinh": True}
            cac_vung.append(vung)
    ts.nhan.mkdir(parents=True, exist_ok=True)
    ho_so = {"trang_thai": "DA_KHOANH_AI_CHUA_HOAN_TAT_PHAM_VI_TOAN_BO_CON_DAU_NET_KY",
             "sha256_pham_vi_nhan": sha256(ts.nhan / "pham_vi_nhan.json"),
             "he_toa_do": "xyxy chuẩn hóa theo ảnh soát: trái, trên, phải, dưới",
             "canh_bao": "Chỉ định vị những phần đã bỏ trong nhật ký. Chưa bao phủ đầy đủ "
                         "các con dấu/nét ký thiếu trong bản chữ ở các trang khác. Không "
                         "dùng làm bằng chứng nhãn đầy đủ toàn trang. Nếu khung OCR giao "
                         "cả vùng loại trừ và chữ giữ lại, phải soát, không tự bỏ dòng đó.",
             "vung": cac_vung}
    (ts.nhan / "vung_bo_qua.json").write_text(
        json.dumps(ho_so, ensure_ascii=False, indent=2), encoding="utf-8")

    # Đây là PDF minh họa hồ sơ nhãn, không sửa ảnh/PDF dùng làm đầu vào thực nghiệm.
    ts.pdf.parent.mkdir(parents=True, exist_ok=True)
    xem = fitz.open()
    keys = list(dict.fromkeys((v["ma_van_ban"], v["trang"]) for v in cac_vung))
    for ma, n in keys:
        page = xem.new_page(width=660, height=950)
        page.insert_text((24, 26), "OCR annotation scope - excluded regions", fontsize=15)
        page.insert_text((24, 47), f"{ma} / source page {n}", fontsize=10)
        anh = ts.goc / "anh_soat" / ma / f"trang_{n:04d}.jpg"
        with Image.open(anh) as im:
            w, h = im.size
        scale = min(610 / w, 818 / h)
        left = (660 - w * scale) / 2
        box = fitz.Rect(left, 61, left + w * scale, 61 + h * scale)
        page.insert_image(box, filename=str(anh))
        for v in cac_vung:
            if (v["ma_van_ban"], v["trang"]) != (ma, n):
                continue
            a, b, c, d = v["xyxy_chuan_hoa"]
            rect = fitz.Rect(box.x0 + a * box.width, box.y0 + b * box.height,
                             box.x0 + c * box.width, box.y0 + d * box.height)
            page.draw_rect(rect, color=(0.9, 0.12, 0.12), width=1.4)
            page.insert_text((rect.x0, rect.y0 - 3), v["id"], fontsize=8,
                             color=(0.9, 0.12, 0.12))
        page.insert_text((24, 905), "Red boxes: excluded annotation content. Source files are unchanged.", fontsize=9)
        page.insert_text((24, 921), "AI geometry draft. Review any OCR line crossing a box; do not discard it automatically.", fontsize=8)
        page.insert_text((24, 937), "This document is not an OCR result or confirmation of complete page annotation.", fontsize=8)
    xem.save(ts.pdf, deflate=True)
    xem.close()
    print(f"Created {len(cac_vung)} rectangles on {len(keys)} pages: {ts.pdf}")


if __name__ == "__main__":
    main()
