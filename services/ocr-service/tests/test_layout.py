"""Kiểm thử bộ phân vùng khối thể thức công văn.

Chạy trên TOẠ ĐỘ THẬT của 7 công văn khác nhau (bản quét 891px tới ảnh chụp điện
thoại 3024px), giữ nguyên cả lỗi nhận dạng để bài kiểm bám đúng thực tế.

Chỉ dùng thư viện chuẩn nên chạy được trong CI mà không cần nạp mô hình:
    python services/ocr-service/tests/test_layout.py
"""
import json
import math
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import layout  # noqa: E402

THU_MUC = pathlib.Path(__file__).parent / "fixtures"


def nap(ten: str) -> list[layout.Hop]:
    du_lieu = json.loads((THU_MUC / ten).read_text(encoding="utf-8"))
    return [
        layout.Hop(
            x0=b["x0"], y0=b["y0"], x1=b["x1"], y1=b["y1"],
            cao=b["cropH"], rong=b["cropW"], chi_so=i,
            text=b.get("text", ""), prob=b.get("prob"),
        )
        for i, b in enumerate(du_lieu["boxes"])
    ]


def vai_tro(kq: layout.KetQua, ten_vai_tro: str) -> str:
    return " ".join(
        h.text for khoi in kq.khois if khoi.vai_tro == ten_vai_tro for h in khoi.hops
    )


def dung_json(kq: layout.KetQua, hops: list[layout.Hop]) -> dict:
    """Gọi sang_json với khổ trang đo từ chính khung chữ.

    page_w/page_h chỉ được chép thẳng vào metadata nên không đụng tới phép sắp
    hay toạ độ chuẩn hoá; lấy biên phải/dưới của vùng chữ để khỏi bịa khổ trang
    (mẫu chỉ lưu pageWidth, không lưu pageHeight).
    """
    return layout.sang_json(
        kq, math.ceil(max(h.x1 for h in hops)), math.ceil(max(h.y1 for h in hops))
    )


def khung(x0, y0, x1, y1, text, chi_so):
    """Một khung chữ. `cao`/`rong` là kích thước của CHÍNH khung (cropH/cropW trong
    fixture thật), không phải khổ trang — đặt nhầm thì phép gom hàng coi cả trang là
    một hàng và mọi khẳng định phía sau đo nhầm thứ khác."""
    return layout.Hop(x0=x0, y0=y0, x1=x1, y1=y1, cao=y1 - y0, rong=x1 - x0,
                      chi_so=chi_so, text=text, prob=0.95)


