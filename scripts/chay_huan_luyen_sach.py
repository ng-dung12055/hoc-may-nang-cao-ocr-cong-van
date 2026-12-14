"""Theo dõi quét train đã chạy, tự huấn luyện khi đầy đủ; ghi trạng thái thật."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def write_json(path, value):
    tmp = path.with_suffix(".dang_ghi")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--pid-chuan-bi", type=int, required=True)
    args = a.parse_args()
    import psutil
    root = Path("training/du_lieu/huan_luyen_sach_20260927")
    out = Path("output/huan_luyen_sach")
    out.mkdir(parents=True, exist_ok=True)
    pidfile = out / "tien_do_pipeline.json"
    if pidfile.exists():
        old = json.loads(pidfile.read_text(encoding="utf-8"))
        if old.get("supervisor_pid") and psutil.pid_exists(old["supervisor_pid"]):
            raise ValueError("Pipeline này còn chạy; không khởi động mẻ trùng")
    if not psutil.pid_exists(args.pid_chuan_bi):
        raise ValueError("Không thấy tiến trình chuẩn bị đã chỉ định")
    preparer = psutil.Process(args.pid_chuan_bi)
    if not any("chuan_bi_anh_that_sach.py" in x for x in preparer.cmdline()):
        raise ValueError("PID không phải script chuẩn bị ảnh thật")
    probe = json.loads(Path("output/runtime_ocr/thu_lo_24.json").read_text(encoding="utf-8"))
    if probe["status"] != "ONE_TRAINER_STEP_PASSED":
        raise ValueError("Lô 24 chưa qua thử VRAM; không tự giảm lô")
    reserved = root / "nguon_anh_that.json"
    record = {"schema": "clean-retraining-pipeline-v1", "status": "WAITING_FOR_TRAINING_IMAGES",
              "started_at": datetime.now(timezone.utc).isoformat(), "supervisor_pid": psutil.Process().pid,
              "preparation_pid": args.pid_chuan_bi, "role": "new clean retraining, not historical run 2",
              "user_authorization": "chưa có làm giúp tôi", "test_images_not_used_for_model_selection": True,
              "training_config": {"iterations": 12000, "batch_size": 24, "max_lr": 3e-5, "seed": 20260811},
              "sha256_nguon_anh_that": sha256(reserved),
              "hashes": {str(p): sha256(p) for p in (root / "corpus.txt", root / "tong_hop/nhan.tsv",
                       root / "tong_hop/bao_cao_loai_tru.json", Path("training/tinh_chinh.py"),
                       Path("training/chuan_bi_anh_that_sach.py"), Path("services/ocr-service/cau_hinh/base.yml"),
                       Path("services/ocr-service/cau_hinh/vgg-transformer.yml"))}}
    write_json(pidfile, record)
    try:
        while True:
            status_file = root / "tien_do_anh_that.json"
            status = json.loads(status_file.read_text(encoding="utf-8")) if status_file.exists() else {}
            record["preparation"] = status
            record["updated_at"] = datetime.now(timezone.utc).isoformat()
            write_json(pidfile, record)
            if status.get("status") == "PREPARATION_COMPLETED":
                if status.get("max_pages_per_document") != 0 or len(status.get("per_document", [])) != 25:
                    raise ValueError("Chưa phải mẻ đầy đủ của 25 văn bản train")
                break
            if not psutil.pid_exists(args.pid_chuan_bi) or psutil.Process(args.pid_chuan_bi).create_time() != preparer.create_time():
                raise ValueError("Chuẩn bị ảnh đã dừng trước khi hoàn tất; xem log chuan_bi_anh_that.log")
            time.sleep(10)
        if sha256(reserved) != record["sha256_nguon_anh_that"]:
            raise ValueError("Nguồn loại trừ đã đổi giữa mẻ; không tự train trên cache khác")
        held = json.loads(reserved.read_text(encoding="utf-8"))
        for path, digest in held["reserved_label_sha256"].items():
            if sha256(path) != digest:
                raise ValueError(f"Nhãn dành riêng đã đổi trong khi quét train: {path}")
        for path, digest in record["hashes"].items():
            if sha256(path) != digest:
                raise ValueError(f"Đầu vào/mã huấn luyện đã đổi giữa mẻ: {path}")
        labels = root / "anh_that/nhan.tsv"
        record["hashes"][str(labels)] = sha256(labels)
        final = Path("training/ket_qua/sach_20260927/vgg_transformer_hanhchinh_sach_final.pth")
        if final.exists():
            raise ValueError("Checkpoint đích đã có; không ghi đè")
        command = [sys.executable, "-u", "training/tinh_chinh.py", "--that", str(root / "anh_that"),
                   "--tong-hop", str(root / "tong_hop"), "--gop", str(root / "gop"),
                   "--ra", "training/ket_qua/sach_20260927", "--cau-hinh-goc", "services/ocr-service/cau_hinh",
                   "--trong-so-nen", "training/du_lieu/trong_so_nen/vgg_transformer.pth",
                   "--ten-bo", "hanhchinh_sach_20260927", "--loai-tru",
                   "data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/nhan_theo_pham_vi",
                   "--so-buoc", "12000", "--lo", "24", "--toc-do-hoc", "3e-5", "--hat-giong", "20260811"]
        record.update(status="TRAINING_RUNNING", training_command=command)
        with (out / "huan_luyen.log").open("wb") as log:
            child = subprocess.Popen(command, stdout=log, stderr=subprocess.STDOUT)
            record["training_pid"] = child.pid
            write_json(pidfile, record)
            while child.poll() is None:
                p = Path("training/ket_qua/sach_20260927/tien_do_huan_luyen.json")
                if p.exists():
                    record["training_progress"] = json.loads(p.read_text(encoding="utf-8"))
                record["updated_at"] = datetime.now(timezone.utc).isoformat()
                write_json(pidfile, record)
                time.sleep(10)
        if child.returncode != 0 or not final.is_file():
            raise ValueError(f"Huấn luyện chưa hoàn tất, exit {child.returncode}; không có checkpoint cuối")
        done = json.loads(Path("training/ket_qua/sach_20260927/hoan_tat_huan_luyen.json").read_text(encoding="utf-8"))
        if done["iters"] != 12000 or done["sha256"] != sha256(final):
            raise ValueError("Hồ sơ hoàn tất không khớp checkpoint")
        record.update(status="TRAINING_COMPLETED_EVALUATION_PENDING", completion=done,
                      finished_at=datetime.now(timezone.utc).isoformat())
        write_json(pidfile, record)
        (out / "BAO_CAO_HOAN_TAT.md").write_text(
            f"# Hoàn tất mẻ huấn luyện mới\n\nCheckpoint: `{final}`.\n\nSHA-256: `{done['sha256']}`.\n\n"
            "12.000 bước, lô 24, max LR 3e-5, seed 20260811. Đây là huấn luyện lại sạch, không phải lần 2 lịch sử.\n\n"
            "Chưa có kết quả CER/WER/F1 độc lập: cần nhãn test đã chốt và >=50 nhãn metadata. Không tự cập nhật số trong bài.\n",
            encoding="utf-8")
    except Exception as e:
        record.update(status="FAILED_OR_INCOMPLETE", error=str(e), updated_at=datetime.now(timezone.utc).isoformat())
        write_json(pidfile, record)
        raise


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
