"""Áp dụng ghi chép đối chiếu ảnh, giữ riêng với nhãn chuẩn và OCR gốc."""

import copy
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path


GOC = Path("data/test_ung_vien/scan_that")
TEN_RA = "ban_nhap_AI_DOI_CHIEU_CHUA_XAC_NHAN"


def main():
    spec_path = GOC / "doi_chieu_ai.json"
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    ds = json.loads((GOC / "danh_sach_uu_tien.json").read_text(encoding="utf-8"))
    edits = {(p["code"], p["page"]): p for p in spec["pages"]}
    if len(edits) != len(spec["pages"]):
        raise ValueError("Trung ban ghi doi chieu")
    report = {
        "status": spec["status"], "scope": spec["scope"],
        "reviewer": "OpenAI Codex (AI), khong phai nguoi gan nhan",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "spec_sha256": hashlib.sha256(spec_path.read_bytes()).hexdigest(),
        "pages": [], "unused_replacements": [],
    }
    used = set()
    for item in ds:
        code = item["ma_van_ban"]
        folder = GOC / code
        original = json.loads((folder / "ban_nhap_tesseract_CHUA_SOAT.json")
                              .read_text(encoding="utf-8"))
        pdf_sha = hashlib.sha256((folder / "ban_quet.pdf").read_bytes()).hexdigest()
        if original["pdf_sha256"] != pdf_sha:
            raise ValueError(f"{code}: PDF da doi")
        pages = []
        for page in original["pages"]:
            n = page["page"]
            key = code, n
            if key not in edits:
                raise ValueError(f"Chua co ban ghi doi chieu: {code}/{n}")
            used.add(key)
            edit = edits[key]
            name = {"original": "ban_nhap_tesseract_CHUA_SOAT.json",
                    "2x": "ban_nhap_tesseract_2x_CHUA_SOAT.json",
                    "rotated": "ban_nhap_da_xoay_CHUA_SOAT.json"}[edit["base"]]
            base = json.loads((folder / name).read_text(encoding="utf-8"))
            if base["pdf_sha256"] != pdf_sha:
                raise ValueError(f"{code}: ban nhap nguon khong khop PDF")
            base_page = next(p for p in base["pages"] if p["page"] == n)
            text = edit.get("text", base_page["text"])
            if edit.get("drop_first_line"):
                text = text.split("\n", 1)[1]
            # Thay ký tự dựa trên ảnh; không tự sửa chính tả bằng từ điển.
            for old, new in edit.get("replacements", []):
                if old == new:
                    continue
                if old not in text:
                    report["unused_replacements"].append(
                        {"code": code, "page": n, "old": old})
                    continue
                text = text.replace(old, new)
            anchor = edit.get("prefix_anchor")
            if anchor:
                if anchor not in text:
                    raise ValueError(f"{code}/{n}: thieu moc dau {anchor}")
                text = edit["prefix_text"] + text[text.index(anchor):]
            anchor = edit.get("tail_anchor")
            if anchor:
                if anchor not in text:
                    raise ValueError(f"{code}/{n}: thieu moc cuoi {anchor}")
                text = text[:text.index(anchor) + len(anchor)] + "\n" + edit["tail_text"]
            text = edit.get("prepend", "") + text
            reviewed = copy.deepcopy(base_page)
            reviewed.pop("confidence", None)
            reviewed.update(text=text.strip() + "\n", reviewer_type="AI",
                            human_reviewed=False, review_notes=edit["notes"],
                            source_draft=name)
            pages.append(reviewed)
            report["pages"].append({"code": code, "page": n,
                "pdf_sha256": pdf_sha, "human_reviewed": False,
                "placeholders": re.findall(r"\[CHUA_DOC_CHAC[^\]]*\]", text),
                "notes": edit["notes"]})
        result = {"code": code, "pdf_sha256": pdf_sha, "status": spec["status"],
                  "reviewer_type": "AI", "human_reviewed": False,
                  "scope": spec["scope"], "pages": pages}
        (folder / f"{TEN_RA}.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        (folder / f"{TEN_RA}.txt").write_text(
            "\n".join(f"=== TRANG {p['page']} ===\n{p['text']}" for p in pages),
            encoding="utf-8")
    if used != edits.keys():
        raise ValueError("Ban ghi doi chieu ngoai danh sach ung vien")
    (GOC / "bao_cao_doi_chieu_ai.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    md = ["# Bản đối chiếu do trợ lý AI thực hiện — chưa phải nhãn chuẩn",
          "", f"Đã xem ảnh và sửa bản nháp cho {len(ds)} văn bản, {len(used)} trang.",
          "Mọi trang vẫn chưa được người gán nhãn xác nhận; chưa có số CER/WER mới.",
          "", "Mở `soat_tay.html`: ô sửa đã chứa bản nháp đã đối chiếu.",
          "Nếu đã lưu tiến độ riêng trước đây, hãy giữ bản sao trước khi nạp vào trang này.",
          "Không tự thay bằng bản mới nếu bản cũ đã có chỉnh sửa của người soát.",
          "", "## Những trang có chữ chưa đọc chắc", ""]
    for p in report["pages"]:
        if p["placeholders"]:
            md.append(f"- **{p['code']} — trang {p['page']}**: "
                      + ", ".join(f"`{x}`" for x in p["placeholders"]))
    md.extend(["", "## Các quy ước phải thống nhất trước khi khóa nhãn", "",
        "- Bản nháp chưa phiên âm đầy đủ dấu tròn, chữ ký và một số chữ viết tay.",
        "  Không được im lặng bỏ các vùng này khi báo kết quả toàn trang.",
        "- Chữ xuyên từ mặt sau, mẩu giấy chồng lên trang và vùng nguồn bị cắt cần",
        "  quy ước vùng đánh giá rõ ràng, khóa trước khi chạy mô hình.",
        "- Bảng đang chép theo hàng, trái sang phải. Các ô trống giữ trống.",
        "  Mã hóa số trên cao, đường kính, dấu gạch và cách nối dòng cần được xác nhận.",
        "- Giữ lỗi chữ có sẵn trong nguồn, không sửa ngữ pháp hay nội dung pháp lý.",
        "- Soát lại cả trang, không chỉ các chỗ trợ lý đánh dấu.",
        "", "## Ghi chú đối chiếu từng trang", ""])
    for p in report["pages"]:
        md.append(f"### {p['code']} — trang {p['page']}\n")
        md.extend(f"- {note}" for note in p["notes"])
        md.append("")
    (GOC / "BAO_CAO_SOAT_AI.md").write_text("\n".join(md), encoding="utf-8")
    print(f"Da tao ban nhap AI cho {len(ds)} van ban/{len(used)} trang. "
          f"Thay the khong khop: {len(report['unused_replacements'])}")


if __name__ == "__main__":
    main()
