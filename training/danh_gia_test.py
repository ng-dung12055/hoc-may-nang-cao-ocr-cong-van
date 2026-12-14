"""Đánh giá mô hình nền và lần 2 trên tập đã đóng băng, không sửa mô hình/nhãn."""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys

from chi_so_test import (bootstrap_van_ban, cer_khong_thu_tu, chuan_hoa,
                        dem_dong, tong_hop)
from kiem_tra_trung_lap import doc_van_ban
from quet_scan import anh_cua_trang
from vung_bo_qua import phan_loai_khung


def sha256(tep):
    return hashlib.sha256(Path(tep).read_bytes()).hexdigest()


def nap_tap(root: Path) -> tuple:
    docs = doc_van_ban(root)
    if len(docs) < 10:
        raise ValueError(f"Cần ít nhất 10 văn bản đã chốt; hiện có {len(docs)}")
    frozen = root / "dong_bang.json"
    if not frozen.is_file():
        raise ValueError("Thiếu dong_bang.json xác nhận phạm vi và danh sách nhãn")
    freeze = json.loads(frozen.read_text(encoding="utf-8"))
    for k in ("nhan_dong_da_soat", "pham_vi_trang_da_chot", "trung_lap_da_ra_soat"):
        if freeze.get(k) is not True:
            raise ValueError(f"Chưa xác nhận {k}")
    if freeze.get("da_dung_de_dieu_chinh_mo_hinh_hoac_luat") is not False:
        raise ValueError("Tập test chưa được xác nhận không dùng để điều chỉnh mô hình/luật")
    inputs = freeze.get("sha256_tep", {})
    if not isinstance(inputs, dict) or not inputs:
        raise ValueError("Thiếu SHA-256 của dữ liệu đã đóng băng")
    for name, expected in inputs.items():
        p = (root / name).resolve()
        if not p.is_relative_to(root.resolve()) or not p.is_file() or sha256(p) != expected:
            raise ValueError(f"Tệp đóng băng đã thay đổi hoặc không hợp lệ: {name}")
    line_file = root / "nhan_dong.tsv"
    if "nhan_dong.tsv" not in inputs:
        raise ValueError("nhan_dong.tsv chưa được đóng băng")
    with line_file.open(encoding="utf-8-sig", newline="") as f:
        lines = list(csv.DictReader(f, delimiter="\t"))
    if not lines:
        raise ValueError("Chưa có nhãn dòng")
    codes = {p.parent.name for p, _ in docs}
    seen = set()
    for line in lines:
        name = line["anh_dong"]
        p = (root / name).resolve()
        if (name in seen or not p.is_relative_to(root.resolve()) or not p.is_file()
                or name not in inputs or name.split("/")[0] not in codes):
            raise ValueError(f"Ảnh dòng chưa đóng băng/không hợp lệ/trùng: {name}")
        seen.add(name)
        if line["co_can_soat"] != "0" or not chuan_hoa(line["nhan"]):
            raise ValueError(f"Nhãn dòng còn cần soát: {name}")
    import fitz
    for gold, meta in docs:
        code = meta["ma_van_ban"]
        names = [f"{code}/ban_chuan.txt", f"{code}/thong_tin.json"]
        pdf = gold.parent / "ban_quet.pdf"
        if pdf.is_file():
            with fitz.open(pdf) as d:
                names += [f"{code}/ban_quet.pdf"] + [
                    f"{code}/ban_chuan_trang/trang_{i+1:04d}.txt" for i in range(len(d))]
        else:
            images = sorted(p for p in gold.parent.glob("anh_*")
                            if p.suffix.lower() in (".png", ".jpg", ".jpeg"))
            names += [p.relative_to(root).as_posix() for p in images] + [
                f"{code}/ban_chuan_trang/trang_{i+1:04d}.txt" for i in range(len(images))]
        if any(name not in inputs for name in names):
            raise ValueError(f"{code}: nguồn, metadata hoặc nhãn từng trang chưa đóng băng")
    mask_file = root / "vung_bo_qua.json"
    if mask_file.exists() and "vung_bo_qua.json" not in inputs:
        raise ValueError("Vùng loại trừ chưa đóng băng")
    masks = json.loads(mask_file.read_text(encoding="utf-8"))["vung"] if mask_file.exists() else []
    return docs, lines, freeze, masks


def du_doan_trang(runtime, data: bytes, filename: str) -> dict:
    from starlette.datastructures import UploadFile
    import time
    upload = UploadFile(file=io.BytesIO(data), filename=filename)
    return runtime._ocr_dong_bo(upload, True, True, True, True, time.time())


