"""Kiểm thử chỗ chọn nhát cắt khi xẻ ảnh dòng quá dài.

Đây từng là nguồn lỗi nặng nhất của khâu nhận dạng: nhát cắt rơi vào khe giữa hai
CHỮ CÁI thay vì khe giữa hai TỪ, nửa từ mồ côi ở mảnh sau bị bộ giải mã tự hồi quy
dựng thành một từ khác hẳn. Logic chọn là hình học thuần trên mảng lượng mực nên
kiểm được mà không cần nạp mô hình:

    python services/ocr-service/tests/test_cat_dong.py
"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import cat_dong  # noqa: E402


def dung_profile(rong: int, cao_dong: float, khe: list[tuple[int, int]],
                 muc: float | None = None) -> list[float]:
    """Mảng lượng mực: đầy mực khắp nơi, trừ các khe (vị_trí, bề_rộng) cho trước."""
    if muc is None:
        muc = cao_dong * 0.5  # nét chữ chiếm khoảng nửa chiều cao dòng
    profile = [muc] * rong
    for x, n in khe:
        for i in range(x, min(x + n, rong)):
            profile[i] = 0.0
    return profile


class ChonNhatCat(unittest.TestCase):
    def test_khong_lay_khe_hep_trong_long_mot_tu(self):
        """Ca thật đã gây lỗi: dòng "V/v tăng cường thực hiện công tác".

        Ảnh dòng 315x22 của công văn VPCP. Trong cửa sổ tìm khe có bốn đoạn không
        mực: 1px tại x=130 (giữa "n" và "g" của chữ "cường"), 6px tại x=141 (khe
        giữa hai TỪ), 1px tại x=164, 6px tại x=187. Lấy cực tiểu đầu tiên thì rơi
        vào x=130, chữ "g" mồ côi mở đầu mảnh sau bị đọc thành "trong".
        """
        cao_dong, rong = 22.0, 315
        profile = dung_profile(rong, cao_dong, [(130, 1), (141, 6), (164, 1), (187, 6)])
        moc = cat_dong.ke_hoach_cat(profile, cao_dong, 14.0)

        self.assertEqual(len(moc), 3, "dòng dài gấp 14,3 lần chiều cao phải thành 2 mảnh")
        cat = moc[1]
        self.assertTrue(141 <= cat < 147, f"phải cắt trong khe giữa hai từ [141,147), nhận {cat}")
        self.assertNotEqual(cat, 130, "không được cắt vào khe hẹp trong lòng chữ 'cường'")

    def test_khong_cat_khi_duoi_tran_ti_le(self):
        """Dưới trần thì vietocr không bóp ngang chút nào — cắt chỉ chuốc thêm rủi ro.

        Cũng chính là dòng trên: ở trần suy từ cấu hình mô hình (512-10)/32 = 15,69
        thì tỉ lệ 14,3 nằm dưới trần, đáng lẽ không bao giờ nên bị cắt.
        """
        cao_dong, rong = 22.0, 315
        profile = dung_profile(rong, cao_dong, [(141, 6)])
        self.assertEqual(cat_dong.ke_hoach_cat(profile, cao_dong, (512 - 10) / 32), [0, rong])

    def test_so_manh_du_de_moi_manh_vao_tam_mo_hinh(self):
        """Dòng dài gấp 38 lần chiều cao phải được xẻ đủ nhỏ, không mảnh nào quá trần."""
        cao_dong, tran = 30.0, 15.6875
        rong = int(cao_dong * 38)
        khe = [(x, 8) for x in range(60, rong - 60, 55)]
        moc = cat_dong.ke_hoach_cat(dung_profile(rong, cao_dong, khe), cao_dong, tran)
        self.assertEqual(moc[0], 0)
        self.assertEqual(moc[-1], rong)
        self.assertEqual(moc, sorted(moc), "các mốc cắt phải tăng dần")
        # cửa sổ tìm khe rộng ±0,25 bước nên mảnh dài nhất tối đa 1,5 bước
        buoc = rong / (len(moc) - 1)
        for i in range(len(moc) - 1):
            self.assertLessEqual(moc[i + 1] - moc[i], 1.5 * buoc + 1)

    def test_uu_tien_khe_gan_diem_chia_deu(self):
        """Nhiều khe cùng đủ rộng thì lấy khe gần điểm chia đều nhất.

        Nếu lấy "khe rộng nhất" thuần tuý thì một khe rộng nằm sát mép cửa sổ sẽ
        kéo các mảnh lệch cỡ nhau, mảnh dài nhất lại vượt trần tỉ lệ mô hình.
        """
        cao_dong, rong = 25.0, 600
        # khe 20px ở tận mép cửa sổ, khe 8px ngay cạnh điểm chia đều x=300
        moc = cat_dong.ke_hoach_cat(
            dung_profile(rong, cao_dong, [(228, 20), (298, 8)]), cao_dong, 14.0)
        self.assertTrue(298 <= moc[1] < 306, f"phải lấy khe cân giữa, nhận {moc[1]}")

    def test_khong_co_khe_du_rong_thi_lay_khe_rong_nhat(self):
        """Chữ dính liền nhau: vẫn phải cắt chỗ ít mực nhất chứ không cắt bừa giữa nét."""
        cao_dong, rong = 25.0, 600
        moc = cat_dong.ke_hoach_cat(
            dung_profile(rong, cao_dong, [(250, 1), (310, 3)]), cao_dong, 14.0)
        self.assertTrue(310 <= moc[1] < 313, f"phải lấy khe 3px rộng nhất, nhận {moc[1]}")

    def test_khong_co_khe_nao_thi_chia_deu(self):
        """Vệt mực liền mạch (bảng biểu, gạch chân): lùi về điểm chia đều, không sập."""
        cao_dong, rong = 25.0, 600
        moc = cat_dong.ke_hoach_cat(dung_profile(rong, cao_dong, []), cao_dong, 14.0)
        self.assertEqual(len(moc), 3)
        self.assertTrue(abs(moc[1] - 300) <= 1, f"phải chia đều quanh x=300, nhận {moc[1]}")

    def test_nguong_khe_tu_ti_le_theo_co_chu_khong_phai_pixel_cung(self):
        """Cùng một bố cục chữ, quét ở độ phân giải gấp đôi phải cho nhát cắt gấp đôi.

        Bộ mẫu có ảnh từ 891px tới 3024px ngang; ngưỡng nào tính bằng pixel cứng
        sẽ đúng ở cỡ này và sai ở cỡ kia. Bài kiểm này chốt lại điều đó.
        """
        cao_dong, rong, khe = 25.0, 600, [(250, 2), (296, 7)]
        nho = cat_dong.ke_hoach_cat(dung_profile(rong, cao_dong, khe), cao_dong, 14.0)
        lon = cat_dong.ke_hoach_cat(
            dung_profile(rong * 2, cao_dong * 2, [(x * 2, n * 2) for x, n in khe]),
            cao_dong * 2, 14.0)
        self.assertEqual(len(nho), len(lon))
        self.assertAlmostEqual(nho[1] * 2, lon[1], delta=2)
        # ở cỡ nhỏ khe 2px là khe giữa hai chữ cái (0,10h) còn 7px là khe giữa hai
        # từ (0,35h) — cả hai cỡ đều phải chọn khe thứ hai
        self.assertTrue(296 <= nho[1] < 303, f"cỡ nhỏ chọn sai: {nho[1]}")
        self.assertTrue(592 <= lon[1] < 606, f"cỡ lớn chọn sai: {lon[1]}")

    def test_nguong_khong_muc_chiu_duoc_nhieu_lam_tam(self):
        """Bản quét lấm tấm: vài pixel mực trong khe không được làm mất khe đó."""
        cao_dong, rong = 25.0, 600
        profile = dung_profile(rong, cao_dong, [(296, 7)])
        profile[299] = 1.0  # một chấm nhiễu giữa khe
        moc = cat_dong.ke_hoach_cat(profile, cao_dong, 14.0)
        self.assertTrue(296 <= moc[1] < 303, f"nhiễu 1px không được xé đôi khe: {moc[1]}")

    def test_bat_duoc_ca_khe_cham_hai_mep(self):
        """Khe chạm mép mảng cũng phải được ghi nhận, không rơi mất ở vòng quét."""
        doan = cat_dong.doan_khong_muc([0.0, 0.0, 5.0, 5.0, 0.0, 0.0, 0.0], 0.0)
        self.assertEqual(doan, [(0, 2), (4, 3)])


if __name__ == "__main__":
    unittest.main(verbosity=2)
