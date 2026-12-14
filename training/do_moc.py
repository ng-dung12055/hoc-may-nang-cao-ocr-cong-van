"""Đo tỉ lệ lỗi ký tự trên tập kiểm định thật.

Dùng CHUNG cho cả trước và sau tinh chỉnh — cùng một tập, cùng một cách đo, nếu
không thì con số "cải thiện" chẳng so sánh được với gì.

    # Mốc: mô hình nền
    python training/do_moc.py --tap training/du_lieu/kiem_dinh

    # Sau tinh chỉnh, ĐÚNG tập đó
    python training/do_moc.py --tap training/du_lieu/kiem_dinh \\
        --trong-so training/ket_qua/vgg_transformer_hanhchinh.pth

Báo cả CER lẫn WER, và tách riêng chỉ số trên các dòng CỤM THỂ THỨC — đó là chỗ
tinh chỉnh nhắm tới nên phải nhìn được riêng, chứ trung bình toàn tập dễ che mất
thay đổi thật sự.
"""
import sys

# Console Windows mặc định dùng bảng mã cp1252, in tiếng Việt là vỡ ngay. Ép UTF-8
# để chạy được trên cả Windows lẫn Linux mà không phải đặt biến môi trường.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import json
import pathlib
import unicodedata


def khoang_cach(a: list[str] | str, b: list[str] | str) -> int:
    """Khoảng cách Levenshtein, dùng cho cả chuỗi ký tự lẫn danh sách từ."""
    truoc = list(range(len(b) + 1))
    for i, ka in enumerate(a, 1):
        hien_tai = [i]
        for j, kb in enumerate(b, 1):
            hien_tai.append(min(truoc[j] + 1, hien_tai[j - 1] + 1, truoc[j - 1] + (ka != kb)))
        truoc = hien_tai
    return truoc[len(b)]


def chuan_hoa(chuoi: str) -> str:
    """Chuẩn hoá Unicode và gộp khoảng trắng.

    Bắt buộc dùng NFC: tiếng Việt có hai cách mã hoá cùng một chữ (dựng sẵn và tổ
    hợp dấu). Không chuẩn hoá thì hai chuỗi trông y hệt nhau lại tính ra khác
    nhau, và mọi con số CER đều sai.
    """
    return " ".join(unicodedata.normalize("NFC", chuoi).split())


def nap_tap(thu_muc: pathlib.Path) -> list[tuple[str, str]]:
    tep = thu_muc / "nhan.tsv"
    if not tep.exists():
        sys.exit(f"Không thấy {tep}. Chạy tao_tap_kiem_dinh.py trước.")
    cap = []
    for dong in tep.read_text(encoding="utf-8").splitlines():
        if not dong.strip():
            continue
        ten, _, nhan = dong.partition("\t")
        if nhan.strip():
            cap.append((ten, chuan_hoa(nhan)))
    return cap


CUM_THE_THUC = ("CỘNG H", "Độc lập", "ĐẢNG CỘNG SẢN", "Kính gửi", "Nơi nhận",
                "Số:", "V/v", "TL.", "KT.", "TM.", "TUQ.", "Lưu:")


