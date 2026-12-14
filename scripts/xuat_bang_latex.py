"""Sinh bảng Springer từ JSON thực nghiệm thật, dừng nếu thiếu kết quả."""

import argparse
import json
from pathlib import Path
import sys


def escape(text):
    symbols = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$",
               "#": r"\#", "_": r"\_", "{": r"\{", "}": r"\}",
               "~": r"\textasciitilde{}", "^": r"\textasciicircum{}"}
    return "".join(symbols.get(c, c) for c in str(text))


def pct(value):
    return r"\chk{--}" if value is None else f"{100*value:.2f}" + r"\%"


def table(caption, label, columns, header, rows):
    return "\n".join([r"\begin{table}[htbp]", r"\caption{"+caption+"}",
                      r"\label{"+label+"}", r"\centering\small",
                      r"\begin{tabular}{"+columns+"}", r"\toprule",
                      " & ".join(header)+r" \\", r"\midrule",
                      *[" & ".join(row)+r" \\" for row in rows],
                      r"\botrule", r"\end{tabular}", r"\end{table}", ""])


def generate(ocr, metadata):
    if ocr.get("schema") != "independent-ocr-v1":
        raise ValueError("JSON OCR sai schema")
    models = ocr.get("models", {})
    if set(models) not in ({"baseline", "finetuned_run2"}, {"baseline", "clean_retrained"}):
        raise ValueError("Cần mô hình nền và đúng một mô hình tinh chỉnh có vai trò rõ ràng")
    tuned_key = "clean_retrained" if "clean_retrained" in models else "finetuned_run2"
    tuned_name = "Clean retraining" if tuned_key == "clean_retrained" else "Run 2"
    if metadata.get("overall", {}).get("n", 0) < 50:
        raise ValueError("Metadata chưa đủ 50 văn bản")
    rows = []
    for name, model in models.items():
        model_name = "Baseline" if name == "baseline" else tuned_name
        summary = model["line"]
        if len(model["per_document"]) < 10 or summary["counts"]["lines"] < 1:
            raise ValueError("OCR chưa đủ văn bản hoặc không có nhãn dòng")
        for metric in ("cer", "wer", "exact_line_accuracy"):
            low, high = summary["ci95"]["intervals"]["micro"][metric]
            metric_name = {"cer": "Line CER", "wer": "Line WER", "exact_line_accuracy": "Exact line"}[metric]
            rows.append([model_name, metric_name, pct(summary["micro"][metric]),
                         pct(summary["macro"][metric]), f"{pct(low)}--{pct(high)}"])
        for kind, score in model["page"].items():
            metric_name = {"reading_order": "Page CER (reading order)", "order_insensitive": "Page CER (order free)"}[kind]
            rows.append([model_name, metric_name, pct(score["cer"]),
                         pct(score["macro_cer"]), r"\chk{--}"])
    output = r"\providecommand{\chk}[1]{#1}"+"\n"
    output += "% Source OCR JSON: " + str(ocr.get("generated_at")) + "\n"
    output += table("Line-level and page-level OCR on the independent test set",
                    "tab:independent-ocr", "llccc", ["Model", "Metric", "Micro", "Macro", "95\\% CI"], rows)
    baseline = {d["code"]: d for d in models["baseline"]["per_document"]}
    tuned = {d["code"]: d for d in models[tuned_key]["per_document"]}
    if set(baseline) != set(tuned):
        raise ValueError("Hai mô hình không có cùng tập văn bản")
    rows = []
    for code, d in baseline.items():
        c = d["line_counts"]
        t = tuned[code]["line_counts"]
        if (c["characters"], c["lines"]) != (t["characters"], t["lines"]):
            raise ValueError("Hai mô hình không có cùng mẫu số")
        rows.append([escape(code), escape(d["metadata"]["co_quan_ban_hanh"]),
                     str(d["metadata"]["muc_suy_giam"]), str(c["lines"]), str(c["characters"]),
                     pct(c["character_errors"]/c["characters"]), pct(t["character_errors"]/t["characters"])])
    output += table("Per-document results on the independent test set", "tab:independent-documents",
                    "p{2.4cm}p{3.1cm}ccccc", ["Document", "Agency", "Level", "Lines", "Chars", "Base CER", tuned_name + " CER"], rows)
    field_names = {"so_ky_hieu": "Document number", "ngay_ban_hanh": "Issue date",
                   "co_quan_ban_hanh": "Issuing agency", "trich_yeu": "Subject",
                   "loai_van_ban": "Document type", "nguoi_ky": "Signer (unsupported)"}
    rows = [[escape(field_names.get(field, field)), str(score["n"]), pct(score["exact_accuracy"]),
             pct(score["precision"]), pct(score["recall"]), pct(score["f1"])]
            for field, score in metadata["overall"]["fields"].items()]
    rows.append(["Record exact match", str(metadata["overall"]["n"]),
                 pct(metadata["overall"]["record_exact_match"]), "--", "--", "--"])
    output += table("Field-level metadata extraction", "tab:metadata-field-level", "lccccc",
                    ["Field", "$n$", "Exact", "Precision", "Recall", "F1"], rows)
    output += "% nguoi_ky is unsupported by the current extractor; report this explicitly.\n"
    return output


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ocr", type=Path, default=Path("database/moc-do/do-chinh-xac-test-doc-lap.json"))
    p.add_argument("--metadata", type=Path, default=Path("database/moc-do/metadata-theo-truong.json"))
    p.add_argument("--ra", type=Path, default=Path("output/manuscript/independent_benchmark_tables.tex"))
    a = p.parse_args()
    if not a.ocr.is_file() or not a.metadata.is_file():
        sys.exit(r"Chưa có đủ JSON thực nghiệm thật; chỉ số còn thiếu là \chk{--}. Không tạo bảng kết quả.")
    text = generate(json.loads(a.ocr.read_text(encoding="utf-8")),
                    json.loads(a.metadata.read_text(encoding="utf-8")))
    a.ra.parent.mkdir(parents=True, exist_ok=True)
    a.ra.write_text(text, encoding="utf-8")
    print(f"LaTeX tables saved: {a.ra}")


if __name__ == "__main__":
    main()
