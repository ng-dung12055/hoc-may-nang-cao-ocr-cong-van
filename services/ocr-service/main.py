"""
OCR Service — hiện thực hóa thiết kế mục 5.6 (architecture_congvan_full_defense.md).

Pipeline 2 tầng cho văn bản hành chính tiếng Việt:
  1. PaddleOCR (DB detector)  — phát hiện vùng chữ, chịu được ảnh chụp nghiêng/mờ.
  2. VietOCR (Transformer/Seq2Seq) — nhận dạng từng dòng, chuyên tiếng Việt.

API:
  GET  /health -> {"status": "ok", ...}
  POST /ocr    -> multipart file (PNG/JPG) -> {"text", "confidence", "lines", "engine", "durationMs"}
"""

import io
import os
import re
import threading
from pathlib import Path
import yaml
import time

import cv2
import numpy as np

import cat_dong
import layout
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

VIETOCR_MODEL = os.getenv("VIETOCR_MODEL", "vgg_transformer")
VIETOCR_MAX_WIDTH = int(os.getenv("VIETOCR_MAX_WIDTH", "512"))
# Đường dẫn tới trọng số đã tinh chỉnh trên công văn hành chính Việt Nam. Để trống
# thì dùng mô hình nền của vietocr (tự tải về). Xem training/README.md để biết
# trọng số này được tạo ra thế nào và đo bằng tập kiểm định nào.
VIETOCR_WEIGHTS = os.getenv("VIETOCR_WEIGHTS", "").strip()
# Chỗ docker-compose gắn thư mục services/ocr-service/trong_so vào. Trọng số nằm
# ngoài git vì nặng, nên không phải máy nào cũng có — có thì tự dùng, không có thì
# lùi về mô hình nền và nói rõ.
TRONG_SO_MAC_DINH = "/trong_so/vgg_transformer_hanhchinh.pth"
# Độ phân giải dò vùng chữ. Giữ 960 như mặc định của PaddleOCR, cũng là mức mô hình
# DB được huấn luyện quanh đó. Không có giá trị nào thắng ở mọi ảnh — đo bằng
# tests/do_cer.py, nâng lên 1920 thì:
#     ảnh chụp điện thoại 3024px   1,35% -> 1,03%   (tốt lên)
#     bản scan 960px               3,44% -> 4,20%   (xấu đi)
# Hợp lý thôi: với bản scan 960px thì đặt trần 1920 là phóng to ảnh lên chứ không
# thêm được chi tiết nào. Giữ 960 vì phần lớn công văn đến là bản scan.
DET_SIDE_LEN = int(os.getenv("OCR_DET_SIDE_LEN", "960"))
# Beam search bật từ hồi chưa có lề nền, để chặn lỗi nặng nhất của mô hình seq2seq:
# vọng lại mảnh từ vừa đọc ("Kỹ Nghệ Lạnh Lạn", "Nhà nước Mớc").
#
# CÂU CHUYỆN NÀY ĐÃ ĐỔI CHIỀU HAI LẦN, ghi lại cả hai để đừng ai đi lại đường cũ.
# Đo bằng tests/do_cer.py, cùng một image Docker chỉ khác biến môi trường:
#
#                              UBCK     VPCP     thời gian
#   mô hình NỀN, beam          1,35%    3,44%    18,5s · 16,7s
#   mô hình NỀN, tham lam      1,35%    3,44%     8,5s ·  7,8s
#   đã TINH CHỈNH, tham lam    0,58%    2,27%     8,5s ·  7,8s
#   đã TINH CHỈNH, beam        0,58%    1,79%    18,5s · 16,7s   <- đang dùng
#
# Với mô hình NỀN, beam search quả thật vô dụng — CROP_MARGIN_RATIO đã chữa đúng
# nguyên nhân sinh ra hiện tượng vọng từ nên nó hết chỗ để bù, và tôi đã định tắt.
#
# Nhưng với mô hình ĐÃ TINH CHỈNH thì nó có ích trở lại: trên bản scan, 2,27% xuống
# 1,79%. Hợp lý — mô hình được nắn về đúng miền công văn nên phân bố xác suất của nó
# sắc hơn, và tìm kiếm theo chùm mới có cái để chọn. Giá là chậm gấp 2,2 lần.
#
# BÀI HỌC: một tham số "đã đo là vô dụng" có thể hữu dụng trở lại sau khi đổi thứ
# khác. Đừng chốt vĩnh viễn — đo lại sau mỗi lần đổi trọng số.
BEAMSEARCH = os.getenv("VIETOCR_BEAMSEARCH", "1") != "0"
# Phân vùng khối thể thức theo hình học. Tắt được để đối chiếu "text có đổi không".
OCR_LAYOUT = os.getenv("OCR_LAYOUT", "1") != "0"
# So luot OCR chay song song. PHAI LA 1 — day la CHOT AN TOAN, khong phai nut
# dieu chinh thong luong.
#
# Do duoc tren may chu: dat 2 roi ban hai yeu cau cung luc thi tien trinh nhan
# SIGSEGV va CHET HAN. Khong phai cham di, khong phai mot yeu cau bi tu choi — ca
# dich vu do, keo theo moi nguoi dang dung, va container phai khoi dong lai gan hai
# phut moi nap xong mo hinh. Tai hien duoc hai lan lien tiep (RestartCount 2 -> 3).
#
# PaddlePaddle tu canh bao dieu nay o MOI lan khoi dong, va lau nay khong ai doc:
#   "It will fail if this PaddlePaddle binary is compiled with OpenBlas since
#    OpenBlas does not support multi-threads."
# Ban PaddleOCR dang dung khong goi song song duoc tu nhieu luong trong cung mot
# tien trinh. Semaphore duoi day chinh la thu lau nay giu cho no khong sap.
#
# Binh luan cu o cho nay ghi "may nhieu nhan thi nang len" — LOI MOI SAP. So nhan
# khong lien quan gi; van de nam trong thu vien, khong nam o phan cung.
#
# MUON TANG THONG LUONG THAT thi phai la NHIEU TIEN TRINH, moi tien trinh mot ban
# mo hinh rieng (uvicorn --workers, hoac nhieu container). Gia phai tra la bo nho:
# do duoc 1,16 GiB cho MOT tien trinh, tran hien tai 2500MB, nen hai tien trinh la
# sat trần va khong con cho du phong — tren may chay chung voi bon website khac thi
# do la danh doi phai can nhac chu khong phai bat len la xong.
OCR_SONG_SONG = int(os.getenv("OCR_SONG_SONG", "1"))

app = FastAPI(title="QLCV OCR Service — PaddleOCR det + VietOCR rec")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # demo local; production giới hạn origin qua API Gateway
    allow_methods=["*"],
    allow_headers=["*"],
)

print(f"[ocr-service] Nạp PaddleOCR detector + VietOCR ({VIETOCR_MODEL})...", flush=True)
from paddleocr import PaddleOCR  # noqa: E402
import torch  # noqa: E402
from vietocr.tool.config import Cfg, url_config  # noqa: E402
from vietocr.tool.translate import process_input  # noqa: E402
from vietocr.tool.predictor import Predictor  # noqa: E402

detector = PaddleOCR(lang="en", use_angle_cls=False, show_log=False,
                     det_limit_side_len=DET_SIDE_LEN, det_limit_type="max")  # chỉ dùng tầng detection

