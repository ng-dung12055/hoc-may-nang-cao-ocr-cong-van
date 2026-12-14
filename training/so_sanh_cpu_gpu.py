"""Kiểm xem dịch vụ OCR bản GPU (Dockerfile.gpu) có cho ra ĐÚNG kết quả bản CPU không.

Chỉ khi giống hệt thì trang quét bằng GPU mới được trộn vào số đo của bài báo, vì bài báo
đo hệ thống như khi triển khai (CPU). Beam search chọn nhánh theo xác suất nên một sai
khác dấu phẩy động nhỏ cũng có thể đổi một ký tự; bộ dò DB cũng có thể lệch khung một
điểm ảnh. Không đoán — gửi ĐÚNG tệp ảnh mà bản CPU đã nhận rồi so.

So ba tầng, từ chặt tới lỏng:
  1. `text` của cả trang giống từng ký tự
  2. từng dòng giữ lại (debug.kept): cùng số dòng, cùng chữ
  3. bố cục: cùng vai trò khối, cùng chữ trong từng khối

    python training/so_sanh_cpu_gpu.py --quet data/OCR_doc_lap/quet_truong \\
        --dich-vu http://127.0.0.1:8050 --so-trang 12
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import argparse
import json
import pathlib
import random

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from quet_scan import goi_ocr  # noqa: E402  — cùng cách gọi dịch vụ


def bo_cuc(kq: dict) -> list:
    return [(b.get("role"), [d.get("text") for d in b.get("lines", [])])
            for b in (kq.get("layout") or {}).get("blocks", [])]


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--quet", type=pathlib.Path, required=True, help="thư mục kết quả CPU của quet_scan.py")
    bo.add_argument("--dich-vu", required=True)
    bo.add_argument("--so-trang", type=int, default=12)
    bo.add_argument("--ra", type=pathlib.Path, default=None)
    tham_so = bo.parse_args()

    xong = sorted(tham_so.quet.glob("*/trang_*.json"))
    # Hạt giống cố định; ưu tiên trang 1 vì đó là trang quyết định các trường
    ngau_nhien = random.Random(20260928)
    trang_1 = [p for p in xong if p.name == "trang_0001.json"]
    con_lai = [p for p in xong if p.name != "trang_0001.json"]
    chon = ngau_nhien.sample(trang_1, min(len(trang_1), tham_so.so_trang * 2 // 3))
    chon += ngau_nhien.sample(con_lai, min(len(con_lai), tham_so.so_trang - len(chon)))

    ket = []
    for tep in chon:
        cpu = json.loads(tep.read_text(encoding="utf-8"))
        anh = tep.parent / cpu["nguon"]["anh"]
        gpu = goi_ocr(tham_so.dich_vu, anh.name, anh.read_bytes(), 900)
        dong_cpu = [k.get("text") for k in cpu["debug"]["kept"]]
        dong_gpu = [k.get("text") for k in gpu["debug"]["kept"]]
        muc = {
            "trang": f"{tep.parent.name}/{tep.name}",
            "textGiong": cpu["text"] == gpu["text"],
            "soDong": [len(dong_cpu), len(dong_gpu)],
            "dongKhac": sum(a != b for a, b in zip(dong_cpu, dong_gpu)) + abs(len(dong_cpu) - len(dong_gpu)),
            "boCucGiong": bo_cuc(cpu) == bo_cuc(gpu),
            "thoiGianCpuGpu": [cpu.get("durationMs"), gpu.get("durationMs")],
        }
        if not muc["textGiong"]:
            muc["viDuKhac"] = [(a, b) for a, b in zip(dong_cpu, dong_gpu) if a != b][:3]
        ket.append(muc)
        print(f"{muc['trang']:26s} text {'GIỐNG' if muc['textGiong'] else 'KHÁC'} · dòng khác {muc['dongKhac']:3d}"
              f"/{len(dong_cpu):3d} · bố cục {'giống' if muc['boCucGiong'] else 'KHÁC'}"
              f" · {muc['thoiGianCpuGpu'][0] / 1000:5.1f}s CPU / {muc['thoiGianCpuGpu'][1] / 1000:4.1f}s GPU", flush=True)
        for a, b in muc.get("viDuKhac", []):
            print(f"      CPU: {a}\n      GPU: {b}")

    giong = sum(m["textGiong"] and m["boCucGiong"] for m in ket)
    print(f"\nGiống hệt (chữ + bố cục): {giong}/{len(ket)} trang")
    if tham_so.ra:
        tham_so.ra.write_text(json.dumps({"dichVuGpu": tham_so.dich_vu, "trang": ket,
                                          "giongHet": giong, "tong": len(ket)}, ensure_ascii=False, indent=2),
                              encoding="utf-8")


if __name__ == "__main__":
    main()
