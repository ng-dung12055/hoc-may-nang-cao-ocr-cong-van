"""Không mất dòng khó, không nhận nhãn khi ảnh nguồn đã đổi."""

import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from soat_nhan_dong import create, import_review
from chuan_bi_ocr_metadata import check_completion


class LineReviewTests(unittest.TestCase):
    def fixture(self, folder):
        root = Path(folder)
        (root / "A").mkdir()
        (root / "A/1.jpg").write_bytes(b"test-crop-1")
        (root / "A/2.jpg").write_bytes(b"test-crop-2")
        (root / "nhan_dong_NHAP.tsv").write_text(
            "anh_dong\tnhan\tco_can_soat\nA/1.jpg\tDòng một\t1\nA/2.jpg\t\t1\n", encoding="utf-8")
        create(root)
        manifest = json.loads((root / "nguon_soat_dong.json").read_text(encoding="utf-8"))
        review = {"schema": "line-review-export-v1", "bundle_sha256": manifest["bundle_sha256"],
                  "reviewer": "Người soát", "records": manifest["records"]}
        return root, review

    def write_review(self, root, review):
        file = root / "review.json"
        file.write_text(json.dumps(review, ensure_ascii=False), encoding="utf-8")
        return file

    def test_khong_duoc_xoa_dong_kho(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, review = self.fixture(tmp)
            review["records"].pop()
            with self.assertRaisesRegex(ValueError, "thêm/bỏ/trùng dòng"):
                import_review(root, self.write_review(root, review), root / "reviewed.tsv")

    def test_nguon_thay_doi_bi_tu_choi(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, review = self.fixture(tmp)
            (root / "A/1.jpg").write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Nguồn đã đổi"):
                import_review(root, self.write_review(root, review), root / "reviewed.tsv")

    def test_nhap_partial_giu_co_va_khong_ghi_de(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, review = self.fixture(tmp)
            review["records"][0]["reviewed"] = True
            out = root / "reviewed.tsv"
            file = self.write_review(root, review)
            import_review(root, file, out)
            self.assertIn("A/2.jpg\t\t1", out.read_text(encoding="utf-8"))
            with self.assertRaisesRegex(ValueError, "Không ghi đè"):
                import_review(root, file, out)

    def test_khong_chay_ocr_metadata_bang_checkpoint_do(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            weight, done = root / "model.pth", root / "done.json"
            self.assertIsNone(check_completion(done, weight))
            weight.write_bytes(b"sample-weight-only")
            done.write_text(json.dumps({"status": "TRAINING_RUNNING", "iters": 10}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "12.000 bước"):
                check_completion(done, weight)


if __name__ == "__main__":
    unittest.main()