def nap_cau_hinh_vietocr(ten):
    """Nạp cấu hình vietocr TỪ TỆP TRONG ẢNH, không gọi ra Internet.

    VÌ SAO: `Cfg.load_config_from_name()` tải base.yml và <mô hình>.yml từ
    vocr.vn MỖI LẦN KHỞI ĐỘNG, và không cache lại gì. Nghĩa là dịch vụ OCR luôn
    chỉ cách một lần restart là chết, phụ thuộc vào một website ngoài tầm kiểm
    soát của chúng ta.

    Và nó đã chết thật: chứng thư TLS của vocr.vn hết hạn, nên requests từ chối
    kết nối, ngoại lệ bay ra ngay lúc nạp module và container lặp vô hạn. Container
    đang chạy sống được chỉ vì nó khởi động từ hồi cert còn hạn — dựng lại là mất.
    Một lần khởi động lại hay một lần máy chủ reboot cũng đủ làm OCR ngừng hẳn, mà
    chẳng ai đoán được vì sao.

    Hai tệp yml nằm trong kho mã đã được ĐỐI CHIẾU TỪNG BYTE với bản vocr.vn đang
    phục vụ, nên đây không phải bản thay thế phỏng đoán — hành vi y nguyên, chỉ
    khác là không cần mạng.

    Thiếu tệp thì DỪNG HẲN với lời nhắn rõ ràng, KHÔNG lặng lẽ quay ra tải mạng:
    quay ra mạng là dựng lại đúng cái bẫy vừa gỡ, và lần sau nó sập thì dấu vết
    lại trỏ vào một website chứ không trỏ vào bản dựng thiếu tệp.
    """
    thu_muc = os.getenv("VIETOCR_CONFIG_DIR", str(Path(__file__).parent / "cau_hinh"))
    ten_tep = url_config.get(ten)
    if not ten_tep:
        raise SystemExit(f"[ocr-service] VIETOCR_MODEL không hợp lệ: {ten}. "
                         f"Chọn một trong: {', '.join(sorted(url_config))}")
    hop = {}
    for f in ("base.yml", ten_tep):
        duong = Path(thu_muc) / f
        if not duong.is_file():
            raise SystemExit(
                f"[ocr-service] THIẾU tệp cấu hình {duong}. Hai tệp base.yml và "
                f"{ten_tep} phải nằm trong ảnh (Dockerfile COPY cau_hinh). "
                f"KHÔNG tải từ vocr.vn nữa: chứng thư của trang đó đã hết hạn và "
                f"phụ thuộc mạng lúc khởi động là lý do dịch vụ từng crash-loop.")
        with open(duong, encoding="utf-8") as fh:
            hop.update(yaml.safe_load(fh) or {})
    print(f"[ocr-service] Cấu hình vietocr nạp từ tệp: {thu_muc} (không gọi mạng)", flush=True)
    return Cfg(hop)


cfg = nap_cau_hinh_vietocr(VIETOCR_MODEL)
# Mặc định CPU: máy chủ triển khai không có GPU. Chỉ ảnh Dockerfile.gpu đặt "cuda",
# để chạy những mẻ quét dài (tập kiểm tra độc lập) trên máy có card đồ hoạ.
cfg["device"] = os.getenv("VIETOCR_DEVICE", "cpu")
cfg["predictor"]["beamsearch"] = BEAMSEARCH
# Giữ đúng 512 như lúc huấn luyện. Nới rộng tham số này nghe có vẻ hợp lý nhưng
# đo thực tế cho kết quả tệ hơn hẳn: chuỗi đặc trưng dài hơn những gì transformer
# từng thấy nên nó giải mã sai và cắt cụt dòng. Ảnh dòng quá dài được xử lý bằng
# cách cắt đoạn (split_wide_crop) chứ không phải bằng cách nới trần này.
cfg["dataset"]["image_max_width"] = VIETOCR_MAX_WIDTH
if VIETOCR_WEIGHTS:
    if not os.path.exists(VIETOCR_WEIGHTS):
        # Dừng hẳn chứ không lặng lẽ quay về mô hình nền: gõ sai đường dẫn mà dịch
        # vụ vẫn lên bình thường thì sẽ tưởng bản tinh chỉnh đang chạy, rồi đo ra
        # những con số của mô hình nền mà không hiểu vì sao không khớp.
        raise SystemExit(f"[ocr-service] Không thấy trọng số VIETOCR_WEIGHTS={VIETOCR_WEIGHTS}")
    cfg["weights"] = VIETOCR_WEIGHTS
    print(f"[ocr-service] Dùng trọng số đã tinh chỉnh: {VIETOCR_WEIGHTS}", flush=True)
elif os.path.exists(TRONG_SO_MAC_DINH):
    # docker-compose gắn sẵn thư mục trọng số vào đây. Tự nhận khi có tệp, để chạy
    # `docker compose up ocr-service` là được đúng mô hình mà README công bố số đo,
    # không cần nhớ khai thêm biến môi trường nào.
    cfg["weights"] = TRONG_SO_MAC_DINH
    print(f"[ocr-service] Dùng trọng số đã tinh chỉnh: {TRONG_SO_MAC_DINH}", flush=True)
else:
    # In ra thật to. Mô hình nền chạy được nên mọi thứ trông vẫn bình thường, chỉ có
    # điều CER cao hơn hẳn số trong README, và không có gì trên màn hình nói vì sao.
    print("[ocr-service] CHÚ Ý: không thấy trọng số đã tinh chỉnh, đang chạy MÔ HÌNH NỀN. "
          f"Độ chính xác sẽ thấp hơn số công bố. Đặt tệp .pth vào services/ocr-service/trong_so/ "
          f"(trong container là {os.path.dirname(TRONG_SO_MAC_DINH)}).", flush=True)
# Nạp mô hình. Trọng số có thể là ĐƯỜNG DẪN TỆP (bản tinh chỉnh, ba nhánh trên) hoặc
# còn là ĐƯỜNG LINK trong cấu hình gốc — nhánh cuối, khi máy chạy không có tệp .pth.
#
# Nhánh link ấy tải từ vocr.vn, mà chứng thư TLS của trang đó đã hết hạn. Nên lời hứa
# "chạy mô hình nền với một cảnh báo thật to" ở trên KHÔNG còn đúng: thực tế nó chết
# với một vệt lỗi SSL dài, ngay lúc nạp module, rồi container lặp vô hạn.
#
# Không im lặng chữa hộ được — không có tệp thì không có mô hình. Nhưng phải nói đúng
# nguyên nhân: một vệt SSL trỏ vào vocr.vn khiến người đọc đi tìm lỗi mạng của mình,
# trong khi việc cần làm chỉ là đặt tệp .pth vào đúng chỗ.
# Nap mo hinh. Trong so co the la DUONG DAN TEP (ban tinh chinh, ba nhanh tren) hoac
# con la DUONG LINK trong cau hinh goc — nhanh cuoi, khi may chay khong co tep .pth.
#
# Nhanh link ay tai tu vocr.vn, ma chung thu TLS cua trang do da het han. Nen loi hua
# "chay mo hinh nen voi mot canh bao that to" o tren KHONG con dung: thuc te no chet
# voi mot vet loi SSL dai, ngay luc nap module, roi container lap vo han.
#
# Khong im lang chua ho duoc — khong co tep thi khong co mo hinh. Nhung phai noi dung
# nguyen nhan: mot vet SSL tro vao vocr.vn khien nguoi doc di tim loi mang cua minh,
# trong khi viec can lam chi la dat tep .pth vao dung cho.
try:
    recognizer = Predictor(cfg)
except Exception as loi:
    if str(cfg.get("weights", "")).startswith(("http://", "https://")):
        raise SystemExit(chr(10).join([
            "[ocr-service] Khong nap duoc mo hinh nen vi phai TAI trong so tu:",
            f"    {cfg[chr(119)+chr(101)+chr(105)+chr(103)+chr(104)+chr(116)+chr(115)]}",
            f"  Khong tai duoc ({type(loi).__name__}: {loi}).",
            "  Trang vocr.vn co chung thu TLS da het han, nen duong tai nay khong",
            "  dung duoc nua.",
            "  CACH SUA: dat tep .pth da tinh chinh vao services/ocr-service/trong_so/",
            f"  (trong container la {os.path.dirname(TRONG_SO_MAC_DINH)}), hoac khai",
            "  VIETOCR_WEIGHTS tro toi tep trong so co san.",
        ])) from loi
    raise
