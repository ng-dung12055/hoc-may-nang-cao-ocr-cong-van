"""Không cho mặt nạ bỏ qua làm biến mất lỗi OCR ở phần chữ còn được giữ."""

import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from vung_bo_qua import phan_loai_khung


class TestVungBoQua(unittest.TestCase):
    def setUp(self):
        self.vung = [{"id": "A", "xyxy_chuan_hoa": [0.2, 0.2, 0.4, 0.4]}]

    def test_khung_ngoai_vung_duoc_giu(self):
        self.assertEqual(phan_loai_khung([[0, 0], [10, 0], [10, 10], [0, 10]],
                                        (100, 100), self.vung)["quyet_dinh"], "giu")

    def test_chi_khung_nam_tron_moi_duoc_bo(self):
        self.assertEqual(phan_loai_khung([[22, 22], [38, 22], [38, 38], [22, 38]],
                                        (100, 100), self.vung)["quyet_dinh"], "bo_trong_pham_vi")

    def test_khung_keo_qua_chu_giu_lai_phai_soat(self):
        self.assertEqual(phan_loai_khung([[10, 25], [35, 25], [35, 35], [10, 35]],
                                        (100, 100), self.vung)["quyet_dinh"], "can_soat_giao_cat")

    def test_cham_bien_khong_lam_mat_dong(self):
        self.assertEqual(phan_loai_khung([[0, 20], [20, 20], [20, 30], [0, 30]],
                                        (100, 100), self.vung)["quyet_dinh"], "giu")

    def test_ti_le_kich_thuoc_anh_khong_doi_quyet_dinh(self):
        q = [[220, 220], [380, 220], [380, 380], [220, 380]]
        self.assertEqual(phan_loai_khung(q, (1000, 1000), self.vung)["quyet_dinh"],
                         "bo_trong_pham_vi")

    def test_khong_co_vung_thi_giu_khung(self):
        self.assertEqual(phan_loai_khung([[10, 10], [30, 10], [30, 30], [10, 30]],
                                        (100, 100), [])["quyet_dinh"], "giu")

    def test_khung_rong_bi_tu_choi(self):
        with self.assertRaises(ValueError):
            phan_loai_khung([[10, 10]] * 4, (100, 100), self.vung)

    def test_vung_sai_bi_tu_choi(self):
        with self.assertRaises(ValueError):
            phan_loai_khung([[10, 10], [30, 10], [30, 30], [10, 30]], (100, 100),
                            [{"id": "sai", "xyxy_chuan_hoa": [0.8, 0.8, 0.2, 0.2]}])


if __name__ == "__main__":
    unittest.main()