def van_ban_trang(payload: dict, masks: list[dict]) -> tuple[str, list[str]]:
    """Lọc theo hình học trước khi dựng lại thứ tự đọc; không lọc theo độ đúng chữ."""
    from copy import deepcopy
    spec = importlib.util.spec_from_file_location("do_cer_test", "services/ocr-service/tests/do_cer.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    layout = deepcopy(payload.get("layout") or {})
    if not layout.get("blocks"):
        raise ValueError("Thiếu layout để đo CER theo trình tự đọc")
    if payload.get("rotatedDegrees", 0) and masks:
        raise ValueError("OCR đã xoay ảnh; cần chuyển hệ tọa độ mặt nạ đã chốt trước khi đo")
    w, h = layout["pageWidth"], layout["pageHeight"]
    x0, y0, x1, y1 = layout["contentBox"]
    kept_text = []
    for block in layout["blocks"]:
        keep = []
        for line in block["lines"]:
            a, b, c, d = line["bbox"]
            xa, ya = x0 + a * (x1-x0), y0 + b * (y1-y0)
            xb, yb = x0 + c * (x1-x0), y0 + d * (y1-y0)
            decision = phan_loai_khung([[xa, ya], [xb, ya], [xb, yb], [xa, yb]],
                                      (w, h), masks)
            if decision["quyet_dinh"] == "can_soat_giao_cat":
                raise ValueError("Khung OCR giao cả vùng bỏ và chữ giữ: " + str(decision["vung"]))
            if decision["quyet_dinh"] == "giu":
                keep.append(line)
                kept_text.append(line["text"])
        block["lines"] = keep
    return module.theo_trinh_tu_doc(layout), kept_text


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__)
    bo.add_argument("--test", type=Path, default=Path("data/test_doc_lap"))
    bo.add_argument("--trong-so-nen", type=Path)
    bo.add_argument("--trong-so-lan2", "--trong-so-tinh-chinh", dest="trong_so_lan2", type=Path,
                    default=Path("services/ocr-service/trong_so/vgg_transformer_hanhchinh.pth"))
    bo.add_argument("--vai-tro-tinh-chinh", choices=("historical_run2", "clean_retraining"),
                    default="historical_run2", help="không gọi checkpoint huấn luyện lại mới là lần 2 lịch sử")
    bo.add_argument("--ra", type=Path,
                    default=Path("database/moc-do/do-chinh-xac-test-doc-lap.json"))
    bo.add_argument("--kiem-tra", action="store_true")
    ts = bo.parse_args()
    try:
        docs, lines, freeze, masks = nap_tap(ts.test)
        for key, p in (("mô hình nền", ts.trong_so_nen), (ts.vai_tro_tinh_chinh, ts.trong_so_lan2)):
            if p is None or not p.is_file() or p.stat().st_size < 1000000:
                raise ValueError(f"Thiếu checkpoint thật cho {key}; không dùng con trỏ Git LFS")
        completion_path = ts.trong_so_lan2.parent / "hoan_tat_huan_luyen.json"
        completion = json.loads(completion_path.read_text(encoding="utf-8")) if completion_path.exists() else None
        is_new = completion and "new clean retraining" in completion.get("role", "")
        if is_new and ts.vai_tro_tinh_chinh != "clean_retraining":
            raise ValueError("Đây là mẻ huấn luyện lại mới; phải dùng --vai-tro-tinh-chinh clean_retraining")
        if ts.vai_tro_tinh_chinh == "clean_retraining":
            if (not is_new or completion.get("status") != "TRAINING_COMPLETED"
                    or completion.get("iters") != 12000 or completion.get("sha256") != sha256(ts.trong_so_lan2)):
                raise ValueError("Checkpoint sạch chưa có hồ sơ hoàn tất 12.000 bước/hash khớp; không đo bằng mẻ dở")
        if ts.ra.exists():
            raise ValueError(f"{ts.ra} đã tồn tại; chọn --ra khác để giữ lịch sử kết quả")
        if ts.kiem_tra:
            print(f"Ready: {len(docs)} documents / {len(lines)} lines")
            return
        os.environ.update(VIETOCR_WEIGHTS=str(ts.trong_so_nen.resolve()),
                          VIETOCR_MODEL="vgg_transformer", OCR_DET_SIDE_LEN="960",
                          OCR_CROP_MARGIN="0.12", VIETOCR_BEAMSEARCH="1")
        sys.path.insert(0, str(Path("services/ocr-service").resolve()))
        import tuong_thich  # noqa: F401
        import main as runtime
        from vietocr.tool.predictor import Predictor
        from PIL import Image
        import cv2
        import numpy as np
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        predictions = ts.test / "ket_qua_du_doan" / stamp
        predictions.mkdir(parents=True, exist_ok=False)
        results = {}
        tuned_key = "clean_retrained" if ts.vai_tro_tinh_chinh == "clean_retraining" else "finetuned_run2"
        for model, weights in (("baseline", ts.trong_so_nen), (tuned_key, ts.trong_so_lan2)):
            if model != "baseline":
                config = runtime.nap_cau_hinh_vietocr("vgg_transformer")
                config["weights"] = str(weights.resolve())
                config["device"] = "cpu"
                config["predictor"]["beamsearch"] = True
                config["dataset"]["image_max_width"] = 512
                runtime.recognizer = Predictor(config)
                runtime.recognizer.model.eval()
            per_doc = []
            for gold_file, meta in docs:
                code = meta["ma_van_ban"]
                counts = {k: 0 for k in ("character_errors", "characters", "word_errors",
                                         "words", "exact_lines", "lines")}
                line_pred = []
                for row in (r for r in lines if r["anh_dong"].split("/")[0] == code):
                    crop = cv2.imdecode(np.frombuffer((ts.test / row["anh_dong"]).read_bytes(),
                                                      np.uint8), cv2.IMREAD_COLOR)
                    if crop is None:
                        raise ValueError("Không đọc được ảnh dòng: " + row["anh_dong"])
                    text = " ".join(runtime.nhan_dang(Image.fromarray(
                        cv2.cvtColor(piece, cv2.COLOR_BGR2RGB)), True)[0]
                                    for piece in runtime.split_wide_crop(crop)).strip()
                    score = dem_dong(row["nhan"], text)
                    for k, v in score.items():
                        counts[k] += v
                    line_pred.append({"image": row["anh_dong"], "gold": row["nhan"],
                                      "predicted": text, "counts": score})
                if not counts["lines"]:
                    raise ValueError(f"{code}: không có dòng đã soát")
                page_pred, ordered_errors, ordered_chars, unordered_errors, unordered_chars = [], 0, 0, 0, 0
                page_files = sorted((gold_file.parent / "ban_chuan_trang").glob("trang_*.txt"))
                images = sorted(p for p in gold_file.parent.glob("anh_*")
                                if p.suffix.lower() in (".png", ".jpg", ".jpeg"))
                for i, pg in enumerate(page_files):
                    if (gold_file.parent / "ban_quet.pdf").exists():
                        data, ext = anh_cua_trang(gold_file.parent / "ban_quet.pdf", i)
                    else:
                        data, ext = images[i].read_bytes(), images[i].suffix.lstrip(".")
                    payload = du_doan_trang(runtime, data, f"page_{i+1}.{ext}")
                    raw = predictions / f"{model}_{code}_page_{i+1:04d}.json"
                    raw.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
                    pm = [v for v in masks if v["ma_van_ban"] == code and v["trang"] == i+1]
                    ordered, unordered = van_ban_trang(payload, pm)
                    gt = pg.read_text(encoding="utf-8")
                    score = dem_dong(gt, ordered)
                    order_free = cer_khong_thu_tu(gt.splitlines(), unordered)
                    ordered_errors += score["character_errors"]
                    ordered_chars += score["characters"]
                    unordered_errors += order_free["character_errors"]
                    unordered_chars += order_free["characters"]
                    page_pred.append({"page": i+1, "raw_prediction": str(raw),
                                      "sha256": sha256(raw), "reading_order": ordered,
                                      "reading_order_counts": score,
                                      "order_insensitive": order_free})
                per_doc.append({"code": code, "metadata": meta, "line_counts": counts,
                                "page": {"reading_order_errors": ordered_errors,
                                         "reading_order_characters": ordered_chars,
                                         "reading_order_cer": ordered_errors / ordered_chars,
                                         "order_insensitive_errors": unordered_errors,
                                         "order_insensitive_characters": unordered_chars,
                                         "order_insensitive_cer": unordered_errors / unordered_chars},
                                "line_predictions": line_pred, "page_predictions": page_pred})
            summary = tong_hop([d["line_counts"] for d in per_doc])
            summary["ci95"] = bootstrap_van_ban([d["line_counts"] for d in per_doc])
            # Các chỉ số trang dùng đúng mẫu số đã định nghĩa cho từng phép đo.
            page_summary = {}
            for kind in ("reading_order", "order_insensitive"):
                errors = sum(d["page"][kind + "_errors"] for d in per_doc)
                chars = sum(d["page"][kind + "_characters"] for d in per_doc)
                page_summary[kind] = {"errors": errors, "characters": chars, "cer": errors / chars,
                                      "macro_cer": sum(d["page"][kind + "_cer"] for d in per_doc) / len(per_doc)}
            results[model] = {"weights": str(weights.resolve()), "weights_sha256": sha256(weights),
                              "line": summary, "page": page_summary, "per_document": per_doc}
        output = {"schema": "independent-ocr-v1", "generated_at": datetime.now(timezone.utc).isoformat(),
                  "commit": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
                  "source_sha256": {str(p): sha256(p) for p in (Path(__file__),
                      Path("training/chi_so_test.py"), Path("services/ocr-service/main.py"),
                      Path("services/ocr-service/layout.py"), Path("training/vung_bo_qua.py"))},
                  "runtime": {"det_side": 960, "crop_margin": .12, "beam_search": True,
                              "image_max_width": 512, "device": "cpu", "bootstrap_documents": 1000},
                  "model_run1": "not evaluated; no first-run checkpoint supplied",
                  "tuned_model_role": ts.vai_tro_tinh_chinh,
                  "historical_run2": "not available; new clean retraining evaluated" if ts.vai_tro_tinh_chinh == "clean_retraining" else "evaluated from supplied historical checkpoint",
                  "frozen_input": freeze, "models": results}
        ts.ra.parent.mkdir(parents=True, exist_ok=True)
        ts.ra.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Real evaluation saved: {ts.ra}")
    except (ValueError, OSError, KeyError) as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
