"""Cắt dòng chữ từ công văn scan THẬT để làm tập kiểm định.

Đây là bước phải làm ĐẦU TIÊN, trước cả khi sinh một ảnh huấn luyện nào. Mô hình
tinh chỉnh trên dữ liệu tổng hợp sẽ luôn giỏi trên chính dữ liệu tổng hợp đó —
điều ấy không chứng minh được gì. Chỉ một tập cắt từ ảnh scan thật, gán nhãn tay,
mới nói được mô hình có khá lên trên việc thật hay không.

Cách dùng:

    # 1. Cắt dòng từ mọi ảnh trong thư mục, kèm nhãn máy đọc để sửa cho nhanh
    python training/tao_tap_kiem_dinh.py cat congvan/ --ra training/du_lieu/kiem_dinh

    # 2. Mở training/du_lieu/kiem_dinh/nhan.tsv, sửa TAY cột nhãn cho khớp ảnh
    #    (mỗi dòng: tên_ảnh <TAB> chữ đúng). Xoá dòng nào cắt hỏng.

    # 3. Kiểm tra tập đã sạch chưa
    python training/tao_tap_kiem_dinh.py soat training/du_lieu/kiem_dinh

Ảnh dòng được cắt bằng chính bộ dò vùng chữ của dịch vụ OCR đang chạy, nên tập
kiểm định phản ánh đúng thứ mô hình nhận dạng thật sự nhìn thấy — kể cả những chỗ
khung dò bị lệch. Cắt bằng công cụ khác sẽ cho một tập dễ hơn thực tế.
"""
import sys

# Console Windows mặc định dùng bảng mã cp1252, in tiếng Việt là vỡ ngay. Ép UTF-8
# để chạy được trên cả Windows lẫn Linux mà không phải đặt biến môi trường.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import io
import pathlib
import urllib.request

DICH_VU_OCR = "http://localhost:8000"


def goi_ocr(duong_dan: pathlib.Path) -> dict:
    """Gọi dịch vụ OCR lấy toạ độ khung chữ kèm nhãn máy đọc được."""
    ranh_gioi = "----docvan"
    than = io.BytesIO()
    than.write(f"--{ranh_gioi}\r\n".encode())
    than.write(f'Content-Disposition: form-data; name="file"; filename="{duong_dan.name}"\r\n'.encode())
    than.write(b"Content-Type: image/jpeg\r\n\r\n")
    than.write(duong_dan.read_bytes())
    than.write(f"\r\n--{ranh_gioi}--\r\n".encode())

    yeu_cau = urllib.request.Request(
        f"{DICH_VU_OCR}/ocr?debug=1",
        data=than.getvalue(),
        headers={"Content-Type": f"multipart/form-data; boundary={ranh_gioi}"},
    )
    import json
    with urllib.request.urlopen(yeu_cau, timeout=600) as tra_ve:
        return json.loads(tra_ve.read())


def cat(thu_muc_anh: pathlib.Path, thu_muc_ra: pathlib.Path) -> None:
    from PIL import Image

    thu_muc_ra.mkdir(parents=True, exist_ok=True)
    dong_nhan = []
    anh_vao = sorted(
        p for p in thu_muc_anh.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}
    )
    if not anh_vao:
        sys.exit(f"Không thấy ảnh nào trong {thu_muc_anh}")

    for chi_so_anh, duong_dan in enumerate(anh_vao):
        print(f"[{chi_so_anh + 1}/{len(anh_vao)}] {duong_dan.name} ...", flush=True)
        try:
            ket_qua = goi_ocr(duong_dan)
        except Exception as loi:  # noqa: BLE001
            print(f"    bỏ qua: {loi}")
            continue
        khung = ket_qua.get("debug", {}).get("kept", [])
        anh = Image.open(duong_dan).convert("RGB")
        for i, k in enumerate(khung):
            ten = f"{duong_dan.stem}_{i:03d}.png"
            anh.crop((int(k["x0"]), int(k["y0"]), int(k["x1"]), int(k["y1"]))).save(thu_muc_ra / ten)
            # Nhãn máy đọc chỉ để sửa cho nhanh, KHÔNG phải đáp án. Người gán nhãn
            # phải nhìn ảnh mà sửa, không được tin sẵn — tin sẵn thì tập kiểm định
            # chỉ đo được mô hình có giống chính nó hay không.
            dong_nhan.append(f"{ten}\t{k.get('text', '')}")

    tep_nhan = thu_muc_ra / "nhan.tsv"
    tep_nhan.write_text("\n".join(dong_nhan) + "\n", encoding="utf-8")
    print(f"\nĐã cắt {len(dong_nhan)} dòng vào {thu_muc_ra}")
    print(f"Giờ mở {tep_nhan} sửa TAY cột nhãn cho khớp ảnh, xoá dòng cắt hỏng.")


def soat(thu_muc: pathlib.Path) -> None:
    tep_nhan = thu_muc / "nhan.tsv"
    if not tep_nhan.exists():
        sys.exit(f"Chưa có {tep_nhan}")
    thieu_anh, nhan_rong, tong = [], [], 0
    for dong in tep_nhan.read_text(encoding="utf-8").splitlines():
        if not dong.strip():
            continue
        tong += 1
        ten, _, nhan = dong.partition("\t")
        if not (thu_muc / ten).exists():
            thieu_anh.append(ten)
        if not nhan.strip():
            nhan_rong.append(ten)

    print(f"Tổng: {tong} dòng")
    print(f"Thiếu ảnh: {len(thieu_anh)}")
    print(f"Nhãn rỗng: {len(nhan_rong)}")
    if tong < 300:
        print(f"CẢNH BÁO: {tong} dòng là ít. Dưới 300 dòng thì chênh lệch CER đo được"
              " chủ yếu là nhiễu thống kê, không kết luận được gì.")
    if thieu_anh or nhan_rong:
        sys.exit("Tập kiểm định chưa sạch.")
    print("Tập kiểm định hợp lệ.")


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    lenh = bo.add_subparsers(dest="lenh", required=True)

    p_cat = lenh.add_parser("cat", help="cắt dòng từ ảnh công văn")
    p_cat.add_argument("thu_muc_anh", type=pathlib.Path)
    p_cat.add_argument("--ra", type=pathlib.Path, default=pathlib.Path("training/du_lieu/kiem_dinh"))

    p_soat = lenh.add_parser("soat", help="kiểm tra tập kiểm định đã sạch chưa")
    p_soat.add_argument("thu_muc", type=pathlib.Path)

    tham_so = bo.parse_args()
    if tham_so.lenh == "cat":
        cat(tham_so.thu_muc_anh, tham_so.ra)
    else:
        soat(tham_so.thu_muc)


if __name__ == "__main__":
    main()
