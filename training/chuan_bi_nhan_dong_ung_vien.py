"""Chạy OCR thật để tạo nhãn dòng NHÁP từ bản chữ từng trang người dùng đã soát."""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import io
import json
import os
from pathlib import Path
import sys
import time

from gom_dong_that import chuan_hoa, gan_nhan_mot_trang
from quet_scan import anh_cua_trang
from tao_nhan_test import tao_hang, viet_html


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def viet_json(path, value):
    tmp = path.with_suffix(".dang_ghi")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ban-soat", type=Path,
                   default=Path("data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab"))
    p.add_argument("--nguon", type=Path, default=Path("data/test_ung_vien/scan_that"))
    p.add_argument("--ra", type=Path, default=Path("data/test_ung_vien/nhan_dong_ung_vien"))
    p.add_argument("--trong-so", type=Path, default=Path("training/du_lieu/trong_so_nen/vgg_transformer.pth"))
    p.add_argument("--so-trang", type=int, default=0, help="0 = toàn bộ; số dương chỉ thử mẻ nhỏ")
    a = p.parse_args()
    if a.so_trang < 0 or not a.trong_so.is_file():
        raise ValueError("Thiếu trọng số nền hoặc số trang không hợp lệ")
    a.ra.mkdir(parents=True, exist_ok=True)
    status_path = a.ra / "tien_do.json"
    if status_path.exists():
        import psutil
        old = json.loads(status_path.read_text(encoding="utf-8"))
        if old.get("pid") != os.getpid() and psutil.pid_exists(old.get("pid", -1)):
            if any("chuan_bi_nhan_dong_ung_vien.py" in x for x in psutil.Process(old["pid"]).cmdline()):
                raise ValueError("Mẻ nhãn dòng còn chạy; không khởi động trùng")
    record = {"schema": "candidate-line-label-preparation-v1", "status": "PREPARING",
              "pid": os.getpid(), "started_at": datetime.now(timezone.utc).isoformat(),
              "human_line_reviewed": False, "frozen_test": False,
              "purpose": "Nhãn căn mốc nháp; không phải kết quả CER/WER và không xác nhận test độc lập",
              "pages_done": 0, "lines": 0, "pages_without_boxes": [],
              "all_lines_require_review": True}
    viet_json(status_path, record)
    try:
        imported_path = a.ban_soat / "bao_cao_nhap.json"
        imported = json.loads(imported_path.read_text(encoding="utf-8"))
        scope = a.ban_soat / "nhan_theo_pham_vi"
        # Hash cache gồm mô hình, nguồn và code; không tái dùng dự đoán khác cấu hình.
        code_paths = [Path(__file__), Path("training/tao_nhan_test.py"),
                      Path("training/gom_dong_that.py"), Path("services/ocr-service/main.py"),
                      Path("services/ocr-service/layout.py"), Path("services/ocr-service/cat_dong.py")]
        config = {"det_side": 960, "crop_margin": .12, "beamsearch": True,
                  "max_width": 512, "device": "cpu", "torch_threads": 2}
        binding = {"weights_sha256": sha256(a.trong_so), "config": config,
                   "code_sha256": {str(x): sha256(x) for x in code_paths}}
        record.update(binding=binding, imported_review_sha256=sha256(imported_path),
                      versions={k: importlib.metadata.version(k) for k in
                                ("torch", "paddlepaddle", "paddleocr", "vietocr")})
        os.environ.update(VIETOCR_WEIGHTS=str(a.trong_so.resolve()), VIETOCR_MODEL="vgg_transformer",
                          OCR_DET_SIDE_LEN="960", OCR_CROP_MARGIN="0.12", VIETOCR_BEAMSEARCH="1",
                          OMP_NUM_THREADS="2", MKL_NUM_THREADS="2")
        os.environ.setdefault("TORCH_HOME", str(Path("training/du_lieu/torch_cache").resolve()))
        sys.path.insert(0, str(Path("services/ocr-service").resolve()))
        import main as runtime
        import torch
        torch.set_num_threads(2)
        from starlette.datastructures import UploadFile
        runtime.recognizer.model.eval()
        rows, page_records = [], []
        stop = False
        for doc in imported["van_ban"]:
            code = doc["ma_van_ban"]
            pdf = a.nguon / code / "ban_quet.pdf"
            if sha256(pdf) != doc["sha256_pdf"]:
                raise ValueError(f"PDF đã đổi: {code}")
            out = a.ra / code
            out.mkdir(exist_ok=True)
            for pg in doc["pages"]:
                n = pg["page"]
                if pg.get("reviewed") is not True:
                    raise ValueError(f"Trang chưa được soát chữ: {code}/{n}")
                gold = scope / code / "ban_chuan_trang" / f"trang_{n:04d}.txt"
                raw, ext = anh_cua_trang(pdf, n - 1)
                page_path = out / f"trang_{n:04d}.{ext}"
                if page_path.exists() and sha256(page_path) != hashlib.sha256(raw).hexdigest():
                    raise ValueError(f"Ảnh trang cache đã đổi: {page_path}")
                if not page_path.exists():
                    page_path.write_bytes(raw)
                json_path = out / f"trang_{n:04d}.json"
                expected = {**binding, "image_sha256": hashlib.sha256(raw).hexdigest(),
                            "pdf_sha256": sha256(pdf), "page_gold_sha256": sha256(gold)}
                if json_path.exists():
                    payload = json.loads(json_path.read_text(encoding="utf-8"))
                    if payload.get("_binding") != expected:
                        raise ValueError(f"Cache không khớp nguồn/cấu hình: {json_path}")
                else:
                    upload = UploadFile(file=io.BytesIO(raw), filename=page_path.name)
                    with torch.inference_mode():
                        payload = runtime._ocr_dong_bo(upload, True, True, True, True, time.time())
                    if "kept" not in payload.get("debug", {}):
                        raise ValueError("Runtime thiếu debug.kept; không tạo nhãn bằng text đơn thuần")
                    payload["_binding"] = expected
                    viet_json(json_path, payload)
                text = chuan_hoa(gold.read_text(encoding="utf-8"))
                assigned, _, _ = gan_nhan_mot_trang(payload, text, 0, lech_toi_da=float("inf"))
                new_rows = tao_hang(page_path, payload, assigned, out, n, .12)
                # Nhãn từng trang đã soát không đồng nghĩa căn mốc từng crop đã đúng.
                for row in new_rows:
                    row["co_can_soat"] = 1
                rows.extend(new_rows)
                if not new_rows:
                    record["pages_without_boxes"].append({"ma_van_ban": code, "trang": n})
                page_records.append({"ma_van_ban": code, "trang": n, "lines": len(new_rows),
                                     "gold_path": str(gold), "gold_sha256": sha256(gold),
                                     "ocr_path": str(json_path), "ocr_sha256": sha256(json_path)})
                record.update(pages_done=len(page_records), lines=len(rows),
                              current_document=code, current_page=n,
                              updated_at=datetime.now(timezone.utc).isoformat())
                viet_json(status_path, record)
                print(f"{code} trang {n}: {len(new_rows)} dòng nháp; tổng {len(rows)}", flush=True)
                if a.so_trang and len(page_records) >= a.so_trang:
                    stop = True
                    break
            if stop:
                break
        # Chỉ ghi nháp riêng, không ghi đè TSV của tập chính thức hoặc bản soát gốc.
        with (a.ra / "nhan_dong_NHAP.tsv").open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f, delimiter="\t", lineterminator="\n")
            writer.writerow(["anh_dong", "nhan", "co_can_soat"])
            writer.writerows([r["anh"].relative_to(a.ra).as_posix(), r["nhan"], 1] for r in rows)
        viet_html(a.ra / "soat_nhan.html", rows, a.ra)
        record.update(status="PARTIAL_DRAFT_PREPARED" if stop else "DRAFT_PREPARED_REVIEW_REQUIRED",
                      page_records=page_records, finished_at=datetime.now(timezone.utc).isoformat(),
                      labels_sha256=sha256(a.ra / "nhan_dong_NHAP.tsv"))
        viet_json(status_path, record)
    except Exception as e:
        record.update(status="FAILED_OR_INCOMPLETE", error=str(e), updated_at=datetime.now(timezone.utc).isoformat())
        viet_json(status_path, record)
        raise


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
