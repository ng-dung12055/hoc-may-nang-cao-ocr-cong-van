"""Quét/cắt dòng HUẤN LUYỆN từ 25 văn bản cũ, dành riêng dev và test mới."""

import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import time

from bo_du_lieu_chuan import cap_pdf_txt
from chia_tap import KIEM_DINH
from gom_dong_that import chuan_hoa, gan_nhan_mot_trang, cat_anh, LECH_TOI_DA
from loai_tru_corpus import BoLocDong, tep_loai_tru
from quet_scan import anh_cua_trang


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def viet_json(p, obj):
    tmp = p.with_suffix(".dang_ghi")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--ra", type=Path, default=Path("training/du_lieu/huan_luyen_sach_20260927"))
    a.add_argument("--loai-tru", type=Path, default=Path("data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi"))
    a.add_argument("--trong-so-nen", type=Path, default=Path("training/du_lieu/trong_so_nen/vgg_transformer.pth"))
    a.add_argument("--so-trang", type=int, default=0, help="0: mọi trang; số khác chỉ tạo mẻ chuẩn bị nhỏ, không gọi là mẻ đầy đủ")
    args = a.parse_args()
    if not args.trong_so_nen.is_file() or args.trong_so_nen.stat().st_size < 1_000_000:
        raise ValueError("Thiếu checkpoint nền thật")
    args.ra.mkdir(parents=True, exist_ok=True)
    sources = tep_loai_tru([args.loai_tru])
    loc = BoLocDong(sources)
    manifest = {"weights_sha256": sha256(args.trong_so_nen), "reserved_label_sha256": {str(p): sha256(p) for p in sources},
                "config": {"det_side": 960, "crop_margin": .12, "beam": False, "label_max_deviation": LECH_TOI_DA},
                "purpose": "Training data preparation; no new test images opened or tuned on"}
    run_file = args.ra / "nguon_anh_that.json"
    if run_file.exists() and json.loads(run_file.read_text(encoding="utf-8")) != manifest:
        raise ValueError("Nguồn/cấu hình mẻ đã thay đổi; chọn thư mục mới thay vì dùng cache khác")
    viet_json(run_file, manifest)
    cache = args.ra / "quet_that"
    images = args.ra / "anh_that"
    cache.mkdir(exist_ok=True)
    images.mkdir(exist_ok=True)
    import fitz
    caps = [c for c in cap_pdf_txt() if c["ma"].replace("/", "-") not in KIEM_DINH]
    if len(caps) != 25:
        raise ValueError(f"Dự kiến 25 văn bản huấn luyện riêng, thực tế {len(caps)}; dừng để kiểm tra")
    os.environ.update(VIETOCR_WEIGHTS=str(args.trong_so_nen.resolve()), VIETOCR_BEAMSEARCH="0",
                      OCR_DET_SIDE_LEN="960", OCR_CROP_MARGIN="0.12", OMP_NUM_THREADS="4")
    os.environ.setdefault("TORCH_HOME", str(Path("training/du_lieu/torch_cache").resolve()))
    sys.path.insert(0, str(Path("services/ocr-service").resolve()))
    import main as runtime
    import cv2
    import numpy as np
    import torch
    from starlette.datastructures import UploadFile
    torch.set_num_threads(4)
    if torch.cuda.is_available():
        runtime.recognizer.config["device"] = "cuda"
        runtime.recognizer.model.to("cuda")
    status = {"schema": "clean-real-training-preparation-v1", "started_at": datetime.now(timezone.utc).isoformat(),
              "status": "PREPARING", "documents": 25, "pages_done": 0, "kept_lines": 0, "excluded_reserved_lines": 0,
              "device_recognition": runtime.recognizer.config["device"], "max_pages_per_document": args.so_trang,
              "scope": "Old training documents only; development documents and new candidate images excluded", "per_document": []}
    rows = []
    for c in caps:
        code = c["ma"].replace("/", "-")
        folder = cache / code
        folder.mkdir(exist_ok=True)
        gold = chuan_hoa(c["txt"].read_text(encoding="utf-8-sig", errors="replace"))
        with fitz.open(c["pdf"]) as doc:
            count = min(len(doc), args.so_trang) if args.so_trang else len(doc)
        pos, misses, advance, anchored = 0, 0, 0., 0
        doc_rows, blocked = 0, 0
        for i in range(count):
            raw, ext = anh_cua_trang(c["pdf"], i)
            input_hash = hashlib.sha256(raw).hexdigest()
            raw_file = folder / f"trang_{i+1:04d}.{ext}"
            payload_file = folder / f"trang_{i+1:04d}.json"
            if payload_file.exists():
                payload = json.loads(payload_file.read_text(encoding="utf-8"))
                if payload.get("_input_sha256") != input_hash or payload.get("_weights_sha256") != manifest["weights_sha256"]:
                    raise ValueError(f"Cache không khớp nguồn/model: {payload_file}")
            else:
                upload = UploadFile(file=io.BytesIO(raw), filename=raw_file.name)
                payload = runtime._ocr_dong_bo(upload, True, True, False, True, time.time())
                payload.update(_input_sha256=input_hash, _weights_sha256=manifest["weights_sha256"])
                viet_json(payload_file, payload)
            if not raw_file.exists():
                raw_file.write_bytes(raw)
            assigned, new_pos, ok = gan_nhan_mot_trang(payload, gold, pos,
                lech_toi_da=LECH_TOI_DA, he_so_cua_so=1 + misses)
            if ok:
                if new_pos > pos:
                    anchored += 1
                    advance += (new_pos - pos - advance) / anchored
                pos, misses = new_pos, 0
            else:
                misses += 1
                pos += int(advance) if anchored else 0
            image = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
            if image is None:
                raise ValueError(f"Không đọc được ảnh nguồn: {raw_file}")
            rotation = payload.get("rotatedDegrees", 0)
            if rotation:
                if rotation not in (90, 270):
                    raise ValueError("Góc xoay mới chưa được hỗ trợ; không cắt nhầm hệ tọa độ")
                image = cv2.rotate(image, cv2.ROTATE_90_COUNTERCLOCKWISE if rotation == 90 else cv2.ROTATE_90_CLOCKWISE)
            for n, m in enumerate(assigned):
                if loc.trung(m["nhan"]):
                    blocked += 1
                    continue
                crop = cat_anh(image, m["khung"]["quad"], .12)
                if crop is None:
                    continue  # Lọc cho HUẤN LUYỆN theo pipeline cũ, không lọc test.
                name = f"{code}_{i+1:04d}_{n:04d}.jpg"
                success, buf = cv2.imencode(".jpg", crop, [cv2.IMWRITE_JPEG_QUALITY, 95])
                if not success:
                    raise ValueError(f"Không mã hóa được crop: {name}")
                (images / name).write_bytes(buf.tobytes())
                rows.append(f"{name}\t{m['nhan']}")
                doc_rows += 1
            status["pages_done"] += 1
            status["kept_lines"] = len(rows)
            status["current_document"] = code
            status["current_page"] = i+1
            status["excluded_reserved_lines"] = sum(x["excluded_reserved_lines"] for x in status["per_document"]) + blocked
            viet_json(args.ra / "tien_do_anh_that.json", status)
            print(f"{code} trang {i+1}/{count}: {len(rows)} dòng giữ", flush=True)
        status["per_document"].append({"code": code, "pages": count, "kept_lines": doc_rows,
                "excluded_reserved_lines": blocked, "pdf_sha256": sha256(c["pdf"]), "txt_sha256": sha256(c["txt"])})
    if not rows:
        raise ValueError("Chưa có ảnh dòng hợp lệ; không huấn luyện bằng nhãn rỗng")
    (images / "nhan.tsv").write_text("\n".join(rows) + "\n", encoding="utf-8")
    status.update(status="PREPARATION_COMPLETED" if not args.so_trang else "PARTIAL_PREPARATION_COMPLETED",
                  finished_at=datetime.now(timezone.utc).isoformat(), annotation_sha256=sha256(images / "nhan.tsv"))
    viet_json(args.ra / "tien_do_anh_that.json", status)


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (ValueError, OSError) as e:
        sys.exit(str(e))
