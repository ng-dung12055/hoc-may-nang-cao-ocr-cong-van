"""Đợi checkpoint sạch hoàn tất rồi chạy OCR thật trên các PDF metadata đã chọn."""

import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import time

from quet_scan import anh_cua_trang


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def write_json(path, value):
    tmp = path.with_suffix(".dang_ghi")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def check_completion(path, weight):
    if not path.is_file() or not weight.is_file():
        return None
    done = json.loads(path.read_text(encoding="utf-8"))
    if (done.get("status") != "TRAINING_COMPLETED" or done.get("iters") != 12000
            or "new clean retraining" not in done.get("role", "") or done.get("sha256") != sha256(weight)):
        raise ValueError("Checkpoint chưa có hồ sơ đúng 12.000 bước/vai trò/hash")
    return done


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--nguon", type=Path, default=Path("data/metadata_nhan/nguon_trang_soat.json"))
    p.add_argument("--trong-so", type=Path, default=Path("training/ket_qua/sach_20260927/vgg_transformer_hanhchinh_sach_final.pth"))
    p.add_argument("--ra", type=Path, default=Path("data/metadata_nhan/ocr_huan_luyen_sach"))
    p.add_argument("--cho-toi-da-gio", type=float, default=48)
    a = p.parse_args()
    if a.cho_toi_da_gio <= 0:
        raise ValueError("Thời gian chờ phải dương")
    a.ra.mkdir(parents=True, exist_ok=True)
    status_path = a.ra / "tien_do.json"
    import psutil
    if status_path.is_file():
        old = json.loads(status_path.read_text(encoding="utf-8"))
        if psutil.pid_exists(old.get("pid", -1)):
            proc = psutil.Process(old["pid"])
            if any("chuan_bi_ocr_metadata.py" in x for x in proc.cmdline()):
                raise ValueError("Mẻ OCR metadata còn chạy")
    manifest = json.loads(a.nguon.read_text(encoding="utf-8"))
    record = {"schema": "clean-model-metadata-ocr-preparation-v1", "status": "WAITING_FOR_COMPLETED_CHECKPOINT",
              "pid": os.getpid(), "started_at": datetime.now(timezone.utc).isoformat(),
              "source_manifest_sha256": sha256(a.nguon), "bundle_sha256": manifest["bundle_sha256"],
              "documents": len(manifest["records"]), "documents_done": 0, "pages_done": 0,
              "model_role": "clean_retraining", "metadata_metrics_computed": False,
              "note": "OCR thật, chưa có nhãn field gold. Không tự tạo F1 hoặc xác nhận metadata."}
    write_json(status_path, record)
    try:
        deadline = time.monotonic() + a.cho_toi_da_gio * 3600
        while not check_completion(a.trong_so.parent / "hoan_tat_huan_luyen.json", a.trong_so):
            if time.monotonic() >= deadline:
                record.update(status="CHECKPOINT_NOT_READY_WAIT_LIMIT_REACHED")
                write_json(status_path, record)
                return
            pipeline_path = Path("output/huan_luyen_sach/tien_do_pipeline.json")
            if pipeline_path.is_file():
                pipeline = json.loads(pipeline_path.read_text(encoding="utf-8"))
                if pipeline.get("status") == "FAILED_OR_INCOMPLETE":
                    raise ValueError("Mẻ huấn luyện đã dừng: " + pipeline.get("error", ""))
                record["training_status"] = pipeline.get("status")
            record["updated_at"] = datetime.now(timezone.utc).isoformat()
            write_json(status_path, record)
            time.sleep(15)
        if sha256(a.nguon) != record["source_manifest_sha256"]:
            raise ValueError("Manifest đã thay đổi trong khi chờ checkpoint")
        for path, digest in manifest["source_sha256"].items():
            if not Path(path).is_file() or sha256(path) != digest:
                raise ValueError(f"Nguồn đã đổi: {path}")
        binding = {"weights_sha256": sha256(a.trong_so), "model_role": "clean_retraining",
                   "det_side": 960, "crop_margin": .12, "beamsearch": True,
                   "max_width": 512, "device": "cpu", "torch_threads": 2,
                   "source_code_sha256": {str(path): sha256(path) for path in
                      (Path(__file__), Path("services/ocr-service/main.py"), Path("services/ocr-service/layout.py"),
                       Path("services/ocr-service/cat_dong.py"))}}
        record.update(status="OCR_RUNNING", binding=binding)
        write_json(status_path, record)
        os.environ.update(VIETOCR_WEIGHTS=str(a.trong_so.resolve()), VIETOCR_MODEL="vgg_transformer",
                          OCR_DET_SIDE_LEN="960", OCR_CROP_MARGIN="0.12", VIETOCR_BEAMSEARCH="1",
                          OMP_NUM_THREADS="2", MKL_NUM_THREADS="2")
        os.environ.setdefault("TORCH_HOME", str(Path("training/du_lieu/torch_cache").resolve()))
        sys.path.insert(0, str(Path("services/ocr-service").resolve()))
        import main as runtime
        import torch
        import pymupdf
        from starlette.datastructures import UploadFile
        torch.set_num_threads(2)
        runtime.recognizer.model.eval()
        evidence = []
        for row in manifest["records"]:
            code = row["ma_van_ban"]
            pdf = (a.nguon.parent / row["pdf"]).resolve()
            doc_cache = a.ra / "predictions" / code
            doc_cache.mkdir(parents=True, exist_ok=True)
            texts, pages = [], []
            with pymupdf.open(pdf) as doc:
                count = len(doc)
            pdf_hash = sha256(pdf)
            for n in range(count):
                raw, ext = anh_cua_trang(pdf, n)
                expected = {**binding, "pdf_sha256": pdf_hash, "page": n + 1,
                            "image_sha256": hashlib.sha256(raw).hexdigest()}
                page_json = doc_cache / f"trang_{n+1:04d}.json"
                if page_json.is_file():
                    payload = json.loads(page_json.read_text(encoding="utf-8"))
                    if payload.get("_binding") != expected:
                        raise ValueError(f"Cache khác nguồn/mô hình: {page_json}")
                else:
                    upload = UploadFile(file=io.BytesIO(raw), filename=f"trang_{n+1:04d}.{ext}")
                    with torch.inference_mode():
                        payload = runtime._ocr_dong_bo(upload, True, True, True, True, time.time())
                    if not isinstance(payload.get("text"), str):
                        raise ValueError("Runtime không trả trường text")
                    payload["_binding"] = expected
                    write_json(page_json, payload)
                texts.append(payload["text"])
                pages.append({"page": n+1, "json": str(page_json), "sha256": sha256(page_json)})
                record.update(pages_done=record["pages_done"] + 1, current_document=code,
                              current_page=n+1, updated_at=datetime.now(timezone.utc).isoformat())
                write_json(status_path, record)
            out = a.ra / f"{code}.txt"
            text = "\n\n".join(texts) + "\n"
            if out.exists() and out.read_text(encoding="utf-8") != text:
                raise ValueError(f"Không ghi đè đầu ra OCR khác: {out}")
            if not out.exists():
                out.write_text(text, encoding="utf-8")
            evidence.append({"ma_van_ban": code, "pdf_sha256": pdf_hash, "ocr_sha256": sha256(out),
                             "pages": pages})
            record["documents_done"] += 1
            write_json(status_path, record)
            print(f"OCR thật {record['documents_done']}/{record['documents']}: {code}", flush=True)
        record.update(status="OCR_COMPLETED_FIELD_LABEL_REVIEW_PENDING", evidence=evidence,
                      finished_at=datetime.now(timezone.utc).isoformat())
        write_json(status_path, record)
    except Exception as e:
        record.update(status="FAILED_OR_INCOMPLETE", error=str(e), updated_at=datetime.now(timezone.utc).isoformat())
        write_json(status_path, record)
        raise


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
