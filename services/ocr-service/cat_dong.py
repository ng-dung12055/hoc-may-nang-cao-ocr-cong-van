"""Chia ảnh dòng quá dài thành các đoạn vừa tỉ lệ mô hình — phần hình học thuần.

Tách khỏi main.py vì đây chỉ là số học trên mảng "lượng mực từng cột": không cần
OpenCV, không cần nạp mô hình, nên kiểm thử được ngay trong CI. Chỗ chọn nhát cắt
từng là nguồn lỗi nặng nhất của khâu nhận dạng (xẻ đôi một từ rồi bộ giải mã bịa
ra từ khác), vậy nên nó xứng đáng có bài kiểm riêng thay vì nằm lẫn trong pipeline.
"""

import math

# Khe giữa hai TỪ rộng bao nhiêu lần chiều cao dòng thì mới đáng tin?
#
# Đo bề rộng 8721 khoảng không-mực nằm trong lòng 292 khung chữ của 7 công văn
# (891px tới 3024px ngang). Phân bố có HAI ĐỈNH rõ rệt, số khoảng theo từng vạch
# 0,05 chiều cao dòng:
#
#   0,00-0,05  3233 ┃ 0,15-0,20   144 ┃ 0,30-0,35  529
#   0,05-0,10  2843 ┃ 0,20-0,25   325 ┃ 0,35-0,40  242
#   0,10-0,15   435 ┃ 0,25-0,30   753 ┃ 0,40-0,45  116
#
# Đỉnh thứ nhất dưới 0,10 là khe giữa hai CHỮ CÁI trong cùng một từ, đỉnh thứ hai
# quanh 0,27 là khe giữa hai TỪ. Vạch 0,15-0,20 chính là đáy trũng giữa hai đỉnh
# (144 khoảng, thấp nhất trong cả dải), nên 0,18 nằm ở chỗ hai nhóm tách nhau —
# không phải con số chọn cho vừa một tệp mẫu. Vì tính theo chiều cao dòng nên
# ngưỡng này không đổi khi ảnh được quét ở độ phân giải khác.
TI_LE_KHE_TU = 0.18

# Mảnh hẹp hơn ngần này lần chiều cao dòng thì không chứa nổi một ký tự nào —
# giữ khoảng an toàn để nhát cắt không tạo ra mảnh vụn.
TI_LE_MANH_TOI_THIEU = 0.25

# Cửa sổ tìm khe quanh điểm chia đều, tính theo bề rộng một mảnh. Rộng quá thì
# các mảnh lệch cỡ nhau và mảnh dài nhất lại vượt trần tỉ lệ; hẹp quá thì không
# tóm được khe giữa hai từ nào. Một mảnh rộng từ nửa trần tới trọn trần tỉ lệ,
# nên ±0,25 bước cho cửa sổ rộng 4 tới 8 lần chiều cao dòng — ở cỡ chữ công văn
# (khoảng hai từ trên mỗi chiều cao dòng) thì luôn có vài khe từ lọt vào.
TI_LE_CUA_SO = 0.25


def phan_vi(mang: list[float], phan_tram: float) -> float:
    """Phân vị tuyến tính, cùng quy ước với numpy.percentile (khỏi cần numpy)."""
    if not mang:
        return 0.0
    sap = sorted(mang)
    vi_tri = (len(sap) - 1) * phan_tram / 100.0
    duoi = math.floor(vi_tri)
    tren = math.ceil(vi_tri)
    if duoi == tren:
        return float(sap[duoi])
    return float(sap[duoi]) * (tren - vi_tri) + float(sap[tren]) * (vi_tri - duoi)


def nguong_khong_muc(profile: list[float], cao_dong: float) -> float:
    """Dưới mức mực này thì coi cột là nền giấy, không phải nét chữ.

    Hai vế: một phần nhỏ chiều cao dòng (bắt nhiễu lấm tấm của bản quét) và một
    phần của mức mực đậm nhất trong chính ảnh dòng đó (tự hiệu chuẩn theo độ đậm
    nét chữ, vì ảnh chụp mờ cho mực nhạt hơn hẳn bản quét sạch).
    """
    return max(0.06 * cao_dong, 0.10 * phan_vi(profile, 90))


def doan_khong_muc(profile: list[float], nguong: float) -> list[tuple[int, int]]:
    """Các dải cột liên tiếp không có mực: [(cột_bắt_đầu, bề_rộng), ...]."""
    doan: list[tuple[int, int]] = []
    dau: int | None = None
    for x, muc in enumerate(profile):
        if muc <= nguong:
            if dau is None:
                dau = x
        elif dau is not None:
            doan.append((dau, x - dau))
            dau = None
    if dau is not None:
        doan.append((dau, len(profile) - dau))
    return doan