# Predictor.__init__ của vietocr nạp trọng số xong nhưng KHÔNG gọi model.eval(),
# nên mô hình đứng ở chế độ train với 44 lớp Dropout và 16 lớp BatchNorm còn hoạt
# động. Hiện không lộ ra chỉ vì may: translate()/translate_beam_search() tự gọi
# eval() ở dòng đầu, mà nhan_dang() luôn chạy recognizer.predict() TRƯỚC
# cham_diem_chuoi(). Nhưng cham_diem_chuoi gọi thẳng cnn/transformer chứ không đi
# qua hai hàm đó — đảo thứ tự, hay thêm một lối gọi mới nào chấm điểm trước khi
# giải mã, là điểm tin cậy thành số ngẫu nhiên và thống kê BatchNorm trôi dần qua
# từng dòng. Chốt eval() ngay tại nơi nạp mô hình để không phụ thuộc thứ tự gọi.
recognizer.model.eval()
then_ocr = threading.Semaphore(OCR_SONG_SONG)

# TRAN HANG DOI — tu choi som con hon nhan roi de day.
#
# Chi chay duoc mot luot mot luc, moi luot 60-120 giay. Khong chan thi moi yeu cau
# toi deu duoc nhan va xep hang vo han, va do la khoi dau cua mot vong xoay:
#
#   thanh tien trinh dung yen -> nguoi dung tuong treo, bam lai -> them mot viec vao
#   hang -> hang dai them mot luot -> cang lau cang giong treo -> lai bam lai
#
# Do duoc tren may chu that: hang doi vuot 600 giay thi nginx cat thanh 504, ma
# yeu cau bi bo VAN CHAY TIEP (0 ket noi ma CPU van 119%). Nguoi dung thay that bai
# nen bam lai lan nua, va moi lan bam lai lam cham them cho tat ca.
#
# Tra 503 ngay thi nguoi dung biet NGAY de doi mot lat, thay vi cho ba phut roi nhan
# 504. Cung con so do, mot dang la cau tra loi, dang kia la mot loi hua bi boi.
TRAN_HANG_DOI = int(os.getenv("OCR_TRAN_HANG_DOI", "3"))
_dang_cho = 0
_khoa_dem = threading.Lock()
print(f"[ocr-service] Sẵn sàng. Tối đa {OCR_SONG_SONG} lượt OCR song song.", flush=True)


def get_rotate_crop_image(img: np.ndarray, points: np.ndarray) -> np.ndarray:
    """Cắt vùng chữ theo tứ giác (perspective transform) — chuẩn từ PaddleOCR utils."""
    points = points.astype(np.float32)
    img_crop_width = int(max(np.linalg.norm(points[0] - points[1]), np.linalg.norm(points[2] - points[3])))
    img_crop_height = int(max(np.linalg.norm(points[0] - points[3]), np.linalg.norm(points[1] - points[2])))
    pts_std = np.float32([[0, 0], [img_crop_width, 0], [img_crop_width, img_crop_height], [0, img_crop_height]])
    matrix = cv2.getPerspectiveTransform(points, pts_std)
    dst = cv2.warpPerspective(
        img, matrix, (img_crop_width, img_crop_height),
        borderMode=cv2.BORDER_REPLICATE, flags=cv2.INTER_CUBIC,
    )
    if dst.shape[0] > 0 and dst.shape[1] > 0 and dst.shape[0] / dst.shape[1] >= 1.5:
        dst = np.rot90(dst)
    return dst


def box_angle_degrees(points: np.ndarray) -> float:
    """Góc nghiêng của cạnh dài nhất so với phương ngang (0..90°)."""
    edge1 = points[1] - points[0]
    edge2 = points[2] - points[1]
    edge = edge1 if np.linalg.norm(edge1) >= np.linalg.norm(edge2) else edge2
    angle = abs(float(np.degrees(np.arctan2(edge[1], edge[0]))))
    return 180 - angle if angle > 90 else angle


# Tỉ lệ mực đỏ để coi một vùng là dấu. Đo trên ảnh chụp công văn thật, vùng con
# dấu cho 0,38-0,84 còn vùng chữ đen cho đúng 0,00 — hai nhóm tách bạch hoàn toàn
# nên ngưỡng nằm giữa là an toàn, không có nguy cơ vứt nhầm chữ.
RED_STAMP_RATIO = 0.35


def red_ink_ratio(crop_bgr: np.ndarray) -> float:
    """Nhận biết dấu mực đỏ (HỎA TỐC, dấu độ khẩn, con dấu tròn): trong số các
    pixel "mực", phần lớn là màu đỏ ⇒ vùng này là dấu, bỏ khỏi text.

    Tách mực khỏi nền bằng ngưỡng Otsu chứ không phải một mức xám cố định. Ảnh
    chụp bằng điện thoại có chỗ bị bóng đổ: đo thực tế ở vùng con dấu, 8926 trên
    8932 pixel đều tối hơn mức 210, tức ngưỡng cố định coi cả nền giấy là mực và
    tỉ lệ đỏ bị pha loãng xuống dưới ngưỡng — dấu lọt qua, chữ trên vành dấu chui
    vào văn bản ("TAI CA" từ vành "BỘ TÀI CHÍNH"). Otsu tự chọn mức cắt theo độ
    sáng từng vùng nên miễn nhiễm với chuyện đó.
    """
    if crop_bgr.size == 0:
        return 0.0
    gray = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2GRAY)
    _, mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    ink = mask > 0
    ink_count = int(ink.sum())
    if ink_count < 20:
        return 0.0
    blue = crop_bgr[:, :, 0].astype(int)
    green = crop_bgr[:, :, 1].astype(int)
    red = crop_bgr[:, :, 2].astype(int)
    red_ink = (red - green > 25) & (red - blue > 25) & ink
    return float(red_ink.sum()) / ink_count


# Dấu xoay quá góc này so với các dòng chữ ⇒ coi là dấu/ghi chú chéo, không phải nội dung
MAX_TEXT_ANGLE_DEGREES = 20.0

# Quá nửa số khung dựng đứng thì cả trang bị quét ngang, không phải vài ghi chú chéo.
TI_LE_KHUNG_DUNG = 0.5
SO_KHUNG_TOI_THIEU_DE_XOAY = 6
# Số dòng đem thử để chọn chiều xoay. Đủ để hai chiều tách bạch mà không tốn mấy:
# đo trên trang quét ngang thật, chiều đúng cho độ tin cậy 0,93 còn chiều ngược
# 0,29 — cách nhau xa tới mức 6 dòng là thừa sức phân định.
SO_DONG_THU_CHIEU = 6


