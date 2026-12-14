"""Đo NVIDIA Nemotron-Parse-2.0 trên đúng bộ mẫu đã dùng cho dịch vụ hiện tại.

Mục đích: trả lời một câu hỏi cụ thể — mô hình đọc-hiểu tài liệu của NVIDIA có đọc
công văn hành chính Việt Nam chính xác hơn PaddleOCR + VietOCR đang dùng không.

So sánh chỉ có nghĩa khi CÙNG một thước đo. Ở đây dùng lại đúng bản gõ tay trong
services/ocr-service/tests/moc_chuan/ và đúng cách tính CER của do_cer.py.

    python training/thu_nemotron.py

LƯU Ý VỀ trust_remote_code: mô hình này chạy kèm 10 tệp .py tải từ HuggingFace, và
transformers sẽ THỰC THI chúng. Ở đây chấp nhận vì là kho chính thức của NVIDIA,
nhưng đó là một quyết định có ý thức chứ không phải mặc nhiên.
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import argparse
import pathlib
import re
import time
import unicodedata

GOC_KHO = pathlib.Path(__file__).resolve().parents[1]
MOC_CHUAN = GOC_KHO / "services/ocr-service/tests/moc_chuan"
THU_MUC_ANH = GOC_KHO / "data/congvan"

# Lời nhắc mặc định của NVIDIA: xuất markdown kèm khung và lớp bố cục.
NHAC = "</s><s><predict_bbox><predict_classes><output_markdown><predict_no_text_in_pic>"


def chuan_hoa(chuoi: str) -> str:
    return " ".join(unicodedata.normalize("NFC", chuoi).split())


def khoang_cach(a, b) -> int:
    truoc = list(range(len(b) + 1))
    for i, ka in enumerate(a, 1):
        hien_tai = [i]
        for j, kb in enumerate(b, 1):
            hien_tai.append(min(truoc[j] + 1, hien_tai[j - 1] + 1, truoc[j - 1] + (ka != kb)))
        truoc = hien_tai
    return truoc[len(b)]


def bo_markdown(chuoi: str) -> str:
    """Gỡ cú pháp markdown để còn lại chữ, cho công bằng với bên chỉ trả chữ thuần."""
    chuoi = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", chuoi)      # ảnh
    chuoi = re.sub(r"</?[a-zA-Z][^>]*>", " ", chuoi)          # thẻ html
    chuoi = re.sub(r"[*_`#>|]+", " ", chuoi)                  # dấu nhấn, tiêu đề, bảng
    chuoi = re.sub(r"^[ \t]*[-+]{2,}[ \t]*$", " ", chuoi, flags=re.M)
    return chuoi


def main() -> None:
    bo = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    bo.add_argument("--thiet-bi", default=None, help="cuda:0 hoặc cpu; để trống thì tự chọn")
    bo.add_argument("--so-token", type=int, default=9000)
    tham_so = bo.parse_args()

    import torch
    from PIL import Image
    from huggingface_hub import snapshot_download
    from transformers import AutoModel, AutoProcessor, AutoTokenizer, GenerationConfig

    thu_muc = pathlib.Path(snapshot_download("nvidia/NVIDIA-Nemotron-Parse-2.0"))
    sys.path.insert(0, str(thu_muc))
    thiet_bi = tham_so.thiet_bi or ("cuda:0" if torch.cuda.is_available() else "cpu")
    kieu = torch.bfloat16 if thiet_bi.startswith("cuda") else torch.float32
    print(f"Nạp Nemotron-Parse-2.0 trên {thiet_bi} ({kieu})...", flush=True)

    mo_hinh = AutoModel.from_pretrained(thu_muc, trust_remote_code=True,
                                        torch_dtype=kieu).to(thiet_bi).eval()
    tach_tu = AutoTokenizer.from_pretrained(thu_muc, trust_remote_code=True)
    bo_xu_ly = AutoProcessor.from_pretrained(thu_muc, trust_remote_code=True)
    cau_hinh_sinh = GenerationConfig.from_pretrained(thu_muc, trust_remote_code=True)
    cau_hinh_sinh.max_new_tokens = tham_so.so_token
    cau_hinh_sinh.do_sample = False
    cau_hinh_sinh.num_beams = 1
    cau_hinh_sinh.repetition_penalty = 1.1

    for tep_moc in sorted(MOC_CHUAN.glob("*.txt")):
        anh = next((p for p in THU_MUC_ANH.glob("*.jpg") if p.stem == tep_moc.stem), None)
        if anh is None:
            print(f"BỎ QUA {tep_moc.stem}: không thấy ảnh")
            continue

        bat_dau = time.time()
        dau_vao = bo_xu_ly(images=[Image.open(anh).convert("RGB")], text=NHAC,
                           return_tensors="pt", add_special_tokens=False).to(thiet_bi)
        with torch.inference_mode():
            ra = mo_hinh.generate(**dau_vao, generation_config=cau_hinh_sinh)
        tho = tach_tu.batch_decode(ra, skip_special_tokens=True)[0]
        troi = time.time() - bat_dau

        doc = chuan_hoa(bo_markdown(tho))
        dung = chuan_hoa(tep_moc.read_text(encoding="utf-8"))
        sai_kt = khoang_cach(dung, doc)
        sai_tu = khoang_cach(dung.split(), doc.split())
        print(f"\n{anh.name}")
        print(f"  CER : {sai_kt / max(len(dung), 1) * 100:6.2f}%   ({sai_kt} lỗi / {len(dung)} ký tự)")
        print(f"  WER : {sai_tu / max(len(dung.split()), 1) * 100:6.2f}%")
        print(f"  thời gian {troi:.1f}s · đọc ra {len(doc)} ký tự")
        (GOC_KHO / f"training/du_lieu/nemotron_{anh.stem}.md").write_text(tho, encoding="utf-8")


if __name__ == "__main__":
    main()