def chon_diem_cat(
    khe: list[tuple[int, int]], thap: int, cao: int, cao_dong: float, ly_tuong: int,
) -> int:
    """Cột nên xẻ ảnh dòng, tìm trong cửa sổ [thap, cao).

    VÌ SAO không lấy cột ít mực nhất: ở một dòng cao 22px, khe giữa hai chữ cái
    cũng cho lượng mực bằng 0 y hệt khe giữa hai từ. Lấy cực tiểu thì hàm argmin
    phân định bằng VỊ TRÍ (cột đầu tiên đạt 0) chứ không phải bằng chất lượng khe,
    nên hay rơi vào khe hẹp nằm trong lòng một từ — đo trên 7 công văn thì 52% số
    nhát cắt rơi vào khe hẹp hơn 0,18 chiều cao dòng. Xẻ đôi một từ là kịch bản
    tệ nhất cho bộ giải mã tự hồi quy: nửa từ mồ côi ở đầu mảnh sau bị tiên nghiệm
    ngôn ngữ dựng thành một từ khác hẳn ("...cườn" + "g thực hiện" ⇒ "trong thực
    hiện").

    Cách chọn: ưu tiên các khe ĐỦ RỘNG để là khe giữa hai từ, trong đó lấy khe gần
    điểm chia đều nhất (giữ các mảnh cân cỡ, mảnh nào cũng nằm trong tầm tỉ lệ mô
    hình quen). Không có khe nào đủ rộng thì đành lấy khe rộng nhất — vẫn hơn hẳn
    cực tiểu-đầu-tiên. Cắt vào GIỮA khe còn cho mỗi mảnh sẵn một chút lề nền ở
    mép trong, đúng thứ bộ nhận dạng cần.
    """
    if cao <= thap:
        return ly_tuong
    ung_vien: list[tuple[int, int]] = []
    for x, n in khe:
        trai, phai = max(x, thap), min(x + n, cao)
        if phai > trai:
            ung_vien.append((phai - trai, (trai + phai) // 2))
    if not ung_vien:
        return ly_tuong
    du_rong = [c for c in ung_vien if c[0] >= TI_LE_KHE_TU * cao_dong]
    if du_rong:
        return min(du_rong, key=lambda c: abs(c[1] - ly_tuong))[1]
    return max(ung_vien, key=lambda c: c[0])[1]


def ke_hoach_cat(profile: list[float], cao_dong: float, tran_ti_le: float) -> list[int]:
    """Các mốc cắt [0, x1, ..., bề_rộng] cho một ảnh dòng.

    Chỉ cắt khi ảnh dòng dài quá tầm mô hình: vietocr co mọi ảnh dòng về chiều
    cao cố định rồi kẹp bề rộng, nên dòng quá dài bị bóp ngang, nét chữ nhòe vào
    nhau. Dưới trần thì cắt chỉ chuốc thêm rủi ro nên để nguyên.
    """
    rong = len(profile)
    if cao_dong < 4 or rong <= 0 or rong / cao_dong <= tran_ti_le:
        return [0, rong]

    so_manh = int(math.ceil((rong / cao_dong) / tran_ti_le))
    buoc = rong / so_manh
    manh_toi_thieu = max(1, int(round(TI_LE_MANH_TOI_THIEU * cao_dong)))
    khe = doan_khong_muc(profile, nguong_khong_muc(profile, cao_dong))

    moc = [0]
    for k in range(1, so_manh):
        ly_tuong = int(buoc * k)
        cua_so = max(int(buoc * TI_LE_CUA_SO), manh_toi_thieu)
        thap = max(moc[-1] + manh_toi_thieu, ly_tuong - cua_so)
        cao = min(rong - manh_toi_thieu, ly_tuong + cua_so)
        if cao <= thap:
            # Cửa sổ đã bị các nhát cắt trước ăn hết chỗ: thà để mảnh này dài hơn
            # dự kiến còn hơn sinh ra một mảnh vụn không chứa nổi ký tự nào.
            continue
        # Kẹp điểm chia đều vào trong cửa sổ trước khi truyền xuống, để đường lùi
        # "không tìm được khe nào" cũng không thể trả về mốc lùi ngược lại phía sau.
        moc.append(chon_diem_cat(khe, thap, cao, cao_dong, min(max(ly_tuong, thap), cao - 1)))
    moc.append(rong)
    return moc