def nan_chieu_trang(img: np.ndarray, raw_boxes: list) -> tuple[np.ndarray, list, int]:
    """Xoay lại trang bị quét ngang, trả về (ảnh, khung đã dò lại, góc đã xoay).

    VÌ SAO KHÔNG DỰA VÀO TỈ LỆ TRANG: bản quét ngang của giấy A4 vẫn cho ảnh
    2340×1654, mà một bảng biểu khổ ngang hợp lệ cũng vậy. Chiều chữ mới là bằng
    chứng, nên căn cứ vào hướng của chính các khung chữ detector vừa tìm được.

    VÌ SAO PHẢI THỬ CẢ HAI CHIỀU: khung chữ chỉ cho biết dòng chữ nằm dọc, không
    cho biết đầu chữ quay lên hay quay xuống — xoay nhầm chiều thì ảnh lộn ngược,
    mà bộ nhận dạng vẫn cứ đọc ra một chuỗi trông như tiếng Việt chứ không báo lỗi.
    Cách duy nhất chắc chắn là đọc thử vài dòng theo cả hai chiều rồi so độ tin cậy.
    """
    # Dưới ngần này khung thì "quá nửa dựng đứng" không nói lên điều gì: một ảnh chỉ
    # bắt được hai con dấu chéo cũng thoả, và xoay cả trang vì hai con dấu là hỏng.
    # Trang văn bản quét ngang luôn cho hàng chục khung (đo thật: 36 khung).
    if len(raw_boxes) < SO_KHUNG_TOI_THIEU_DE_XOAY:
        return img, raw_boxes, 0
    dung = sum(1 for b in raw_boxes if box_angle_degrees(b) > 45.0)
    if dung < len(raw_boxes) * TI_LE_KHUNG_DUNG:
        return img, raw_boxes, 0

    tot_nhat = (None, None, 0, -1.0)
    for goc, ma in ((90, cv2.ROTATE_90_COUNTERCLOCKWISE), (270, cv2.ROTATE_90_CLOCKWISE)):
        thu = cv2.rotate(img, ma)
        dt, _ = detector.text_detector(khu_muc_do(thu))
        khung = [np.array(b) for b in dt] if dt is not None else []
        ngang = [b for b in khung if box_angle_degrees(b) <= MAX_TEXT_ANGLE_DEGREES]
        if not ngang:
            continue
        # Lấy các khung rộng nhất: dòng chữ dài thì điểm tin cậy ổn định hơn hẳn
        # một mẩu số trang hay chữ ký nguệch ngoạc.
        diem = []
        for b in sorted(ngang, key=lambda k: -(np.max(k[:, 0]) - np.min(k[:, 0])))[:SO_DONG_THU_CHIEU]:
            cat = get_rotate_crop_image(thu, noi_khung(b, CROP_MARGIN_RATIO))
            if cat.shape[0] < 4 or cat.shape[1] < 4:
                continue
            # Giải mã tham lam cho bước thử này: chỉ cần so hai chiều với nhau,
            # không cần chuỗi đẹp, mà lại rẻ hơn hẳn beam search.
            _, prob = nhan_dang(Image.fromarray(cv2.cvtColor(cat, cv2.COLOR_BGR2RGB)), False)
            if prob is not None:
                diem.append(prob)
        trung_binh = sum(diem) / len(diem) if diem else 0.0
        if trung_binh > tot_nhat[3]:
            tot_nhat = (thu, khung, goc, trung_binh)

    if tot_nhat[0] is None:
        return img, raw_boxes, 0
    print(f"[ocr-service] Trang quét ngang — đã xoay {tot_nhat[2]}°, "
          f"độ tin cậy thử {tot_nhat[3]:.2f}", flush=True)
    return tot_nhat[0], tot_nhat[1], tot_nhat[2]


def group_boxes_into_lines(boxes: list[np.ndarray]) -> list[list[np.ndarray]]:
    """Gom các vùng chữ thành dòng theo tâm Y (bố cục 2 cột sẽ gộp thành một dòng,
    khớp với logic bóc tách trường phía frontend), rồi sắp trái→phải trong dòng."""
    if not boxes:
        return []
    entries = []
    for box in boxes:
        y_center = float(np.mean(box[:, 1]))
        height = float(np.max(box[:, 1]) - np.min(box[:, 1]))
        entries.append((y_center, height, box))
    entries.sort(key=lambda e: e[0])

    lines: list[list[tuple[float, float, np.ndarray]]] = []
    for entry in entries:
        if lines:
            last_line = lines[-1]
            avg_y = sum(e[0] for e in last_line) / len(last_line)
            avg_h = sum(e[1] for e in last_line) / len(last_line)
            if abs(entry[0] - avg_y) < max(avg_h, entry[1]) * 0.6:
                last_line.append(entry)
                continue
        lines.append([entry])

    ordered: list[list[np.ndarray]] = []
    for line in lines:
        line.sort(key=lambda e: float(np.min(e[2][:, 0])))
        ordered.append([e[2] for e in line])
    return ordered



# VietOCR co ảnh dòng về chiều cao image_height rồi kẹp bề rộng ở image_max_width.
# Một dòng công văn A4 quét ở 3000px có tỉ lệ tới 38:1 — bị kẹp như vậy thì nét chữ
# nhòe vào nhau, bộ giải mã tự hồi quy mất dấu và sinh thêm từ bịa ("thuận",
# "thuật"...) ở đầu/cuối dòng. Giải pháp: cắt dòng thành vài đoạn nằm trong tỉ lệ
# mô hình quen, cắt ngay tại khe giữa hai TỪ để không xẻ đôi chữ, rồi ghép lại.
#
# Trần tỉ lệ SUY RA TỪ CHÍNH CẤU HÌNH mô hình chứ không phải một con số chọn tay:
# vietocr.tool.translate.resize tính new_w = ceil(image_height*w/h / 10)*10 rồi kẹp
# về image_max_width, nên dưới ngưỡng này ảnh KHÔNG hề bị bóp ngang, và cắt chỉ
# chuốc thêm rủi ro. Trừ đi một bước làm tròn (10px) để chừa chỗ cho phép làm tròn
# lên. Với cấu hình mặc định (32 x 512) ra 15,69.
#
# CÔNG CỦA RIÊNG CON SỐ TRẦN LÀ ÂM, nói thẳng để lần sau khỏi tưởng nhầm. Đo bằng
# tests/do_cer.py trên cùng một image Docker, chỉ đổi biến môi trường (nên không
# lẫn ảnh hưởng của thay đổi mã nào), tỉ lệ lỗi ký tự theo trình tự đọc:
#
#                          UBCK (ảnh chụp)   VPCP (scan)
#   trần 14, không lề           2,25%           8,60%
#   trần suy ra, không lề       2,64%           9,50%   <- xấu đi ở CẢ HAI
#   trần 14, có lề              1,35%           3,51%
#   trần suy ra, có lề          1,35%           3,44%   <- đang dùng
#
# Tức nó chỉ hoà vốn khi đã có lề. Giữ KHÔNG PHẢI vì nó cứu lỗi mà vì nó bám tham
# số thật của mô hình: ai chỉnh VIETOCR_MAX_WIDTH thì trần tự đổi theo, khỏi phải
# nhớ sửa hai chỗ. Đừng viện nó làm bằng chứng cho chất lượng nhận dạng.
#
# Đã thử BỎ HẲN cắt đoạn: trên trang VPCP thì tốt hơn thật (3,76% so với 4,45%),
# nhưng đó là khớp lẻ một tệp — trên cả 7 công văn, độ tin cậy trung bình khi CÓ
# cắt cao hơn ở 6/7 tài liệu và số ký tự chênh dưới 0,2%, trong khi bỏ cắt làm
# chậm 20-30% ở 7/7 (bộ giải mã tự hồi quy phải sinh chuỗi dài hơn). Nên giữ cắt.
VIETOCR_ROUND_TO = 10  # bước làm tròn bề rộng trong vietocr.tool.translate.resize
MAX_CROP_ASPECT = float(os.getenv("OCR_MAX_CROP_ASPECT") or 0) or (
    (cfg["dataset"]["image_max_width"] - VIETOCR_ROUND_TO) / cfg["dataset"]["image_height"]
)

