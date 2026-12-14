FROM python:3.10-slim

# APT PHẢI CHỊU ĐƯỢC ĐƯỜNG TRUYỀN KÉM — bước này hay hỏng nhất trên máy mới.
#
# Đo được trên một máy thật: bản dựng đổ với 19.414 dòng "W: Tried to start delayed
# item http://deb.debian.org/..." dồn hết vào cùng MỘT giây. Đó là dấu hiệu apt đang
# quay trong vòng thử lại chứ không phải đang tải: nó mở nhiều kết nối song song,
# một số treo (thường do IPv6 thông tên miền nhưng không đi được), và hàng đợi kẹt.
#
#   ForceIPv4          bỏ hẳn nhánh IPv6 nửa vời, nguyên nhân phổ biến nhất
#   Retries            hỏng một gói thì thử lại, thay vì đổ cả bản dựng
#   Timeout            treo thì buông sau 30 giây, không ôm mãi
#   Queue-Mode access  mỗi máy chủ một kết nối, hết cảnh hàng đợi kẹt
RUN printf 'Acquire::ForceIPv4 "true";\nAcquire::Retries "5";\nAcquire::http::Timeout "30";\nAcquire::https::Timeout "30";\nAcquire::Queue-Mode "access";\n' \
      > /etc/apt/apt.conf.d/99-mang-kem

# OpenCV (paddleocr kéo theo opencv-python) cần libgl/libglib trong image slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Torch bản CPU cài riêng trước để tránh kéo wheel CUDA nhiều GB.
#
# PHẢI có --extra-index-url trỏ về PyPI. `--index-url` THAY THẾ HẲN nguồn mặc định,
# nên khi pip cần một gói phụ trợ để dựng (flit_core, setuptools…) mà kho của
# PyTorch không có, nó báo "No matching distribution found for flit_core" rồi đổ cả
# bản dựng. Đo được: dựng lại ảnh này từ đầu KHÔNG BAO GIỜ thành công — máy nào
# chạy được là nhờ ảnh cũ còn nằm trong cache, nên lỗi chỉ lộ ra đúng trên MÁY MỚI,
# lẫn vào giữa những lỗi mạng và rất khó nhận ra.
RUN pip install --no-cache-dir torch==2.3.1 torchvision==0.18.1 \
    --index-url https://download.pytorch.org/whl/cpu \
    --extra-index-url https://pypi.org/simple

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# PaddlePaddle cần OpenMP runtime (libgomp) — cài sau các layer pip để giữ cache
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Cấu hình vietocr nhúng vào ẢNH — chép TRƯỚC bước hâm nóng vì bước ấy cũng cần.
#
# `Cfg.load_config_from_name()` tải base.yml + <mô hình>.yml từ vocr.vn và không
# cache. Chứng thư TLS của trang đó đã hết hạn, nên nó làm đổ CẢ HAI chỗ: bản dựng
# (bước hâm nóng dưới đây) và mỗi lần container khởi động. Hai tệp trong cau_hinh/
# đã đối chiếu TỪNG BYTE với bản vocr.vn đang phục vụ — hành vi y nguyên, chỉ khác
# là không cần mạng.
COPY cau_hinh ./cau_hinh

# Tải sẵn trọng số model lúc build để container khởi động nhanh và chạy offline.
# - PaddleOCR DB detector (~4MB)  - VietOCR vgg_transformer (~150MB)
#
# Chữ "offline" trước đây KHÔNG đúng: trọng số thì có sẵn, nhưng cấu hình vẫn gọi
# ra vocr.vn ở mỗi lần khởi động. Nay mới thật là offline.
ARG VIETOCR_MODEL=vgg_transformer
RUN python - <<'EOF'
import numpy as np
from paddleocr import PaddleOCR
det = PaddleOCR(lang="en", use_angle_cls=False, show_log=False)
det.ocr(np.full((64, 256, 3), 255, dtype=np.uint8), det=True, rec=False, cls=False)
import os, yaml
from vietocr.tool.config import Cfg, url_config
from vietocr.tool.predictor import Predictor
ten = os.environ.get("VIETOCR_MODEL", "vgg_transformer")
hop = {}
for f in ("base.yml", url_config[ten]):
    with open(os.path.join("/app/cau_hinh", f), encoding="utf-8") as fh:
        hop.update(yaml.safe_load(fh) or {})
cfg = Cfg(hop)
cfg["device"] = "cpu"
# Ham nong trong so la VIEC TOT THI LAM, khong phai dieu kien cua ban dung.
#
# Cau hinh goc tro trong so ve vocr.vn, va chung thu cua trang do da het han — buoc
# nay vi the lam DO CA BAN DUNG. Ma tren may chu no con chang duoc dung: production
# gan ban trong so da tinh chinh rieng qua VIETOCR_WEIGHTS, nen ban tai ve o day bi
# bo qua hoan toan. De mot thu khong ai dung chan ban dung la danh doi sai.
try:
    Predictor(cfg)
    print("Model weights cached.")
except Exception as loi:
    print(f"[build] KHONG ham nong duoc trong so ({type(loi).__name__}: {loi})", flush=True)
    print("[build] Bo qua: production dung trong so tinh chinh gan qua VIETOCR_WEIGHTS.", flush=True)
EOF

# Chép ĐỦ mọi module của dịch vụ. Thiếu một tệp ở đây thì container không hỏng
# lúc build mà crash-loop lúc khởi động ("ModuleNotFoundError: No module named
# 'cat_dong'"), tức lỗi chỉ lộ ra khi dịch vụ đã lên môi trường chạy. Thêm module
# mới vào services/ocr-service phải thêm tên vào đây.
COPY main.py layout.py cat_dong.py ./

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