class TrangRuotHaiCot(unittest.TestCase):
    """Trang KHÔNG có dải thân bài — trang tiếp, trang cuối phần thân, phụ lục.

    Đây là loại trang hay có khối "Nơi nhận" bên trái nằm ngang hàng với khối ký bên
    phải. Trước đây cả trang rơi vào MỘT khối "khac" duy nhất giữ nguyên trình tự
    vật lý, nên bản dựng cài răng lược hai cột vào nhau:

        Nơi nhận: KT. BỘ TRƯỞNG - Ban Bí thư Trung ương Đảng; THỨ TRƯỞNG - Thủ tướng...

    Đo trên trang thật (Thông tư 09/2023/TT-BLĐTBXH trang 2, nhiễu mức 5): xếp lại
    theo trình tự đọc bỏ được 76 trong 493 lỗi ký tự của trang.

    Các bài dưới đây khẳng định CẤU TRÚC KHỐI chứ không phải thứ tự chữ đã dựng.
    Bản đầu tiên khẳng định thứ tự chữ và xanh cả trên mã cũ — vì phép gom hàng
    trên toạ độ dựng sẵn đã tự xếp đúng, nên bài kiểm canh một cái chốt đã long.
    """

    def _trang(self):
        """Thân bài toàn dòng ở trên, rồi Nơi nhận (trái) cạnh khối ký (phải)."""
        hops, i = [], 0
        # Hai hàng thân bài trải hết bề ngang. Chỉ 2 hàng nên KHÔNG đạt ngưỡng
        # T_THAN_MIN_HANG, đúng tình huống trang ruột không nhận ra dải thân bài.
        for y in (60, 100):
            hops.append(khung(60, y, 840, y + 24, f"than bai dong {y}", i)); i += 1
        ky_theo_hang = {400: "khoi ky 0", 490: "khoi ky 1", 550: "khoi ky 2"}
        for k, y in enumerate(range(400, 640, 30)):
            hops.append(khung(60, y, 400, y + 22, f"noi nhan {k}", i)); i += 1
            if y in ky_theo_hang:
                hops.append(khung(600, y, 830, y + 22, ky_theo_hang[y], i)); i += 1
        return hops

    def test_tach_thanh_khoi_trai_va_khoi_phai(self):
        """Hai cột phải nằm ở HAI khối riêng, trái đứng trước phải."""
        khois = layout.phan_vung(self._trang()).khois
        cot = [k.cot for k in khois]
        self.assertIn("trai", cot, f"không tách được cột trái: {cot}")
        self.assertIn("phai", cot, f"không tách được cột phải: {cot}")
        self.assertLess(cot.index("trai"), cot.index("phai"))

    def test_khoi_trai_chi_chua_noi_nhan_khoi_phai_chi_chua_khoi_ky(self):
        khois = layout.phan_vung(self._trang()).khois
        trai = next(k for k in khois if k.cot == "trai")
        phai = next(k for k in khois if k.cot == "phai")
        self.assertTrue(all(h.text.startswith("noi nhan") for h in trai.hops),
                        [h.text for h in trai.hops])
        self.assertTrue(all(h.text.startswith("khoi ky") for h in phai.hops),
                        [h.text for h in phai.hops])

    def test_than_bai_van_dung_truoc_hai_cot(self):
        """Cắt cột không được kéo hàng ngắn của thân bài lên trước.

        Chiều hỏng này thật: bản sửa đầu tiên cắt cột trên CẢ dải, nên đầu mục
        "Điều 2. Đối tượng áp dụng" kết thúc trước chỗ cắt bị xếp vào cột trái và
        nhảy lên trên toàn bộ phần thân — đổi một lỗi lấy một lỗi khác.
        """
        khois = layout.phan_vung(self._trang()).khois
        chu = [h.text for k in khois for h in k.hops]
        cuoi_than = max(i for i, t in enumerate(chu) if t.startswith("than bai"))
        dau_cot = min(i for i, t in enumerate(chu) if t.startswith(("noi nhan", "khoi ky")))
        self.assertLess(cuoi_than, dau_cot)

    def test_khong_mat_chu_nao(self):
        hops = self._trang()
        chu = [h.text for k in layout.phan_vung(hops).khois for h in k.hops]
        self.assertEqual(sorted(chu), sorted(h.text for h in hops))

    def test_mot_cot_thi_khong_tach(self):
        """Trang một cột thuần: không được bịa ra hai cột từ khoảng trắng ngẫu nhiên."""
        hops = [khung(60, y, 840, y + 24, f"dong {y}", i) for i, y in enumerate(range(60, 600, 40))]
        khois = layout.phan_vung(hops).khois
        self.assertNotIn("trai", [k.cot for k in khois])
        self.assertEqual([h.text for k in khois for h in k.hops], [h.text for h in hops])