# Lề nền chừa quanh nét chữ trước khi đưa vào bộ nhận dạng, tính theo chiều cao dòng.
#
# VÌ SAO CẦN: khung dò của DB ôm rất sát nét chữ (det_db_unclip_ratio mặc định
# 1.5). Đo trên 7 công văn, 42% số mép khung có lề nền mỏng hơn 0,05 chiều cao
# dòng, tức nét chữ chạm hẳn mép ảnh. Ảnh dòng không lề là ngoài phân bố huấn
# luyện của VietOCR: bộ giải mã tự hồi quy phát token rác ở bước đầu và bước cuối
# ("xãi phòng, chống dịch Covid-191" thay vì "phòng, chống dịch Covid-19"). Không
# phải lỗi beam search — giải mã tham lam cho đúng chuỗi sai y hệt.
#
# VÌ SAO NỚI KHUNG TRÊN ẢNH GỐC chứ không dán pixel nền giả: khung chật đã cắt mất
# chân chữ "g", dấu mũ, dấu chấm câu; dán thêm nền không phục hồi được phần đã mất,
# còn lấy từ ảnh gốc thì có. Nới theo hệ trục của chính tứ giác nên dòng chụp
# nghiêng cũng được nới đúng hướng (xem noi_khung).
#
# VÌ SAO 0,12: quét bề dày lề bằng tests/do_cer.py, tỉ lệ lỗi ký tự theo trình tự
# đọc, đo trên HAI công văn khác hẳn nhau về chất ảnh để không khớp lẻ một tệp:
#
#              0,04    0,12    0,20    0,30      (0 = không lề)
#   UBCK      2,70%   1,35%   1,61%   2,32%      2,25%   ảnh chụp điện thoại 3024px
#   VPCP      6,68%   3,44%   5,23%   3,99%      8,60%   bản scan 960px
#
# 0,12 là điểm tốt nhất trên CẢ HAI. Lề mỏng quá thì nét chữ vẫn chạm mép; lề dày
# quá cũng xấu đi vì phần đệm bị tính vào lúc co ảnh về chiều cao cố định, đệm
# nhiều thì chữ thật nhỏ lại.
#
# ĐÂY LÀ THAY ĐỔI CÓ CÔNG LỚN NHẤT: chỉ thêm lề, giữ nguyên trần 14, tỉ lệ lỗi ký
# tự đã 2,25% → 1,35% (UBCK) và 8,60% → 3,51% (VPCP). Xem bảng ở MAX_CROP_ASPECT
# để thấy phần còn lại đóng góp gần như bằng không.
CROP_MARGIN_RATIO = float(os.getenv("OCR_CROP_MARGIN", "0.12"))


def ink_columns(crop_bgr: np.ndarray) -> np.ndarray:
    """Lượng mực trên từng cột dọc — khe giữa hai chữ là cực tiểu của hàm này."""
    gray = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2GRAY)
    binary = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 15,
    )
    return binary.sum(axis=0) / 255.0


def split_wide_crop(crop_bgr: np.ndarray) -> list[np.ndarray]:
    """Cắt ảnh dòng quá dài thành các đoạn vừa tỉ lệ mô hình, cắt tại khe giữa hai từ.

    Phần chọn nhát cắt nằm ở cat_dong.ke_hoach_cat: đó là hình học thuần trên mảng
    lượng mực nên kiểm thử được mà không cần nạp mô hình (xem tests/test_cat_dong.py).
    """
    height, width = crop_bgr.shape[:2]
    if height < 4 or width / height <= MAX_CROP_ASPECT:
        return [crop_bgr]

    moc = cat_dong.ke_hoach_cat(ink_columns(crop_bgr).tolist(), float(height), MAX_CROP_ASPECT)
    manh_toi_thieu = max(1, int(round(cat_dong.TI_LE_MANH_TOI_THIEU * height)))
    return [crop_bgr[:, moc[i]:moc[i + 1]] for i in range(len(moc) - 1)
            if moc[i + 1] - moc[i] >= manh_toi_thieu]


def noi_khung(points: np.ndarray, ti_le: float) -> np.ndarray:
    """Nới tứ giác khung chữ ra mọi phía một đoạn = ti_le × chiều cao dòng.

    Nới theo HỆ TRỤC CỦA CHÍNH KHUNG (vector cạnh ngang và cạnh dọc của tứ giác)
    chứ không theo trục ảnh, để dòng chụp nghiêng cũng được nới đúng hướng chiều
    dày dòng chữ.

    Khung cao hơn rộng thì trả nguyên: get_rotate_crop_image xoay 90° những khung
    có tỉ lệ cao/rộng ≥ 1,5, mà phép nới kéo tỉ lệ đó về gần 1 nên có thể làm đảo
    quyết định xoay. Đấy là chữ dựng đứng, không phải dòng ngang mà lề này được đo
    cho, nên bỏ qua là đúng chứ không phải né tránh.
    """
    p = points.astype(np.float32)
    ngang = ((p[1] - p[0]) + (p[2] - p[3])) / 2.0
    doc = ((p[3] - p[0]) + (p[2] - p[1])) / 2.0
    dai_ngang, cao_doc = float(np.linalg.norm(ngang)), float(np.linalg.norm(doc))
    if ti_le <= 0 or cao_doc < 1.0 or dai_ngang < 1.0 or cao_doc >= dai_ngang:
        return points
    lech_ngang = ngang / dai_ngang * (ti_le * cao_doc)
    lech_doc = doc / cao_doc * (ti_le * cao_doc)
    return np.array([
        p[0] - lech_ngang - lech_doc, p[1] + lech_ngang - lech_doc,
        p[2] + lech_ngang + lech_doc, p[3] - lech_ngang + lech_doc,
    ], dtype=np.float32)


def khu_muc_do(crop_bgr: np.ndarray) -> np.ndarray:
    """Đẩy pixel mực đỏ về nền sáng.

    Dấu HỎA TỐC và con dấu tròn thường vắt chéo qua rãnh giữa hai cột. Để nguyên
    thì phép chiếu mực thấy rãnh bị "lấp" và không cắt được khung dính hai cột.
    """
    blue = crop_bgr[:, :, 0].astype(int)
    green = crop_bgr[:, :, 1].astype(int)
    red = crop_bgr[:, :, 2].astype(int)
    sach = crop_bgr.copy()
    sach[(red - green > 25) & (red - blue > 25)] = 255
    return sach


def dai_trang_giua_cot(crop_bgr: np.ndarray, cua_so: tuple[int, int]) -> tuple[int, int] | None:
    """Dải trắng ngăn hai cột bên trong một khung bị gộp, hoặc None nếu chưa đủ bằng chứng.

    Trả về CẢ DẢI chứ không phải một cột đơn: dải trắng đó không thuộc cột nào,
    cắt tại một điểm sẽ cho hai mảnh dính liền nhau và rãnh biến mất — bước tìm
    rãnh chạy sau đó lại thất bại đúng vì việc tách này.

    Tự hiệu chuẩn theo cỡ chữ của chính khung đó: lấy trung vị bề rộng các khoảng
    trắng làm thước đo khe-giữa-hai-từ, rồi chỉ nhận khoảng trắng rộng gấp nhiều
    lần thước đó. Đo trên mẫu thật: rãnh cột rộng gấp khoảng 12 lần khe giữa hai
    từ, nên khoảng an toàn rất rộng. Không đủ bằng chứng thì GIỮ NGUYÊN khung —
    thà bỏ lỡ còn hơn xẻ nhầm vào giữa một dòng chữ.
    """
    height, width = crop_bgr.shape[:2]
    if height < 4 or width < 8:
        return None
    profile = ink_columns(khu_muc_do(crop_bgr)).tolist()
    # Cùng một khái niệm "cột nào là nền giấy" với bước chọn nhát cắt, nên dùng
    # chung một hàm — hai chỗ lệch định nghĩa thì rất khó lần ra khi có lỗi.
    doan = cat_dong.doan_khong_muc(profile, cat_dong.nguong_khong_muc(profile, height))
    if not doan:
        return None

    khe_tu = float(np.median([n for _, n in doan]))
    lo, hi = cua_so
    trong_cua_so = [(x, n) for x, n in doan if x + n > lo and x < hi]
    if not trong_cua_so:
        return None
    x, n = max(trong_cua_so, key=lambda d: min(d[0] + d[1], hi) - max(d[0], lo))
    # Ngưỡng đo từ mẫu thật: rãnh giữa hai cột rộng 0,79-3,79 lần chiều cao chữ,
    # còn khe rộng nhất giữa hai từ chỉ 0,34 lần. Lấy 0,55 nằm giữa hai nhóm.
    if n < max(0.55 * height, 3.0 * khe_tu):
        return None
    return x, x + n


