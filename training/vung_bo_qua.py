"""Phân loại khung OCR theo vùng loại trừ mà không bỏ im lặng dòng bị giao cắt."""

import math


def phan_loai_khung(quad: list, kich_thuoc: tuple, cac_vung: list[dict]) -> dict:
    """Nhận tọa độ pixel cùng hướng ảnh và vùng chữ nhật chuẩn hóa [0,1].

    Khung nằm trọn trong vùng bỏ qua có thể loại; khung chỉ giao một phần phải
    soát, không được tự bỏ cả dòng. Bounding box giao cắt là kiểm tra bảo thủ:
    có thể báo cần soát thừa đối với khung nghiêng, không bỏ nhầm dòng được giữ.
    """
    w, h = kich_thuoc
    if not all(math.isfinite(n) and n > 0 for n in (w, h)):
        raise ValueError("Kích thước ảnh không hợp lệ")
    if len(quad) != 4 or any(len(p) != 2 for p in quad):
        raise ValueError("Khung OCR phải có bốn điểm")
    if any(not math.isfinite(n) for p in quad for n in p):
        raise ValueError("Tọa độ khung không hữu hạn")
    x0, x1 = min(p[0] for p in quad) / w, max(p[0] for p in quad) / w
    y0, y1 = min(p[1] for p in quad) / h, max(p[1] for p in quad) / h
    if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1):
        raise ValueError("Khung OCR rỗng hoặc ngoài ảnh")
    trong, giao = [], []
    for vung in cac_vung:
        a, b, c, d = vung["xyxy_chuan_hoa"]
        if not all(math.isfinite(n) for n in (a, b, c, d)) or not (
                0 <= a < c <= 1 and 0 <= b < d <= 1):
            raise ValueError("Vùng loại trừ không hợp lệ")
        if a <= x0 and b <= y0 and x1 <= c and y1 <= d:
            trong.append(vung["id"])
        elif min(x1, c) > max(x0, a) and min(y1, d) > max(y0, b):
            giao.append(vung["id"])
    if trong:
        return {"quyet_dinh": "bo_trong_pham_vi", "vung": trong}
    if giao:
        return {"quyet_dinh": "can_soat_giao_cat", "vung": giao}
    return {"quyet_dinh": "giu", "vung": []}
