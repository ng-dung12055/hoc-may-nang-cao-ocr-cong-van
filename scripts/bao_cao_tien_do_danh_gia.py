"""Báo cáo trạng thái có chứng cứ; phân biệt hạ tầng hoàn thành với kết quả chưa đo."""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def csv_count(p):
    with Path(p).open(encoding="utf-8-sig", newline="") as f:
        return len(list(csv.DictReader(f)))


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--chay-kiem-thu", action="store_true")
    a.add_argument("--ra", type=Path, default=Path("output/bao_cao_hoan_thien_danh_gia"))
    args = a.parse_args()
    args.ra.mkdir(parents=True, exist_ok=True)
    evidence = args.ra / "evidence"
    evidence.mkdir(exist_ok=True)
    run_root = Path("data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab")
    scopes = run_root / "nhan_theo_pham_vi"
    imported = json.loads((run_root / "bao_cao_nhap.json").read_text(encoding="utf-8"))
    scoped = json.loads((scopes / "pham_vi_nhan.json").read_text(encoding="utf-8"))
    regions = json.loads((scopes / "vung_bo_qua.json").read_text(encoding="utf-8"))
    overlap = json.loads((scopes / "bao_cao_trung_lap.json").read_text(encoding="utf-8"))
    runtime_file = Path("output/runtime_ocr/kiem_tra_runtime.json")
    isolated_runtime = json.loads(runtime_file.read_text(encoding="utf-8")) if runtime_file.exists() else None
    pipeline_file = Path("output/huan_luyen_sach/tien_do_pipeline.json")
    pipeline = json.loads(pipeline_file.read_text(encoding="utf-8")) if pipeline_file.exists() else None
    synthetic_file = Path("training/du_lieu/huan_luyen_sach_20260927/tong_hop/bao_cao_loai_tru.json")
    synthetic = json.loads(synthetic_file.read_text(encoding="utf-8")) if synthetic_file.exists() else None
    source = Path(r"C:\Users\nguoi-dung\Downloads\Article_Title_hoan_thien.tex")
    pdf = Path("output/manuscript/verification_current/Article_Title_hoan_thien.pdf")
    tex_log = Path("output/manuscript/verification_current/Article_Title_hoan_thien.log")
    tests = {}
    if args.chay_kiem_thu:
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        env["PATH"] = r"C:\Program Files\Git\usr\bin;" + env["PATH"]
        commands = {
            "python_research_tests": [sys.executable, "-m", "unittest", "discover", "-s", "training/tests", "-p", "test_*.py"],
            "metadata_metrics_tests": ["node", "tests/unit/metadata-evaluator.test.mjs"],
            "npm_unit": ["cmd.exe", "/d", "/c", "npm", "run", "test:unit"],
        }
        for name, command in commands.items():
            run = subprocess.run(command, capture_output=True, env=env, check=False)
            log = evidence / f"{name}.log"
            log.write_bytes(run.stdout + run.stderr)
            text = log.read_text(encoding="utf-8", errors="replace")
            match = re.search(r"Ran (\d+) tests", text)
            tests[name] = {"command": command, "exit_code": run.returncode,
                           "passed": run.returncode == 0, "log": str(log), "sha256_log": sha256(log)}
            if match:
                tests[name]["test_cases"] = int(match.group(1))
            print(f"{name}: exit {run.returncode}", flush=True)
    ports = {}
    for port in (8000, 8020, 8021):
        with socket.socket() as s:
            s.settimeout(1)
            ports[str(port)] = s.connect_ex(("127.0.0.1", port)) == 0
    weights = [Path("services/ocr-service/trong_so/vgg_transformer_hanhchinh.pth"),
               Path("training/ket_qua/vgg_transformer_hanhchinh.pth")]
    import fitz
    with fitz.open(pdf) as d:
        pdf_info = {"pages": len(d), "unresolved_question_references":
                    sum(p.get_text().count("[?]") for p in d), "sha256": sha256(pdf)}
    log_text = tex_log.read_text(encoding="utf-8", errors="replace")
    pdf_info["overfull_box_warnings"] = len(re.findall(r"Overfull \\hbox", log_text))
    changed = subprocess.run(["git", "diff", "--", "database/moc-do/do-chinh-xac.json"],
                             capture_output=True, check=True).stdout
    report = {
        "status": "INFRASTRUCTURE_PREPARED_EXPERIMENTAL_RESULTS_NOT_AVAILABLE",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "commit": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "review": {"documents": imported["so_van_ban"], "pages": imported["so_trang"],
                   "user_checked_pages": imported["so_trang_nguoi_danh_dau_da_soat"],
                   "raw_review_sha256": imported["sha256_tien_do"],
                   "ignored_entries": len(scoped["mien_bo_qua"]), "rectangle_count": len(regions["vung"]),
                   "geometry_status": regions["trang_thai"],
                   "overlap_warning_documents": sum(bool(x["canh_bao"]) for x in overlap["van_ban"]),
                   "frozen_test_documents": len(list(Path("data/test_doc_lap").glob("*/ban_chuan.txt")))},
        "metadata": {"official_label_records": csv_count("data/metadata_nhan/nhan_truong.csv"),
                     "ai_draft_records": csv_count("data/metadata_nhan/nhan_truong_AI_CHUA_XAC_NHAN.csv"),
                     "required_records": 50, "drafts_are_not_confirmed_field_gold": True},
        "environment": {"python": sys.version,
                        "dependencies": {m: bool(importlib.util.find_spec(m)) for m in ("torch", "vietocr", "paddleocr", "scipy", "cv2")},
                        "local_ocr_ports_open": ports, "target_weight_files": {str(p): p.is_file() for p in weights},
                        "isolated_runtime_actual_smoke": isolated_runtime},
        "clean_retraining": {"pipeline_snapshot": pipeline, "synthetic_preparation": synthetic,
                             "historical_run2_has_not_been_recovered": True},
        "tests": tests, "manuscript": {"same_source_file": str(source), "sha256": sha256(source),
                                        "pdf": str(pdf), "verification": pdf_info,
                                        "compiler": "Tectonic (cached resources, BibTeX processing); not pdflatex",
                                        "changes": "Five table column widths and one equation line break only; no new experimental claims"},
        "original_accuracy_json_unchanged_vs_git": not bool(changed),
        "performance_results": {"independent_ocr": None, "field_metadata": None},
        "placeholder_for_missing_metrics": r"\chk{--}",
        "blockers": [
            "Checkpoint lần tinh chỉnh thứ hai lịch sử chưa có. Mẻ huấn luyện lại mới đã được người dùng yêu cầu, nhưng chưa hoàn tất ở thời điểm báo cáo.",
            "Chưa có nhãn dòng và phạm vi toàn trang đã đóng băng; còn con dấu/nét ký và khung giao cắt cần chốt theo nguồn.",
            "10/11 ứng viên vượt ngưỡng chồng lấp dòng 5%; chưa có kết luận phân biệt mẫu thể thức với nội dung từng dùng huấn luyện.",
            "Chưa đủ 50 văn bản metadata đã xác nhận và chưa có đầu ra OCR thật cho benchmark.",
            ("Đã chạy OCR runtime thật trong training/.venv trên ảnh thử riêng; benchmark chưa chạy. Python mặc định khác môi trường này, không dùng thay lệnh .venv."
             if isolated_runtime else "Chưa có chứng cứ nạp runtime OCR thành công; cần môi trường OCR trước khi đo."),
        ],
    }
    report["evidence_hashes"] = {str(p): sha256(p) for p in (
        run_root / "bao_cao_nhap.json", scopes / "pham_vi_nhan.json", scopes / "vung_bo_qua.json",
        scopes / "bao_cao_trung_lap.json", Path("data/metadata_nhan/nguon_nhan_metadata_nhap.json"),
        Path("training/danh_gia_test.py"), Path("training/chi_so_test.py"), Path("scripts/xuat_bang_latex.py"))}
    (args.ra / "ket_qua_kiem_tra.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    md = f"""# Báo cáo hoàn thiện hạ tầng đánh giá OCR và metadata

## Kết quả đã hoàn thành

- Đã giữ nguyên bản soát người dùng: {report['review']['documents']} văn bản, {report['review']['pages']} trang; {report['review']['user_checked_pages']} trang được đánh dấu đã soát. Kiểm tra SHA-256 PDF khớp nguồn.
- Xuất nhãn từng trang/gộp theo phạm vi đọc được. Nhật ký có {report['review']['ignored_entries']} mục bỏ qua, khoanh {report['review']['rectangle_count']} hình chữ nhật trên 4 trang. Tọa độ do AI khoanh, chưa phải xác nhận phạm vi toàn bộ các con dấu/nét ký.
- Tái kiểm tra trùng lặp: {report['review']['overlap_warning_documents']}/11 ứng viên có cảnh báo >5% dòng trùng. Không tự loại tài liệu/dòng hoặc thay corpus cũ.
- Chuẩn bị {report['metadata']['ai_draft_records']} nhãn metadata nháp, có hash nguồn và ghi rõ AI; không ghi thành nhãn chính thức và không dùng bản chữ chuẩn làm đầu ra OCR.
- Hoàn thiện công cụ đánh giá hai mô hình, CER/WER/exact-line, micro/macro theo văn bản, bootstrap 1.000 lần, CER trang theo thứ tự đọc và ghép Hungarian phạt đủ dòng thừa/thiếu. Có lưu predictions, cấu hình và hash để truy vết. **Mới kiểm thử logic; chưa chạy mô hình trên tập thật.**
- Tái sử dụng công cụ metadata hiện có; bổ sung công cụ xuất ba bảng LaTeX từ JSON thật. Khi thiếu dữ liệu, các công cụ dừng, không điền số tạm.
- Sửa trực tiếp `{source}`: bề rộng năm bảng và ngắt dòng một công thức. Giữ template, caption, label và các tỷ lệ thực nghiệm cũ. Bản PDF {pdf_info['pages']} trang biên dịch thành công; {pdf_info['overfull_box_warnings']} cảnh báo tràn hộp, {pdf_info['unresolved_question_references']} ký hiệu tham chiếu `[?]`. Đã xem trực quan các trang có chỉnh sửa.

## Công việc tiếp tục ngày 27/09/2026

- Truy nguồn từng dòng trùng ở `output/phan_tich_trung_lap/doi_chieu_trung_lap.html`, JSON lưu hash nguồn và đoạn chữ liên tiếp dài nhất. Không đổi cờ/ngưỡng để hạ cảnh báo.
- Runtime OCR riêng: {'đã nạp service thật và nhận dạng ảnh thử; xem output/runtime_ocr/kiem_tra_runtime.json' if isolated_runtime else 'chưa có chứng cứ chạy thành công'}. Ảnh thử không thuộc test và không tạo CER/WER/F1.
- Huấn luyện lại mới: {pipeline['status'] if pipeline else 'chưa khởi động pipeline'}. {'Đã sinh ' + str(synthetic['so_anh']) + ' ảnh tổng hợp và loại ' + str(synthetic['so_nhan_bi_loai']) + ' nhãn đề xuất trùng, gồm mẫu thể thức cố định.' if synthetic else 'Chưa có hồ sơ sinh ảnh sạch.'}
- Tiến trình giám sát tự chuyển sang 12.000 bước/lô 24/max LR 3e-5 sau khi quét/cắt đủ 25 văn bản train. Tiến độ sống ở `output/huan_luyen_sach/tien_do_pipeline.json`. Đây là checkpoint mới, không gọi là khôi phục lần 2 lịch sử.
- Chưa có checkpoint huấn luyện hoàn chỉnh hoặc JSON benchmark mới tại thời điểm báo cáo; bản LaTeX và các số cũ giữ nguyên.

## Kiểm thử

"""
    for name, t in tests.items():
        md += f"- `{name}`: {'PASS' if t['passed'] else 'FAIL'}, exit {t['exit_code']}" + (f", {t['test_cases']} test" if 'test_cases' in t else '') + f"; log `{t['log']}`.\n"
    md += """
Các test chỉ số dùng chuỗi minh họa riêng, không phải dữ liệu thực nghiệm và không sinh số liệu cho bài báo. Kiểm thử mô hình OCR thật chưa thực hiện vì các điều kiện bên dưới chưa đủ.

## Các điều kiện chưa thể tự hoàn tất trên máy này

"""
    for item in report["blockers"]:
        md += f"- {item}\n"
    md += f"""
Tập chính thức hiện có {report['review']['frozen_test_documents']} văn bản đã đặt vào cấu trúc test và {report['metadata']['official_label_records']} nhãn metadata chính thức; 11 văn bản/40 trang đã soát ở thư mục ứng viên chưa đồng nghĩa tập đã đóng băng. Không chuyển tên ứng viên thành “untouched test” khi chưa giải quyết chồng lấp/phạm vi nhãn.

## Bài báo: nội dung cũ → nội dung mới

| Vị trí | Trước | Sau |
|---|---|---|
| Bảng kết quả VietOCR development set | Cột tự nhiên gây tràn ngang | Cột đoạn văn theo bề rộng trang; số liệu giữ nguyên |
| Bảng hai văn bản đại diện | Cột vượt khổ trang | Phân bổ lại bề rộng sáu cột; không thay dữ liệu |
| Bảng kiểm sửa PDF và bảng file validation | Tổng bề rộng cột lớn hơn khổ trang | Cột chiếm tỷ lệ khổ trang; nội dung giữ nguyên |
| Bảng tóm tắt nguồn dữ liệu OCR | Cột dài không xuống dòng | Ba cột xuống dòng trong khổ trang |
| Công thức human validation | Chuỗi dài một dòng | Cùng chuỗi ngắt thành hai dòng, giữ số/label |
| Kết quả OCR độc lập và metadata | Chưa đo | Chưa có số mới; không thay bằng nhãn nháp hoặc kết quả unit test |

**Không có JSON CER/WER/F1 mới để cập nhật Abstract, Results hoặc Conclusion.** Giá trị thiếu vẫn là `\\chk{{--}}`, không phải 0 và không phải số ước lượng. Mẻ huấn luyện lại đã được người dùng yêu cầu; không gọi checkpoint mới là lần 2 cũ. Kết quả trong `database/moc-do/do-chinh-xac.json` được giữ nguyên.

## File và lệnh

- Bản soát và nhãn: `data/test_ung_vien/scan_that/soat_nguoi/466bc5d28cab/`.
- Nhãn metadata nháp: `data/metadata_nhan/nhan_truong_AI_CHUA_XAC_NHAN.csv`.
- Minh họa vùng bỏ qua: `output/pdf/vung_bo_qua_ocr.pdf`.
- Kiểm tra điều kiện OCR: `python training/danh_gia_test.py --kiem-tra` (hiện dừng đúng vì tập chưa đủ điều kiện).
- Metadata: `node scripts/danh_gia_metadata.mjs` (phải đủ >=50 nhãn và OCR thật).
- Xuất bảng khi có kết quả: `python scripts/xuat_bang_latex.py`.
- Tái tạo báo cáo/kiểm thử: `python scripts/bao_cao_tien_do_danh_gia.py --chay-kiem-thu`.

Các script mới có README cạnh script. Nhật ký thay đổi LaTeX và bản sao trước sửa ở `evidence/`; bản hiện tại của người dùng đã sửa tại đúng đường dẫn, không đổi template.

## Kết luận trạng thái

Hạ tầng, bản soát, nhãn nháp và kiểm tra trình bày đã được chuẩn bị. **Chưa hoàn tất hai thực nghiệm và chưa thể xác nhận bài đủ điều kiện nộp.** Phần cần bổ sung từ bên ngoài là checkpoint/dữ liệu và hồ sơ nhãn đã chốt; không thể khôi phục những thứ này bằng cách tự điền số.
"""
    (args.ra / "BAO_CAO_KET_QUA.md").write_text(md, encoding="utf-8")
    print(f"Report: {args.ra / 'BAO_CAO_KET_QUA.md'}")


if __name__ == "__main__":
    main()