def xe_tu_giac(points: np.ndarray, tu: float, den: float) -> tuple[np.ndarray, np.ndarray]:
    """Xẻ tứ giác khung chữ, BỎ HẲN dải trắng [tu, den] ở giữa.

    Nếu cắt tại một điểm thì hai mảnh chạm nhau, rãnh giữa hai cột không còn tồn
    tại và bước phân vùng sau đó không nhận ra bố cục hai cột nữa.
    """
    p0, p1, p2, p3 = (np.array(p, dtype=np.float32) for p in points)
    tren_tu, duoi_tu = p0 + (p1 - p0) * tu, p3 + (p2 - p3) * tu
    tren_den, duoi_den = p0 + (p1 - p0) * den, p3 + (p2 - p3) * den
    return (np.array([p0, tren_tu, duoi_tu, p3]),
            np.array([tren_den, p1, p2, duoi_den]))


# Ngưỡng vứt bỏ vùng rác hẳn (mép giấy, vệt bẩn). Đặt thấp có chủ ý: đo trên
# bản scan thật cho thấy ngưỡng cao loại nhầm dòng thật ("- HSX;" chỉ 0,89) mà
# không loại được từ bịa, vì từ bịa nằm LẪN trong chuỗi của một vùng chứ không
# thành vùng riêng — chỗ đó phải xử lý bằng cắt đoạn (split_wide_crop).
MIN_CONFIDENCE = float(os.getenv("OCR_MIN_CONFIDENCE", "0.5"))


def filter_noise(parts: list[dict]) -> tuple[list[dict], list[dict]]:
    kept: list[dict] = []
    dropped: list[dict] = []
    for part in parts:
        prob = part["prob"]
        if prob is not None and prob < MIN_CONFIDENCE:
            dropped.append({**part, "reason": f"độ tin cậy {prob:.2f} < {MIN_CONFIDENCE}"})
        else:
            kept.append(part)
    return kept, dropped


def cham_diem_chuoi(crop, text: str) -> float | None:
    """Độ tin cậy trung bình theo ký tự của chuỗi mà beam search đã chọn.

    translate_beam_search của vietocr không trả về xác suất, trong khi con số này
    có tác dụng thật ở phía nghiệp vụ: dưới ngưỡng cấu hình thì hệ thống bắt văn
    thư đối soát thủ công. Chấm lại bằng MỘT lượt forward có mồi sẵn đáp án
    (teacher forcing) — không tự hồi quy nên rẻ hơn hẳn lượt giải mã, và cho ra
    đúng đại lượng mà đường giải mã tham lam vẫn báo: trung bình xác suất của
    các ký tự thường, bỏ qua token đặc biệt.
    """
    if not text:
        return None
    try:
        dataset = recognizer.config["dataset"]
        tensor = process_input(
            crop, dataset["image_height"], dataset["image_min_width"], dataset["image_max_width"],
        ).to(recognizer.config["device"])
        ids = recognizer.vocab.encode(text)
        with torch.no_grad():
            memory = recognizer.model.transformer.forward_encoder(recognizer.model.cnn(tensor))
            # forward_decoder nhận tensor (thời gian, batch) — truyền (batch, thời gian)
            # thì mỗi ký tự bị coi là một mẫu riêng và reshape vỡ ngay
            tgt = torch.LongTensor(ids[:-1]).unsqueeze(1).to(tensor.device)
            output, _ = recognizer.model.transformer.forward_decoder(tgt, memory)
            probs = torch.softmax(output, dim=-1)[0].cpu()
        chon = torch.LongTensor(ids[1:])
        lay = probs[torch.arange(len(chon)), chon]
        thuong = chon > 3  # bỏ token đặc biệt, giống cách vietocr tính ở đường greedy
        return float(lay[thuong].mean()) if bool(thuong.any()) else None
    except Exception as loi:  # noqa: BLE001 — mất điểm tin cậy không được làm hỏng lượt OCR
        print(f"[ocr-service] Không chấm được độ tin cậy: {loi}", flush=True)
        return None


def nhan_dang(crop, beam: bool) -> tuple[str, float | None]:
    """Nhận dạng một ảnh dòng, luôn kèm độ tin cậy dù dùng lối giải mã nào."""
    if beam:
        text = (recognizer.predict(crop) or "").strip()
        return text, cham_diem_chuoi(crop, text)
    try:
        text, prob = recognizer.predict(crop, return_prob=True)
    except TypeError:  # phòng khác biệt API giữa các bản vietocr
        text, prob = recognizer.predict(crop), None
    return (text or "").strip(), None if prob is None else float(prob)


def goc_nghieng_trang(boxes: list[np.ndarray]) -> float:
    """Góc nghiêng có dấu của trang, lấy trung vị góc cạnh dài các khung chữ.

    Ảnh chụp điện thoại lệch 1-2° là bình thường; trên trang rộng 3000px, lệch 1°
    làm hai khung cùng dòng chênh tâm Y tới 53px — đủ để xé đôi một dòng khi gom
    hàng. Bù trước thì mọi bước phân vùng phía sau khỏi phải chịu.
    """
    goc = []
    for box in boxes:
        canh = box[1] - box[0]
        if float(np.hypot(*canh)) < 1:
            continue
        do = float(np.degrees(np.arctan2(canh[1], canh[0])))
        if -30 < do < 30:  # bỏ khung bị xoay dựng đứng
            goc.append(do)
    return float(np.median(goc)) if len(goc) >= 3 else 0.0


def _hops_tu_boxes(img: np.ndarray, boxes: list[np.ndarray]) -> list[layout.Hop]:
    hops = []
    for i, box in enumerate(boxes):
        crop = get_rotate_crop_image(img, box)
        hops.append(layout.Hop(
            x0=float(np.min(box[:, 0])), y0=float(np.min(box[:, 1])),
            x1=float(np.max(box[:, 0])), y1=float(np.max(box[:, 1])),
            cao=float(crop.shape[0]), rong=float(crop.shape[1]), chi_so=i,
        ))
    return hops


def tach_khung_dinh_cot(
    img: np.ndarray, boxes: list[np.ndarray], ti_le_do: dict[int, float],
) -> tuple[list[np.ndarray], dict[int, float]]:
    """Xẻ đôi các khung ôm trọn cả hai cột thể thức ở phần đầu văn bản."""
    if len(boxes) < 4:
        return boxes, ti_le_do
    goc = goc_nghieng_trang(boxes)
    can_tach = layout.hop_can_tach(_hops_tu_boxes(img, boxes), goc)
    if not can_tach:
        return boxes, ti_le_do

    moi: list[np.ndarray] = list(boxes)
    do_moi = dict(ti_le_do)
    for hop, ranh in sorted(can_tach, key=lambda t: -t[0].chi_so):
        box = boxes[hop.chi_so]
        crop = get_rotate_crop_image(img, box)
        rong_anh = max(hop.x1 - hop.x0, 1.0)
        cua_so = (
            int((ranh[0] - hop.x0) / rong_anh * crop.shape[1]),
            int((ranh[1] - hop.x0) / rong_anh * crop.shape[1]),
        )
        dai_trang = dai_trang_giua_cot(crop, cua_so)
        if dai_trang is None:
            continue
        rong_crop = max(crop.shape[1], 1)
        trai, phai = xe_tu_giac(box, dai_trang[0] / rong_crop, dai_trang[1] / rong_crop)
        moi[hop.chi_so:hop.chi_so + 1] = [trai, phai]
        # Toạ độ đã đổi chỗ nên dựng lại bảng tỉ lệ đỏ theo chỉ số mới
        do_moi = {i: do_moi.get(i, 0.0) for i in range(len(moi))}
    return moi, do_moi


@app.get("/health")
def health():
    return {"status": "ok", "detector": "PaddleOCR (DB)", "recognizer": f"VietOCR {VIETOCR_MODEL}"}


