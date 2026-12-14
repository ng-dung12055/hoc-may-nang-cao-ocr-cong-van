"""Chặn nhập nhãn sai nguồn hoặc tự coi nháp là xác nhận."""

import hashlib
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from soat_metadata import validate_review
from thu_thap_metadata_cong_khai import table, candidates


class ReviewTests(unittest.TestCase):
    def fixture(self, folder):
        source = Path(folder) / "source.pdf"
        source.write_bytes(b"sample-only-not-research-data")
        manifest = {"bundle_sha256": "binding", "source_sha256": {
            str(source): hashlib.sha256(source.read_bytes()).hexdigest()},
            "records": [{"ma_van_ban": "A"}]}
        row = {"ma_van_ban": "A", "reviewed": True, "so_ky_hieu": "1/A",
               "ngay_ban_hanh": "29/02/2024", "co_quan_ban_hanh": "Cơ quan",
               "trich_yeu": "", "loai_van_ban": "", "nguoi_ky": "",
               "muc_suy_giam": 2, "cach_thu_nhan": "scan"}
        review = {"schema": "metadata-review-export-v1", "bundle_sha256": "binding",
                  "reviewer": "Người soát", "records": [row]}
        return source, manifest, review

    def test_thay_nguon_bi_tu_choi(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, manifest, review = self.fixture(tmp)
            source.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Nguồn đã thay đổi"):
                validate_review(review, manifest)

    def test_nhap_chi_ban_da_soat_khong_tu_xac_nhan_nhap(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, manifest, review = self.fixture(tmp)
            review["records"][0]["reviewed"] = False
            with self.assertRaisesRegex(ValueError, "Chưa có bản ghi"):
                validate_review(review, manifest)

    def test_ngay_khong_ton_tai_va_nhom_chua_chon_bi_tu_choi(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, manifest, review = self.fixture(tmp)
            review["records"][0]["ngay_ban_hanh"] = "29/02/2025"
            with self.assertRaises(ValueError):
                validate_review(review, manifest)
            review["records"][0]["ngay_ban_hanh"] = ""
            review["records"][0]["muc_suy_giam"] = None
            with self.assertRaisesRegex(ValueError, "mức suy giảm"):
                validate_review(review, manifest)

    def test_ngay_nhuan_va_truong_vang_mat_hop_le(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, manifest, review = self.fixture(tmp)
            reviewer, rows = validate_review(review, manifest)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["trich_yeu"], "")
            self.assertEqual(reviewer, "Người soát")

    def test_ma_trung_va_bundle_khac_bi_tu_choi(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, manifest, review = self.fixture(tmp)
            review["records"] *= 2
            with self.assertRaisesRegex(ValueError, "Mã lạ hoặc trùng"):
                validate_review(review, manifest)
            review["bundle_sha256"] = "other"
            with self.assertRaisesRegex(ValueError, "khác phiên bản"):
                validate_review(review, manifest)

    def test_chon_pdf_chinh_theo_bang_khong_lay_phu_luc(self):
        raw = '''<table><tr><td>1</td><td><a href="/van-ban/a.html">Trích yếu &amp; nội dung</a></td>
        <td>12/CV</td><td>01/09/2026</td><td><a href="/pl.pdf">Phụ lục.pdf</a>
        <a href="/main.pdf">Văn bản.pdf</a></td></tr></table>'''.encode()
        result = candidates(table(raw), "https://example.gov.vn/van-ban")
        self.assertEqual(result[0]["pdf_url"], "https://example.gov.vn/main.pdf")
        self.assertEqual(result[0]["number"], "12/CV")
        self.assertIn("&", result[0]["title"])


if __name__ == "__main__":
    unittest.main()
