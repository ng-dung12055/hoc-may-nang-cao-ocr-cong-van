"""Kiểm tra các trường hợp dễ làm rò dữ liệu hoặc bỏ mất dòng khó."""

import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import bo_du_lieu_chuan as bo
from chia_tap import KIEM_DINH
from kiem_tra_trung_lap import do_trung_lap, nguon_phat_trien
from loai_tru_corpus import BoLocDong, tep_loai_tru
from tao_nhan_test import tao_hang


class TestDocLap(unittest.TestCase):
    def test_bao_cao_cli_canh_bao_ma_khong_tu_loai(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            ocr = root / "OCR" / "văn bản"
            ocr.mkdir(parents=True)
            dong = "Bản chuẩn dùng để kiểm tra dữ liệu bị lặp trong corpus"
            for ma in KIEM_DINH:
                (ocr / f"{ma}.txt").write_text(dong, encoding="utf-8")
            corpus = root / "corpus.txt"
            corpus.write_text(dong, encoding="utf-8")
            test = root / "test" / "MA_MOI"
            test.mkdir(parents=True)
            (test / "ban_chuan.txt").write_text(dong, encoding="utf-8")
            (test / "anh_1.jpg").write_bytes(b"du-lieu-minh-hoa")
            (test / "thong_tin.json").write_text(json.dumps({
                "ma_van_ban": "MA_MOI", "co_quan_ban_hanh": "Cơ quan A",
                "loai_van_ban": "Công văn", "nguon": "https://example.org/van-ban",
                "muc_suy_giam": 0, "cach_thu_nhan": "ảnh chụp", "ghi_chu": ""},
                ensure_ascii=False), encoding="utf-8")
            ra = root / "bao_cao.json"
            p = subprocess.run([sys.executable,
                str(pathlib.Path(__file__).resolve().parents[1] / "kiem_tra_trung_lap.py"),
                "--test", str(test.parent), "--ocr", str(ocr.parent),
                "--corpus", str(corpus), "--ra", str(ra)],
                capture_output=True, text=True, encoding="utf-8", check=True)
            bao_cao = json.loads(ra.read_text(encoding="utf-8"))
            self.assertIn("CẢNH BÁO", p.stdout)
            self.assertEqual(len(bao_cao["van_ban"][0]["canh_bao"]), 3)
            self.assertTrue((test / "ban_chuan.txt").exists())

    def test_dong_test_nam_trong_doan_corpus_dai_va_loc_duoc(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            dong = "Quyết định phân công trách nhiệm của phòng hành chính"
            corpus = root / "corpus.txt"
            corpus.write_text("Phần dẫn nhập rất dài. " + dong + ". Phần kết thúc rất dài.",
                              encoding="utf-8")
            test = root / "ban_chuan.txt"
            test.write_text(dong, encoding="utf-8")
            loc_corpus = BoLocDong([corpus])
            self.assertEqual(do_trung_lap(test, loc_corpus)["so_dong_trung"], 1)
            loc_test = BoLocDong([test])
            self.assertEqual(loc_test.loc(corpus.read_text(encoding="utf-8"))[1], 1)

    def test_tu_dong_them_du_nam_van_ban_phat_trien(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            ocr = root / "văn bản"
            ocr.mkdir()
            for ma in KIEM_DINH:
                (ocr / f"{ma}.txt").write_text("Nội dung văn bản", encoding="utf-8")
            test = root / "test"
            (test / "doc_moi").mkdir(parents=True)
            (test / "doc_moi" / "ban_chuan.txt").write_text("Dòng riêng", encoding="utf-8")
            cu = bo.GOC
            try:
                bo.GOC = root
                tep = tep_loai_tru([test])
            finally:
                bo.GOC = cu
            self.assertEqual(len(tep), 6)
            self.assertEqual(len(nguon_phat_trien(sorted(ocr.glob("*.txt")))), 5)

    def test_khung_kho_khong_bi_loai_khoi_nhan_dong(self):
        import cv2
        import numpy as np

        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            trang = root / "trang.jpg"
            ok, anh = cv2.imencode(".jpg", np.full((90, 250, 3), 255, np.uint8))
            self.assertTrue(ok)
            trang.write_bytes(anh.tobytes())
            def khung(chu, x):
                return {"text": chu, "line": 0, "x0": x, "quad":
                        [[x, 10], [x + 90, 10], [x + 90, 30], [x, 30]]}
            a, b = khung("Dòng đúng", 5), khung("Dòng OCR sai", 120)
            kq = {"debug": {"kept": [a, b]}}
            nhan = [{"khung": a, "nhan": "Dòng đúng", "lech": 0.0}]
            ra = tao_hang(trang, kq, nhan, root, 1, 0.12)
            self.assertEqual(len(ra), 2)
            self.assertEqual((ra[0]["co_can_soat"], ra[1]["co_can_soat"]), (0, 1))
            self.assertEqual(ra[1]["nhan"], "")

    def test_crop_dung_he_toa_do_sau_xoay(self):
        import cv2
        import numpy as np
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            image = np.full((100, 60, 3), 255, np.uint8)
            image[60:80, 10:30] = [0, 0, 255]
            ok, buf = cv2.imencode(".png", image)
            self.assertTrue(ok)
            page = root / "page.png"
            page.write_bytes(buf.tobytes())
            box = {"text": "Đỏ", "line": 0, "x0": 60,
                   "quad": [[61, 31], [78, 31], [78, 48], [61, 48]]}
            payload = {"rotatedDegrees": 90, "debug": {"kept": [box]}}
            rows = tao_hang(page, payload, [], root, 1, 0)
            crop = cv2.imdecode(np.frombuffer(rows[0]["anh"].read_bytes(), np.uint8), cv2.IMREAD_COLOR)
            self.assertGreater(float(crop[:, :, 2].mean() - crop[:, :, 1].mean()), 180)
            payload["rotatedDegrees"] = 180
            with self.assertRaisesRegex(ValueError, "Góc xoay"):
                tao_hang(page, payload, [], root, 1, 0)


if __name__ == "__main__":
    unittest.main()