@app.post("/bo-cuc")
def bo_cuc_tu_dong(body: dict):
    """Phân vùng thể thức từ TOẠ ĐỘ DÒNG có sẵn, không cần ảnh.

    Dùng cho PDF born-digital: chữ đã nằm sẵn trong tệp dưới dạng văn bản kèm toạ
    độ, chính xác tuyệt đối, nên đem đi OCR chỉ tổ thêm sai số. Nhưng phần bóc tách
    trường nghiệp vụ lại dựa vào KHỐI thể thức chứ không dựa vào chuỗi mốc, nên vẫn
    cần phân vùng — và phân vùng thì vốn chỉ ăn toạ độ, chưa bao giờ cần tới ảnh.

    Vì vậy điểm cuối này gọi đúng `layout.phan_vung()` mà đường ảnh vẫn gọi, không
    có bản sao thứ hai của luật thể thức. Sửa luật một chỗ là cả hai đường cùng theo.

    Không nắn nghiêng: chữ trong PDF born-digital nằm đúng phương ngang.
    """
    dong = body.get("lines") or []
    rong = int(body.get("pageWidth") or 0)
    cao = int(body.get("pageHeight") or 0)
    if not dong or rong <= 0 or cao <= 0:
        return {"layout": None, "reason": "thiếu lines hoặc kích thước trang"}

    hops: list[layout.Hop] = []
    for i, d in enumerate(dong):
        x0, y0, x1, y1 = (float(v) for v in d["bbox"])
        if x1 <= x0 or y1 <= y0:
            continue
        hops.append(layout.Hop(x0=x0, y0=y0, x1=x1, y1=y1,
                               cao=y1 - y0, rong=x1 - x0,
                               chi_so=i, text=d.get("text", ""), prob=None))
    if not hops:
        return {"layout": None, "reason": "không có dòng hợp lệ"}

    kq = layout.phan_vung(hops, 0.0)
    return {"layout": layout.sang_json(kq, rong, cao)}


@app.post("/ocr")
def run_ocr(file: UploadFile = File(...), debug: bool = False, split: bool = True,
            beam: bool = BEAMSEARCH, layout_bat: bool = OCR_LAYOUT):
    """Nhận dạng một ảnh công văn.

    HÀM NÀY LÀ `def` CHỨ KHÔNG PHẢI `async def`, và đó là chủ đích. Toàn bộ việc ở
    đây là tính toán đồng bộ nặng (PaddleOCR rồi VietOCR), mất 20-35 giây trên máy
    phát triển và tới 80 giây trên máy chủ. Khai `async def` thì FastAPI chạy nó
    THẲNG TRÊN VÒNG LẶP SỰ KIỆN, nên suốt ngần ấy giây tiến trình không trả lời nổi
    bất cứ yêu cầu nào khác — kể cả /health.

    Đó không phải lo xa: đo thật trên bản đang chạy, gửi một trang rồi hỏi /health
    thì bốn lần liên tiếp đều hết giờ, không một byte trả về. Trong khi
    docker-compose lại canh sức khoẻ bằng đúng /health với timeout 10s, 5 lần liên
    tiếp mới báo hỏng: văn thư xử lý liền ba bốn công văn là container bị đánh dấu
    "unhealthy" trong khi nó vẫn đang làm việc tử tế.

    Để `def` thì FastAPI đẩy hàm sang luồng riêng, vòng lặp sự kiện rảnh và /health
    luôn trả lời ngay. Số lượt OCR chạy song song thì chặn bằng cái then dưới đây
    thay vì để mặc — xem OCR_SONG_SONG.
    """
    started = time.time()
    # Then cửa: máy chủ chỉ có 3 nhân cho dịch vụ này, cho hai trang chạy song song
    # thì cả hai cùng chậm đi chứ không nhanh hơn, mà bộ nhớ lại tăng gấp đôi. Xếp
    # hàng là đúng — nhưng phải xếp hàng ở ĐÂY, sau khi vòng lặp sự kiện đã rảnh, để
    # /health và các yêu cầu khác vẫn đi lọt.
    global _dang_cho
    with _khoa_dem:
        if _dang_cho >= TRAN_HANG_DOI:
            raise HTTPException(
                status_code=503,
                detail=(f"Dịch vụ OCR đang xử lý {_dang_cho} tệp khác. "
                        "Mỗi tệp mất khoảng một đến hai phút và chỉ chạy được một tệp "
                        "một lúc. Vui lòng thử lại sau ít phút."),
            )
        _dang_cho += 1
    try:
        with then_ocr:
            return _ocr_dong_bo(file, debug, split, beam, layout_bat, started)
    finally:
        with _khoa_dem:
            _dang_cho -= 1


