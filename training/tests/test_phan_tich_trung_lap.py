"""Kiểm tra truy nguồn không thay phép so trùng của pipeline hiện có."""

from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from phan_tich_trung_lap import TruyNguonDong, goi_y_nhom, them_doan_lien_tiep


class TestTruyNguon(unittest.TestCase):
    def test_dong_ngan_chi_khop_chinh_xac(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "nguon.txt"
            p.write_text("1\nĐiều 1.\nabc def ghi jkl mno pqr\n", encoding="utf-8")
            loc = TruyNguonDong([p])
            for text in ("1", "Điều 1.", "2", "abc def ghi jkl mno", "ABC DEF GHI JKL MNO PQR", "khác hoàn toàn"):
                self.assertEqual(bool(loc.tim(text)), loc.trung(text))
            self.assertEqual(loc.tim("1")[0]["vi_tri"][0]["dong"], 1)
            self.assertEqual(loc.tim("2"), [])

    def test_giu_moi_nguon_khi_dong_lap(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = Path(d) / "a.txt", Path(d) / "b.txt"
            a.write_text("Cộng hòa xã hội chủ nghĩa Việt Nam\n", encoding="utf-8")
            b.write_text("\nCỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\n", encoding="utf-8")
            loc = TruyNguonDong([a, b])
            hit = loc.tim("Cộng hòa xã hội chủ nghĩa Việt Nam")[0]
            self.assertEqual([x["dong"] for x in hit["vi_tri"]], [1, 2])
            self.assertEqual(len(loc.dong), 1)

    def test_chuoi_ngan_nam_trong_doan_dai_van_truy_nguon(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "nguon.txt"
            p.write_text("Phần đầu. Nội dung văn bản cần kiểm tra độc lập. Phần cuối rất dài và khác.\n", encoding="utf-8")
            loc = TruyNguonDong([p])
            hit = loc.tim("Nội dung văn bản cần kiểm tra độc lập.")[0]
            self.assertLess(hit["jaccard"], 0.8)
            self.assertEqual(hit["phu_test"], 1.0)
            self.assertEqual(hit["kieu"], "gan_8gram")
            self.assertTrue(loc.trung("Nội dung văn bản cần kiểm tra độc lập."))

    def test_goi_y_khong_thay_khop(self):
        self.assertEqual(goi_y_nhom("Căn cứ Nghị định số 123/2024/NĐ-CP"), "dau_hieu_vien_dan_phap_luat")
        self.assertEqual(goi_y_nhom("Đây là một đoạn nội dung dài cần rà soát bằng nguồn gốc."), "noi_dung_can_ra_soat")

    def test_do_phu_gram_khong_dong_nghia_lien_tiep(self):
        query = "abcdefghij klmnopqrst"
        hit = {"chu_chuan_hoa": "abcdefghij XXXXX klmnopqrst"}
        result = them_doan_lien_tiep(query, hit)
        self.assertFalse(result["test_nam_nguyen_trong_nguon"])
        self.assertLess(result["doan_lien_tiep_dai_nhat"]["ti_le_ky_tu_test"], 1)
        exact = them_doan_lien_tiep(query, {"chu_chuan_hoa": "prefix " + query + " suffix"})
        self.assertTrue(exact["test_nam_nguyen_trong_nguon"])
        self.assertEqual(exact["doan_lien_tiep_dai_nhat"]["ti_le_ky_tu_test"], 1)


if __name__ == "__main__":
    unittest.main()
