"""Thử runtime thật trên ảnh tạo riêng; không tạo kết quả benchmark cho bài báo."""

import argparse
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import io
import json
import os
from pathlib import Path
import sys
import time


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--trong-so", type=Path, default=Path("training/du_lieu/trong_so_nen/vgg_transformer.pth"))
    a.add_argument("--ra", type=Path, default=Path("output/runtime_ocr"))
    args = a.parse_args()
    if not args.trong_so.is_file() or args.trong_so.stat().st_size < 1_000_000:
        raise ValueError("Thiếu trọng số thật; không thử bằng con trỏ LFS")
    args.ra.mkdir(parents=True, exist_ok=True)
    packages = ("torch", "torchvision", "paddlepaddle", "paddleocr", "vietocr", "numpy", "fastapi")
    versions = {p: importlib.metadata.version(p) for p in packages}
    # Cố định đúng cấu hình hiện có; không mở dữ liệu kiểm tra hay chỉnh luật.
    os.environ.update(VIETOCR_WEIGHTS=str(args.trong_so.resolve()), VIETOCR_MODEL="vgg_transformer",
                      OCR_DET_SIDE_LEN="960", OCR_CROP_MARGIN="0.12", VIETOCR_BEAMSEARCH="1")
    os.environ.setdefault("TORCH_HOME", str(Path("training/du_lieu/torch_cache").resolve()))
    sys.path.insert(0, str(Path("services/ocr-service").resolve()))
    import main as runtime
    from PIL import Image, ImageDraw, ImageFont
    from starlette.datastructures import UploadFile
    image = Image.new("RGB", (900, 220), "white")
    font_path = Path(r"C:\Windows\Fonts\times.ttf")
    if not font_path.is_file():
        raise ValueError("Thiếu font Times New Roman cho ảnh thử; chỉ hỗ trợ lệnh Windows này")
    content = "Kiểm tra môi trường OCR"
    font = ImageFont.truetype(str(font_path), 42)
    ImageDraw.Draw(image).text((40, 80), content, font=font, fill="black")
    sample = args.ra / "anh_thu_runtime.png"
    image.save(sample)
    upload = UploadFile(file=io.BytesIO(sample.read_bytes()), filename=sample.name)
    prediction = runtime._ocr_dong_bo(upload, True, True, True, True, time.time())
    if not prediction.get("text", "").strip():
        raise ValueError("Runtime không trả chữ trên ảnh thử; xem log để xử lý môi trường")
    record = {"schema": "ocr-runtime-smoke-v1", "status": "RUNTIME_EXECUTED_ON_SEPARATE_GENERATED_SAMPLE",
              "generated_at": datetime.now(timezone.utc).isoformat(), "python": sys.version,
              "executable": sys.executable, "versions": versions,
              "purpose": "Environment smoke check only. No test documents opened; no CER/WER/F1 benchmark.",
              "weights": str(args.trong_so), "weights_sha256": sha256(args.trong_so),
              "model_role": "baseline; not the missing fine-tuned run 2",
              "config": {"det_side": 960, "crop_margin": 0.12, "beam_search": True, "max_width": 512, "device": "cpu"},
              "image": str(sample), "image_sha256": sha256(sample), "printed_text": content,
              "raw_prediction": prediction,
              "source_sha256": {str(p): sha256(p) for p in (Path(__file__), Path("services/ocr-service/main.py"),
                      Path("services/ocr-service/cat_dong.py"), Path("services/ocr-service/layout.py"),
                      Path("services/ocr-service/requirements.txt"), Path("services/ocr-service/Dockerfile"))}}
    output = args.ra / "kiem_tra_runtime.json"
    output.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    # uv venv có thể không kèm pip; đọc phiên bản trực tiếp từ metadata đã cài.
    freeze = sorted(f"{d.metadata['Name']}=={d.version}" for d in importlib.metadata.distributions())
    (args.ra / "requirements_thuc_te.txt").write_text("\n".join(freeze) + "\n", encoding="utf-8")
    print(f"Runtime thật trả chữ: {prediction['text']}")
    print(f"Chứng cứ môi trường, không phải kết quả thực nghiệm: {output}")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (ValueError, OSError, importlib.metadata.PackageNotFoundError) as e:
        sys.exit(str(e))
