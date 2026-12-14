"""Kiểm tra loại trừ cả mẫu cố định và nhãn sau nắn từ vựng trước train."""

from contextlib import redirect_stdout
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sinh_du_lieu
from loai_tru_corpus import BoLocDong
from tinh_chinh import gop_du_lieu


class TestHuanLuyenSach(unittest.TestCase):
    def test_mau_the_thuc_cung_phai_bi_loai_tru(self):
        font = Path(r"C:\Windows\Fonts\times.ttf")
        if not font.is_file():
            self.skipTest("Kiểm tra ảnh dùng font Windows của pipeline")
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            banned = root / "reserved.txt"
            banned.write_text("Câu tuyệt đối dành riêng cho kiểm tra\n", encoding="utf-8")
            corpus = root / "corpus.txt"
            corpus.write_text("Nội dung để luyện mô hình nhận dạng các ký tự thông thường.\n", encoding="utf-8")
            args = ["sinh_du_lieu.py", "--corpus", str(corpus), "--ra", str(root / "images"),
                    "--so-luong", "20", "--phong", str(font), "--hat-giong", "13", "--loai-tru", str(banned)]
            with patch.object(sys, "argv", args), patch("loai_tru_corpus.tep_loai_tru", return_value=[banned]), \
                 patch.object(sinh_du_lieu, "dong_the_thuc", return_value="Câu tuyệt đối dành riêng cho kiểm tra"), redirect_stdout(io.StringIO()):
                sinh_du_lieu.main()
            rows = (root / "images/nhan.tsv").read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(rows), 20)
            self.assertTrue(all(not BoLocDong([banned]).trung(r.partition("\t")[2]) for r in rows))

    def test_loc_sau_chuyen_ngoac_kep_ve_tu_vung(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            source, output = root / "that", root / "gop"
            source.mkdir()
            source.joinpath("nhan.tsv").write_text('a.jpg\t“nội dung dành riêng”\nb.jpg\tchuỗi huấn luyện khác\n', encoding="utf-8")
            source.joinpath("a.jpg").write_bytes(b"only-copy-fixture-a")
            source.joinpath("b.jpg").write_bytes(b"only-copy-fixture-b")
            banned = root / "reserved.txt"
            banned.write_text('"nội dung dành riêng"\n', encoding="utf-8")
            vocab = '"nội dung dành riêngchuỗhấlyệkác'
            with redirect_stdout(io.StringIO()):
                gop_du_lieu(source, None, output, 1., 0., 1, vocab, BoLocDong([banned]))
            labels = (output / "nhan_huanluyen.txt").read_text(encoding="utf-8")
            self.assertNotIn("a.jpg", labels)
            self.assertIn("b.jpg", labels)


if __name__ == "__main__":
    unittest.main()