def la_cum_the_thuc(nhan: str) -> bool:
    return any(nhan.startswith(c) for c in CUM_THE_THUC)


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--tap", type=pathlib.Path, required=True)
    bo.add_argument("--trong-so", type=pathlib.Path, default=None,
                    help="để trống thì đo mô hình nền")
    bo.add_argument("--mo-hinh", default="vgg_transformer")
    # Đo trên bộ mẫu công văn cho thấy beam search và giải mã tham lam ra CÙNG một
    # tỉ lệ lỗi, mà beam chậm gấp 2,4 lần. Mặc định lấy tham lam để đo cho nhanh;
    # bật --beam khi cần khớp đúng cấu hình dịch vụ đang chạy.
    bo.add_argument("--beam", action="store_true", help="dùng beam search thay vì giải mã tham lam")
    bo.add_argument("--lo", type=int, default=64, help="số ảnh đọc mỗi lô; giảm nếu hết bộ nhớ GPU")
    # Con số tổng gộp không đủ để viết bài: cần CER từng văn bản, trung bình theo văn
    # bản và khoảng tin cậy, mà mấy thứ đó phải tính từ kết quả TỪNG DÒNG. Ghi ra để
    # phan_tich_cer.py tính, khỏi phải chạy lại mô hình mỗi lần đổi cách thống kê.
    bo.add_argument("--ra", type=pathlib.Path, default=None, help="ghi kết quả từng dòng ra JSON")
    tham_so = bo.parse_args()

    # Vá tương thích PHẢI nạp trước vietocr, xem training/tuong_thich.py
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
    import tuong_thich  # noqa: F401
    from PIL import Image
    from vietocr.tool.config import Cfg
    from vietocr.tool.predictor import Predictor

    cau_hinh = Cfg.load_config_from_name(tham_so.mo_hinh)
    cau_hinh["device"] = "cuda" if _co_gpu() else "cpu"
    cau_hinh["predictor"]["beamsearch"] = tham_so.beam
    if tham_so.trong_so:
        cau_hinh["weights"] = str(tham_so.trong_so)
    nhan_dang = Predictor(cau_hinh)

    cap = nap_tap(tham_so.tap)
    print(f"Tập kiểm định: {len(cap)} dòng · lô {tham_so.lo} · thiết bị {cau_hinh['device']}"
          f" · trọng số {tham_so.trong_so or '(mô hình nền)'}\n")

    tong = {"ky_tu_sai": 0, "ky_tu": 0, "tu_sai": 0, "tu": 0, "dung": 0}
    the_thuc = {"ky_tu_sai": 0, "ky_tu": 0, "so_dong": 0, "dung": 0}

    # Đọc theo LÔ, không từng ảnh một. Đo thực tế: từng ảnh một trên tập vài nghìn
    # dòng chạy tới hàng chục phút vì mỗi lượt gọi phải trả giá chuyển dữ liệu sang
    # GPU và khởi động nhân tính, trong khi phần tính thật chỉ vài mili giây. Đọc
    # theo lô gộp các chi phí đó lại. Beam search không có đường theo lô nên vẫn
    # phải đi từng ảnh — thêm một lý do nữa để mặc định dùng giải mã tham lam.
    tung_dong = []
    xong = 0
    for dau in range(0, len(cap), tham_so.lo):
        khuc = cap[dau:dau + tham_so.lo]
        anh = [Image.open(tham_so.tap / ten).convert("RGB") for ten, _ in khuc]
        if tham_so.beam:
            doc_ra = [nhan_dang.predict(a) or "" for a in anh]
        else:
            doc_ra = nhan_dang.predict_batch(anh)
        for (ten, dung), tho in zip(khuc, doc_ra):
            doc = chuan_hoa(tho or "")
            sai_kt = khoang_cach(dung, doc)
            tung_dong.append({"anh": ten, "nhan": dung, "doc": doc, "kyTuSai": sai_kt, "kyTu": len(dung),
                              "tuSai": khoang_cach(dung.split(), doc.split()), "tu": len(dung.split())})
            tong["ky_tu_sai"] += sai_kt
            tong["ky_tu"] += len(dung)
            tong["tu_sai"] += khoang_cach(dung.split(), doc.split())
            tong["tu"] += len(dung.split())
            tong["dung"] += doc == dung
            if la_cum_the_thuc(dung):
                the_thuc["ky_tu_sai"] += sai_kt
                the_thuc["ky_tu"] += len(dung)
                the_thuc["so_dong"] += 1
                the_thuc["dung"] += doc == dung
        xong += len(khuc)
        print(f"  {xong}/{len(cap)}", flush=True)

    print("\n" + "=" * 56)
    print(f"CER (tỉ lệ lỗi ký tự) : {tong['ky_tu_sai'] / max(tong['ky_tu'], 1) * 100:6.2f}%")
    print(f"WER (tỉ lệ lỗi từ)    : {tong['tu_sai'] / max(tong['tu'], 1) * 100:6.2f}%")
    print(f"Dòng đúng nguyên vẹn  : {tong['dung'] / max(len(cap), 1) * 100:6.2f}%  ({tong['dung']}/{len(cap)})")
    if the_thuc["so_dong"]:
        print("-" * 56)
        print(f"Riêng {the_thuc['so_dong']} dòng CỤM THỂ THỨC — chỗ tinh chỉnh nhắm tới:")
        print(f"  CER                 : {the_thuc['ky_tu_sai'] / max(the_thuc['ky_tu'], 1) * 100:6.2f}%")
        print(f"  Dòng đúng nguyên vẹn: {the_thuc['dung'] / the_thuc['so_dong'] * 100:6.2f}%"
              f"  ({the_thuc['dung']}/{the_thuc['so_dong']})")
    print("=" * 56)
    if tham_so.ra:
        tham_so.ra.parent.mkdir(parents=True, exist_ok=True)
        tham_so.ra.write_text(json.dumps({
            "tap": str(tham_so.tap), "trongSo": str(tham_so.trong_so or "(mô hình nền)"),
            "beam": tham_so.beam, "dong": tung_dong}, ensure_ascii=False), encoding="utf-8")
        print(f"-> {tham_so.ra}")


def _co_gpu() -> bool:
    try:
        import torch
        return torch.cuda.is_available()
    except Exception:  # noqa: BLE001
        return False


if __name__ == "__main__":
    main()