class PhanVungTheoHinhHoc(unittest.TestCase):
    def test_ubck_anh_chup_dien_thoai(self):
        """Ảnh chụp điện thoại 3024px, có bóng đổ và con dấu đỏ đè lên khu chữ ký."""
        kq = layout.phan_vung(nap("srf-cv-chap-thuan-ubcknn.json"))
        self.assertTrue(kq.day_du, kq.ly_do)
        self.assertEqual(vai_tro(kq, "coQuanChuQuan"), "BỘ TÀI CHÍNH")
        self.assertEqual(vai_tro(kq, "coQuanBanHanh"), "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC")
        self.assertIn("CỘNG HOÀ", vai_tro(kq, "quocHieu"))
        self.assertIn("Độc lập", vai_tro(kq, "tieuNgu"))
        self.assertEqual(vai_tro(kq, "soKyHieu"), "Số: 2653/UBCK-QLCB")
        self.assertIn("ngày 12 tháng 5 năm 2017", vai_tro(kq, "diaDanhNgayThang"))
        self.assertIn("Kính gửi", vai_tro(kq, "kinhGui"))

    def test_khong_doc_chu_nen_khong_so_loi_ocr(self):
        """Vai trò vẫn đúng dù OCR đọc trượt chính những chuỗi mốc.

        Đây là lý do tồn tại của cả module: cách dò theo mốc chữ sập hoàn toàn
        trên hai tệp này vì OCR trả về "CỘNG HÒA XÃ HAi HỘI" và "HỌC VIỆN NÔI ÔNG
        NGHIỆP", còn phân vùng theo toạ độ thì không quan tâm chữ đọc ra sao.
        """
        kq = layout.phan_vung(nap("2021_01_25_so_139_nop-bao-cao-kq-cong-tac.json"))
        self.assertTrue(kq.day_du, kq.ly_do)
        self.assertIn("HAi", vai_tro(kq, "quocHieu"))          # OCR sai, vẫn đúng vai trò
        self.assertIn("NÔI", vai_tro(kq, "coQuanBanHanh"))     # OCR sai, vẫn đúng vai trò
        self.assertEqual(vai_tro(kq, "coQuanChuQuan"), "BỘ NÔNG NGHIỆP VÀ PTNT")
        self.assertIn("139", vai_tro(kq, "soKyHieu"))

    def test_danh_sach_kinh_gui_thut_vao_khong_chan_ranh(self):
        """Danh sách nơi gửi thụt vào giữa trang phải bị tách khỏi khối thể thức.

        Để lẫn thì nó nằm vắt ngang cửa sổ tìm rãnh và che mất rãnh giữa hai cột,
        kéo sập cả phần đầu văn bản.
        """
        kq = layout.phan_vung(nap("cong-van-yeu-cau-xu-.json"))
        self.assertTrue(kq.day_du, kq.ly_do)
        self.assertIn("Kính gửi", vai_tro(kq, "kinhGui"))
        self.assertTrue(vai_tro(kq, "quocHieu"))

    def test_van_ban_khong_theo_the_thuc_thi_lui_an_toan(self):
        """Thông báo có tiêu đề căn giữa không phải thể thức hai cột.

        Bắt buộc phải tự nhận là chưa chắc chắn để giao diện lùi về cách cũ, chứ
        không được vẽ ra một công văn thiếu quốc hiệu.
        """
        kq = layout.phan_vung(nap("cong-van.json"))
        self.assertFalse(kq.day_du)
        self.assertTrue(kq.ly_do)

    def test_moi_tep_deu_giu_du_chu(self):
        """Không tệp nào được làm rơi mất khung chữ khi phân vùng."""
        for duong_dan in sorted(THU_MUC.glob("*.json")):
            with self.subTest(tep=duong_dan.name):
                hops = nap(duong_dan.name)
                kq = layout.phan_vung(hops)
                trong_khoi = {id(h) for khoi in kq.khois for h in khoi.hops}
                self.assertEqual(len(trong_khoi), len(hops),
                                 f"{len(hops) - len(trong_khoi)} khung bị rơi khỏi mọi khối")

    def test_bat_bien_khi_phong_to_va_doi_cho(self):
        """Phóng to 3,15 lần rồi dời 500px không được đổi vai trò khung nào —
        chứng minh không còn ngưỡng tính bằng pixel cứng."""
        for ten in ("srf-cv-chap-thuan-ubcknn.json", "cong-van-yeu-cau-xu-.json"):
            with self.subTest(tep=ten):
                goc = layout.phan_vung(nap(ten))
                hops = nap(ten)
                for h in hops:
                    h.x0, h.x1 = h.x0 * 3.15 + 500, h.x1 * 3.15 + 500
                    h.y0, h.y1 = h.y0 * 3.15 + 500, h.y1 * 3.15 + 500
                    h.cao, h.rong = h.cao * 3.15, h.rong * 3.15
                to = layout.phan_vung(hops)
                self.assertEqual(
                    [(k.vai_tro, len(k.hops)) for k in goc.khois],
                    [(k.vai_tro, len(k.hops)) for k in to.khois],
                )

    def test_bat_bien_khi_anh_bi_nghieng(self):
        """Xoay trang 1,5° rồi bù nghiêng lại thì vai trò không đổi.

        Phép phóng to ở bài trên không kiểm được gì về chuyện này: mọi ngưỡng đều
        là tỉ lệ nên nó xanh theo định nghĩa. Chỉ có phép QUAY mới thật sự phá bố
        cục, mà ảnh chụp điện thoại lệch 1-2° là bình thường.
        """
        for ten in ("srf-cv-chap-thuan-ubcknn.json", "2021_01_25_so_139_nop-bao-cao-kq-cong-tac.json"):
            with self.subTest(tep=ten):
                goc_kq = layout.phan_vung(nap(ten))
                hops = nap(ten)
                do = 1.5
                rad = math.radians(do)
                cos_a, sin_a = math.cos(rad), math.sin(rad)
                cx = (min(h.x0 for h in hops) + max(h.x1 for h in hops)) / 2
                cy = (min(h.y0 for h in hops) + max(h.y1 for h in hops)) / 2
                for h in hops:
                    for ax, ay in (("x0", "y0"), ("x1", "y1")):
                        x, y = getattr(h, ax) - cx, getattr(h, ay) - cy
                        setattr(h, ax, cx + x * cos_a - y * sin_a)
                        setattr(h, ay, cy + x * sin_a + y * cos_a)
                nghieng_kq = layout.phan_vung(hops, do)
                self.assertEqual(
                    [k.vai_tro for k in goc_kq.khois],
                    [k.vai_tro for k in nghieng_kq.khois],
                )

    def test_suy_bien_khong_nem_loi(self):
        """Đầu vào rỗng, một khung, hoặc mọi khung cùng một dải."""
        with self.assertRaises(ValueError):
            layout.do_don_vi([])
        mot = [layout.Hop(x0=10, y0=10, x1=100, y1=30, cao=20, rong=90, chi_so=0, text="A")]
        kq = layout.phan_vung(mot)
        self.assertFalse(kq.day_du)
        self.assertTrue(layout.sang_json(kq, 200, 200)["blocks"] is not None)


