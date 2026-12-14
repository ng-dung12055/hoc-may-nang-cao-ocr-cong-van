"""Kiểm tra mẫu số, dòng thiếu/thừa và bootstrap theo cụm văn bản."""

import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from chi_so_test import bootstrap_van_ban, cer_khong_thu_tu, dem_dong, tong_hop
from danh_gia_test import nap_tap


class TestChiSo(unittest.TestCase):
    def test_dao_thu_tu_khong_phat_cer_khong_thu_tu(self):
        self.assertEqual(cer_khong_thu_tu(["abc", "xyz"], ["xyz", "abc"])["cer"], 0)

    def test_dong_thieu_bi_phat_du(self):
        x = cer_khong_thu_tu(["abc", "xyz"], ["abc"])
        self.assertEqual((x["character_errors"], x["characters"]), (3, 6))

    def test_dong_thua_khong_bi_bo(self):
        x = cer_khong_thu_tu(["abc"], ["abc", "xyz"])
        self.assertEqual((x["character_errors"], x["characters"]), (3, 3))

    def test_unicode_nfc_khong_tao_loi_gia(self):
        self.assertEqual(dem_dong("ấ", "a\u0302\u0301")["character_errors"], 0)

    def test_micro_va_macro_khac_nhau_khi_van_ban_lech_kich_thuoc(self):
        a, b = dem_dong("a"*100, "a"*100), dem_dong("x", "y")
        s = tong_hop([a, b])
        self.assertAlmostEqual(s["micro"]["cer"], 1/101)
        self.assertEqual(s["macro"]["cer"], .5)

    def test_bootstrap_van_ban_giu_seed_va_don_vi(self):
        docs = [dem_dong("abc", "abc"), dem_dong("xyz", "xy")]
        a, b = bootstrap_van_ban(docs), bootstrap_van_ban(docs)
        self.assertEqual(a, b)
        self.assertEqual(a["repetitions"], 1000)
        self.assertLessEqual(a["intervals"]["micro"]["cer"][0], 1/6)
        self.assertGreaterEqual(a["intervals"]["micro"]["cer"][1], 1/6)

    def test_khong_danh_gia_khi_chua_co_tap(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError):
                nap_tap(pathlib.Path(d))

    def test_nhan_rong_khong_thay_bang_mau_so_gia(self):
        with self.assertRaises(ValueError):
            dem_dong(" ", "abc")


if __name__ == "__main__":
    unittest.main()