def _ocr_dong_bo(file: UploadFile, debug: bool, split: bool, beam: bool,
                 layout_bat: bool, started: float):
    # vietocr đọc cờ này mỗi lần gọi predict nên đổi được nóng, không cần nạp lại mô hình
    recognizer.config["predictor"]["beamsearch"] = beam
    raw = file.file.read()
    pil = Image.open(io.BytesIO(raw)).convert("RGB")
    img = cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)

    # Gọi thẳng tầng text_detector — tránh bug "truth value of an array is ambiguous"
    # trong paddleocr 2.7.x khi dùng .ocr(rec=False)
    #
    # CHỈ để DÒ VÙNG mới dùng ảnh đã khử mực đỏ; mọi bước sau (cắt ảnh nhận dạng,
    # đo tỉ lệ đỏ) vẫn dùng `img` gốc. Lý do: nét con dấu đỏ chạm vào chân chữ làm
    # contour của dòng chữ HÀN DÍNH với cung vành dấu, nên tứ giác minAreaRect bao
    # quanh phình rỗng. DB chấm điểm khung bằng score_mode="fast" — trung bình xác
    # suất trên chính tứ giác đó — nên điểm tụt về xấp xỉ độ đặc của contour và
    # khung bị vứt trước khi có cơ hội đi qua bộ lọc dấu. Đo trên công văn VPCP,
    # dòng chức danh "BỘ TRƯỞNG, CHỦ NHIỆM": độ đặc 0,291 -> điểm fast 0,3176 <
    # box_thresh 0,60 nên MẤT HẲN; khử đỏ trước khi dò thì độ đặc lên 0,817 ->
    # điểm 0,819 và khung hiện ra. Toàn bộ mẫu 7 công văn chỉ đúng contour này có
    # độ đặc dưới 0,5 (trung vị 0,73-0,82), tức đây là ca dấu đè chứ không phải
    # chữ thường bị ảnh hưởng.
    #
    # Chữa tại gốc thay vì nới ngưỡng: chữ trên vành dấu ("TAI CA" từ "BỘ TÀI
    # CHÍNH") chỉ có tỉ lệ đỏ 0,117 — nằm sâu dưới ngưỡng dấu 0,35 nên bộ lọc dấu
    # về nguyên tắc không bắt được, mà hạ ngưỡng tới đó thì ăn cả chữ thật (dòng
    # chức danh vừa cứu được có tỉ lệ 0,172). Xoá pixel đỏ trước khi dò thì chữ
    # vành dấu không tạo nổi contour. Không có ngưỡng mới nào: dùng lại đúng điều
    # kiện đỏ bão hoà R-G>25 & R-B>25 của khu_muc_do, không phụ thuộc cỡ ảnh.
    #
    # KHÔNG cắt ảnh nhận dạng từ ảnh đã khử: làm trắng pixel đỏ đục thủng nét chữ
    # bị dấu đè, đo thực tế đọc ra "TRƯỞNG, CHỦ NHIỆM" (mất hẳn "BỘ") thay vì
    # "MỘTRƯỞNG, CHỦ NHIỆM". Giá: 11ms (ảnh 891px) đến 176ms (3024px).
    dt_boxes, _ = detector.text_detector(khu_muc_do(img))
    raw_boxes = [np.array(box) for box in dt_boxes] if dt_boxes is not None else []

    # ---- Trang quét ngang: xoay lại rồi dò lần nữa ----
    # Đặt TRƯỚC bộ lọc góc bên dưới, vì chính bộ lọc ấy là thứ làm trang ngang trả
    # về rỗng: nó bỏ mọi khung nghiêng quá 20°, mà trên trang quét ngang thì MỌI
    # khung đều nghiêng 90°. Kết quả là ảnh có đầy chữ nhưng dịch vụ trả chuỗi rỗng
    # và không nói vì sao — văn thư đặt sai chiều tờ giấy sẽ không hiểu chuyện gì.
    # Bắt gặp thật trong bộ dữ liệu chuẩn: Thông tư 24/2026/TT-BCT quét ngang cả tệp,
    # 36 khung dò được, 0 khung sống sót.
    goc_xoay = 0
    if raw_boxes:
        img, raw_boxes, goc_xoay = nan_chieu_trang(img, raw_boxes)

    # Lọc dấu mực đỏ (HỎA TỐC, con dấu) và vùng chữ xoay chéo — không phải nội dung văn bản
    boxes = []
    ti_le_do: dict[int, float] = {}
    for box in raw_boxes:
        if box_angle_degrees(box) > MAX_TEXT_ANGLE_DEGREES:
            continue
        ratio = red_ink_ratio(get_rotate_crop_image(img, box))
        if ratio > RED_STAMP_RATIO:
            continue
        ti_le_do[len(boxes)] = ratio
        boxes.append(box)

    # ---- Xẻ đôi những khung bị detector gộp cả hai cột thể thức ----
    # Ở phần đầu công văn, tên cơ quan (trái) và quốc hiệu (phải) nằm ngang hàng
    # và khá sát nhau, detector hay bắt trọn thành MỘT khung. Để nguyên thì rãnh
    # giữa hai cột bị lấp và không phân vùng khối được.
    if layout_bat:
        try:
            boxes, ti_le_do = tach_khung_dinh_cot(img, boxes, ti_le_do)
        except Exception as loi:  # noqa: BLE001 — không tách được thì chạy tiếp như cũ
            print(f"[ocr-service] Không tách được khung dính cột: {loi}", flush=True)

    # ---- Nhận dạng từng vùng, giữ lại độ tin cậy và toạ độ để lọc nhiễu ----
    recognised: list[dict] = []
    thu_tu_box = {id(box): i for i, box in enumerate(boxes)}
    for line_index, line_boxes in enumerate(group_boxes_into_lines(boxes)):
        for box in line_boxes:
            thu_tu = thu_tu_box.get(id(box), -1)
            crop_bgr = get_rotate_crop_image(img, box)
            if crop_bgr.shape[0] < 4 or crop_bgr.shape[1] < 4:
                continue
            # Ảnh đưa vào bộ nhận dạng lấy từ khung ĐÃ NỚI để có lề nền quanh chữ.
            # cropW/cropH báo ra ngoài vẫn là kích thước khung GỐC vì phân vùng bố
            # cục (layout.py) đo chiều cao dòng bằng chính hai số đó — nới khung là
            # chuyện riêng của khâu nhận dạng, không được làm lệch thước đo bố cục.
            crop_nhan = get_rotate_crop_image(img, noi_khung(box, CROP_MARGIN_RATIO))
            if crop_nhan.shape[0] < 4 or crop_nhan.shape[1] < 4:
                crop_nhan = crop_bgr
            # Dòng dài được cắt thành vài đoạn vừa tỉ lệ mô hình rồi ghép lại
            chunks, probs = [], []
            for piece in (split_wide_crop(crop_nhan) if split else [crop_nhan]):
                if piece.shape[0] < 4 or piece.shape[1] < 4:
                    continue
                crop = Image.fromarray(cv2.cvtColor(piece, cv2.COLOR_BGR2RGB))
                chunk_text, chunk_prob = nhan_dang(crop, beam)
                if not chunk_text:
                    continue
                chunks.append(chunk_text)
                if chunk_prob is not None:
                    probs.append(float(chunk_prob))
            if not chunks:
                continue
            text = " ".join(chunks)
            prob = sum(probs) / len(probs) if probs else None
            recognised.append({
                "line": line_index,
                "text": text,
                "prob": None if prob is None else round(float(prob), 4),
                "x0": float(np.min(box[:, 0])),
                "x1": float(np.max(box[:, 0])),
                "width": float(np.max(box[:, 0]) - np.min(box[:, 0])),
                "box": thu_tu,
                "cropW": crop_bgr.shape[1],
                "cropH": crop_bgr.shape[0],
                # Tứ giác gốc của khung, không phải hình chữ nhật bao. Cần cho việc
                # cắt lại ĐÚNG ảnh dòng mà bộ nhận dạng đã nhìn, khi gom dữ liệu
                # huấn luyện từ bản scan thật (training/gom_dong_that.py). Hình chữ
                # nhật bao thì trên trang chụp nghiêng sẽ liếm cả chữ dòng bên cạnh.
                "quad": [[round(float(x), 1), round(float(y), 1)] for x, y in box],
                "y0": float(np.min(box[:, 1])),
                "y1": float(np.max(box[:, 1])),
                "tiLeDo": round(ti_le_do.get(thu_tu, 0.0), 3),
            })

    kept, dropped = filter_noise(recognised)

    # ---- Ghép lại thành dòng ----
    text_lines: list[str] = []
    for line_index in sorted({part["line"] for part in kept}):
        parts = [p["text"] for p in kept if p["line"] == line_index]
        joined = " ".join(parts)
        # Detector đôi khi gộp các mục danh sách nơi nhận sát nhau thành một vùng
        # ("...Đà Nẵng; - Bộ Thông tin...") — tách lại theo mẫu "; - "
        pieces = [p.strip() for p in re.split(r";\s+-\s+", joined) if p.strip()]
        for index, piece in enumerate(pieces):
            if index > 0:
                piece = f"- {piece}"
            if index < len(pieces) - 1:
                piece = f"{piece};"
            text_lines.append(piece)

    probs = [p["prob"] for p in kept if p["prob"] is not None]
    confidence = round(sum(probs) / len(probs) * 100, 1) if probs else None

    payload = {
        "text": "\n".join(text_lines),
        "confidence": confidence,
        "lines": text_lines,
        "engine": f"PaddleOCR (det) + VietOCR {VIETOCR_MODEL} (rec)",
        "durationMs": int((time.time() - started) * 1000),
    }
    # Nói ra là đã xoay trang: toạ độ khung trả về theo ảnh ĐÃ xoay, nơi gọi muốn
    # vẽ đè lên ảnh gốc thì phải biết mà xoay theo.
    if goc_xoay:
        payload["rotatedDegrees"] = goc_xoay
    # ---- Khối thể thức, phân vùng theo hình học ----
    # Là trường THÊM MỚI: "text" và "lines" giữ nguyên ngữ nghĩa cũ để bộ bóc tách
    # trường và dữ liệu đã lưu không bị ảnh hưởng. Hỏng ở đây thì bỏ trường này
    # đi chứ không được làm hỏng cả lượt OCR.
    if layout_bat:
        try:
            hops = _hops_tu_boxes(img, boxes)
            theo_chi_so = {h.chi_so: h for h in hops}
            for part in kept:
                hop = theo_chi_so.get(part.get("box"))
                if hop is not None:
                    hop.text, hop.prob = part["text"], part["prob"]
            kq = layout.phan_vung(hops, goc_nghieng_trang(boxes))
            payload["layout"] = layout.sang_json(kq, img.shape[1], img.shape[0])
        except Exception as loi:  # noqa: BLE001
            print(f"[ocr-service] Không phân vùng được bố cục: {loi}", flush=True)

    if debug:
        payload["debug"] = {
            "pageWidth": img.shape[1],
            "boxesDetected": len(raw_boxes),
            "kept": kept,
            "dropped": dropped,
        }
    return payload
