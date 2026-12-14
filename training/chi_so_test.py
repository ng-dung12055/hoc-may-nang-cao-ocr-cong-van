"""Chỉ số OCR và bootstrap theo văn bản; không dùng cho lựa chọn mô hình."""

import math
import random
from statistics import mean
import unicodedata

from do_moc import khoang_cach


def chuan_hoa(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).split())


def dem_dong(gold: str, predicted: str) -> dict:
    g, p = chuan_hoa(gold), chuan_hoa(predicted)
    if not g:
        raise ValueError("Nhãn dòng không được rỗng")
    return {"character_errors": khoang_cach(g, p), "characters": len(g),
            "word_errors": khoang_cach(g.split(), p.split()), "words": len(g.split()),
            "exact_lines": int(g == p), "lines": 1}


def cer_khong_thu_tu(gold_lines: list[str], predicted_lines: list[str]) -> dict:
    """Ghép dòng bằng Hungarian trên chi phí Levenshtein ký tự tuyệt đối.

    Đệm dòng rỗng đến max(số dòng chuẩn, số dòng nhận dạng). Cặp dòng chuẩn
    với rỗng phạt xóa hết; cặp rỗng với dự đoán phạt thêm hết. Mẫu số là
    tổng ký tự các dòng chuẩn sau NFC/gộp khoảng trắng, không thêm newline.
    Giữ mọi dòng dự đoán, kể cả chữ thừa. Không ghép bằng CER chuẩn hóa vì
    cách đó có thể ưu tiên cặp làm tổng lỗi ký tự lớn hơn.
    """
    from scipy.optimize import linear_sum_assignment
    g = [chuan_hoa(s) for s in gold_lines if chuan_hoa(s)]
    p = [chuan_hoa(s) for s in predicted_lines if chuan_hoa(s)]
    characters = sum(len(s) for s in g)
    if not characters:
        raise ValueError("Trang chuẩn rỗng")
    n = max(len(g), len(p))
    g += [""] * (n - len(g))
    p += [""] * (n - len(p))
    cost = [[khoang_cach(a, b) for b in p] for a in g]
    rows, cols = linear_sum_assignment(cost)
    errors = sum(cost[i][j] for i, j in zip(rows, cols))
    return {"character_errors": int(errors), "characters": characters,
            "cer": errors / characters,
            "matches": [{"gold": int(i), "predicted": int(j), "errors": cost[i][j]}
                        for i, j in zip(rows, cols)]}


def tong_hop(docs: list[dict]) -> dict:
    if not docs:
        raise ValueError("Không có văn bản để tính chỉ số")
    totals = {key: sum(d[key] for d in docs) for key in docs[0]}
    def ratios(d):
        return {"cer": d["character_errors"] / d["characters"],
                "wer": d["word_errors"] / d["words"],
                "exact_line_accuracy": d["exact_lines"] / d["lines"]}
    return {"counts": totals, "micro": ratios(totals),
            "macro": {key: mean(ratios(d)[key] for d in docs)
                      for key in ratios(totals)}}


def phan_vi(values: list[float], q: float) -> float:
    a = sorted(values)
    pos = (len(a) - 1) * q
    low, high = math.floor(pos), math.ceil(pos)
    return a[low] * (high - pos) + a[high] * (pos - low) if low != high else a[low]


def bootstrap_van_ban(docs: list[dict], repetitions: int = 1000, seed: int = 2026) -> dict:
    """Lấy lại văn bản, giữ mọi dòng trong văn bản; không lấy mẫu từng dòng."""
    if len(docs) < 2 or repetitions < 1000:
        raise ValueError("Cần ít nhất hai văn bản và 1.000 lần bootstrap")
    rng = random.Random(seed)
    samples = {kind: {metric: [] for metric in ("cer", "wer", "exact_line_accuracy")}
               for kind in ("micro", "macro")}
    for _ in range(repetitions):
        s = tong_hop([docs[rng.randrange(len(docs))] for _ in docs])
        for kind in samples:
            for metric in samples[kind]:
                samples[kind][metric].append(s[kind][metric])
    return {"method": "document-cluster percentile bootstrap", "repetitions": repetitions,
            "seed": seed, "confidence_level": 0.95,
            "intervals": {kind: {metric: [phan_vi(v, .025), phan_vi(v, .975)]
                                  for metric, v in metrics.items()}
                          for kind, metrics in samples.items()}}