class ThuTuChuTrongJson(unittest.TestCase):
    """Soi ĐÚNG chuỗi mà sang_json gửi cho trình duyệt.

    Lớp trên chỉ đọc `khoi.hops` qua vai_tro(), y như xem_phan_vung.py — nên một
    lỗi nằm riêng trong phép sắp của sang_json thì không bài nào chạm tới. Đã có
    tiền lệ: sang_json từng sắp phẳng theo (yc, x0) và ghép ngược khối số ký hiệu
    suốt một thời gian dài mà cả 8 bài kiểm lẫn script soi mắt đều xanh.
    """

    def test_hai_khung_cung_dong_lech_tam_y_khong_doi_cho(self):
        """Lệch tâm Y vài pixel không được đẩy khung bên phải lên trước.

        Trên 139/HVN-TCCB, "Số: 139" (y0=237, y1=275 ⇒ yc=256,0) và "/HVN- TCCB"
        (y0=237, y1=272 ⇒ yc=254,5) lệch 1,5px chỉ vì chữ bên trái có dấu nên cao
        hơn 3px. Sắp phẳng theo tâm Y là ghép ra "/HVN- TCCB Số: 139".
        """
        hops = nap("2021_01_25_so_139_nop-bao-cao-kq-cong-tac.json")
        js = dung_json(layout.phan_vung(hops), hops)
        so = next(b for b in js["blocks"] if b["role"] == "soKyHieu")
        self.assertEqual(so["text"], "Số: 139 /HVN- TCCB")
        self.assertEqual([l["text"] for l in so["lines"]], ["Số: 139", "/HVN- TCCB"])

    def test_bang_nhieu_cot_ghep_dung_trai_sang_phai(self):
        """Hàng tiêu đề bảng 8 cột phải ra đúng thứ tự đọc.

        Bài trên một mình nó không phân biệt được "gom hàng rồi xét X" với "chỉ
        xét X": khối số ký hiệu vỏn vẹn hai khung nên cách nào cũng xanh. Bảng
        này thì có 8 ô một hàng nằm giữa hàng chục dòng khác, nên nó bắt được cả
        hai kiểu sai — sắp phẳng theo tâm Y thì các ô trong hàng trộn lung tung,
        còn sắp thuần theo X thì cả trang vỡ.
        """
        hops = nap("cong-van.json")
        js = dung_json(layout.phan_vung(hops), hops)
        moi_dong = [l["text"] for b in js["blocks"] for l in b["lines"]]
        tieu_de = ["STT", "Ký hiệu", "Số", "Ngày hóa", "MST người",
                   "Người bán", "Tiền hàng", "Tiền thuế"]
        dau = moi_dong.index("STT")
        self.assertEqual(moi_dong[dau:dau + len(tieu_de)], tieu_de)

    def test_json_giu_du_chu_va_khong_lam_lech_khung_bao(self):
        """Đổi thứ tự chỉ được đổi thứ tự: không khung nào rơi, bbox giữ nguyên.

        bbox lấy min/max còn conf lấy trung bình nên độc lập thứ tự — chốt lại
        điều đó ở đây để lần sau ai sửa phép sắp thì biết ngay mình có vô tình
        lọc mất khung hay không.
        """
        for duong_dan in sorted(THU_MUC.glob("*.json")):
            with self.subTest(tep=duong_dan.name):
                hops = nap(duong_dan.name)
                kq = layout.phan_vung(hops)
                js = dung_json(kq, hops)
                trong_json = sum(len(b["lines"]) for b in js["blocks"])
                self.assertEqual(trong_json, sum(1 for h in hops if h.text))
                for b in js["blocks"]:
                    self.assertEqual(b["bbox"][0], min(l["bbox"][0] for l in b["lines"]))
                    self.assertEqual(b["bbox"][2], max(l["bbox"][2] for l in b["lines"]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
