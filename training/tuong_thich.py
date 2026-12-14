"""Vá tương thích để vietocr 0.3.13 chạy được trên Python 3.14 + NumPy 2.

NHẬP TỆP NÀY TRƯỚC KHI NHẬP vietocr, nếu không sẽ vỡ ngay ở dòng import.

Vì sao phải vá: vietocr kéo theo imgaug (bản cuối 2020, không còn ai bảo trì) mà
imgaug đọc `np.sctypes` — thứ NumPy đã bỏ ở bản 2.0. Trong khi Python 3.14 lại
không có bánh xe NumPy 1.x nào, nên không thể lùi NumPy để né. Ba đường đi được:

  · Lùi Python xuống 3.12 — phải cài thêm một bản Python nữa lên máy.
  · Bỏ Trainer của vietocr, tự viết vòng huấn luyện — mất luôn những chi tiết đã
    được hiệu chỉnh sẵn (làm mượt nhãn, lịch tốc độ học), dễ ra kết quả kém hơn
    mà không biết vì sao.
  · Trả lại đúng cái hằng số đã bị bỏ. `np.sctypes` chỉ là một từ điển liệt kê
    các kiểu số — dựng lại được chính xác, không đoán gì cả.

Chọn cách thứ ba: nhỏ nhất, và nằm gọn một chỗ có ghi lý do thay vì rải rác.
"""
import sys

# Console Windows mặc định dùng bảng mã cp1252, in tiếng Việt là vỡ ngay.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import numpy as np

# Đúng nội dung của numpy.sctypes trước bản 2.0. Chỉ đặt khi thiếu, để ngày nào
# NumPy trả lại (hoặc imgaug được sửa) thì bản gốc vẫn được ưu tiên.
if not hasattr(np, "sctypes"):
    np.sctypes = {
        "int": [np.int8, np.int16, np.int32, np.int64],
        "uint": [np.uint8, np.uint16, np.uint32, np.uint64],
        "float": [np.float16, np.float32, np.float64],
        "complex": [np.complex64, np.complex128],
        "others": [bool, object, bytes, str, np.void],
    }

# NumPy 2 cũng bỏ các bí danh kiểu cũ; imgaug và một vài gói đời trước còn dùng.
for ten, that in (("bool8", np.bool_), ("object0", object), ("str0", np.str_),
                  ("bytes0", np.bytes_), ("void0", np.void)):
    if not hasattr(np, ten):
        setattr(np, ten, that)

# np.fromstring dạng nhị phân bị bỏ ở NumPy 2. vietocr dùng nó để đọc ảnh khi dựng
# kho lmdb (create_dataset.py), nên không vá là không huấn luyện được — mà lỗi chỉ
# nổ ra sau khi đã nạp xong mô hình và bắt đầu đóng gói dữ liệu.
#
# Chỉ chuyển hướng đúng dạng NHỊ PHÂN sang frombuffer, là dạng thay thế mà chính
# NumPy chỉ ra. Dạng còn lại (đọc số từ chuỗi văn bản, có tham số sep) vẫn để nguyên
# cho bản gốc xử lý — hai dạng này khác hẳn nhau, gộp chung là sinh lỗi âm thầm.
_fromstring_goc = getattr(np, "fromstring", None)
if _fromstring_goc is not None:
    def _fromstring(chuoi, dtype=float, count=-1, sep="", **kw):  # noqa: ANN001
        if sep == "" and isinstance(chuoi, (bytes, bytearray, memoryview)):
            return np.frombuffer(chuoi, dtype=dtype, count=count, **kw)
        return _fromstring_goc(chuoi, dtype=dtype, count=count, sep=sep, **kw)

    np.fromstring = _fromstring


def kiem_tra() -> None:
    """Nhập thử toàn bộ chuỗi phụ thuộc, báo ngay nếu môi trường chưa đủ."""
    import torch
    from vietocr.tool.config import Cfg  # noqa: F401
    from vietocr.model.trainer import Trainer  # noqa: F401
    from vietocr.tool.predictor import Predictor  # noqa: F401
    print(f"torch {torch.__version__} · CUDA {torch.cuda.is_available()}"
          f"{' · ' + torch.cuda.get_device_name(0) if torch.cuda.is_available() else ''}")
    print("vietocr nạp đầy đủ.")


if __name__ == "__main__":
    kiem_tra()
