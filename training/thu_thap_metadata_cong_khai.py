"""Tải văn bản công khai và metadata do cổng chính thức công bố để chuẩn bị gán nhãn."""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import quote, unquote, urljoin, urlparse
from urllib.request import Request, urlopen


PORTALS = ["https://sha.quangngai.gov.vn/van-ban", "https://bto.quangngai.gov.vn/van-ban",
           "https://konplong.quangngai.gov.vn/van-ban", "https://trabong.quangngai.gov.vn/tra-cuu-van-ban",
           "https://tragiang.quangngai.gov.vn/van-ban", "https://quangngai.gov.vn/van-ban"]
FIELDS = ["ma_van_ban", "so_ky_hieu", "ngay_ban_hanh", "co_quan_ban_hanh",
          "trich_yeu", "loai_van_ban", "nguoi_ky", "ghi_chu"]


class Bang(HTMLParser):
    """Đọc ô bảng và link đính kèm, không thực thi JavaScript của trang nguồn."""
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.link = [], None, None, None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = {"parts": [], "links": []}
        elif tag == "a" and self.cell is not None:
            self.link = {"href": attrs.get("href", ""), "parts": []}

    def handle_data(self, text):
        if self.cell is not None:
            self.cell["parts"].append(text)
        if self.link is not None:
            self.link["parts"].append(text)

    def handle_endtag(self, tag):
        if tag == "a" and self.link is not None:
            if self.cell is not None:
                self.cell["links"].append({"href": self.link["href"],
                                           "text": " ".join("".join(self.link["parts"]).split())})
            self.link = None
        elif tag in ("td", "th") and self.cell is not None:
            self.row.append({"text": " ".join("".join(self.cell["parts"]).split()),
                             "links": self.cell["links"]})
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def fetch(url, limit):
    # Mã hóa Unicode/khoảng trắng, giữ escape đã có và query gốc.
    url = quote(url, safe=":/?=&%+#")
    with urlopen(Request(url, headers={"User-Agent": "Academic-document-evaluation/1.0"}), timeout=45) as r:
        raw = r.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Tệp vượt giới hạn tải đã định")
    return raw


def table(raw):
    p = Bang()
    p.feed(raw.decode("utf-8", errors="replace"))
    return p.rows


def candidates(rows, base):
    found = []
    for row in rows:
        if len(row) < 5 or not row[0]["text"].isdigit():
            continue
        dates = [i for i, c in enumerate(row) if re.fullmatch(r"\d{2}/\d{2}/\d{4}", c["text"])]
        if not dates:
            continue
        date_index = dates[0]
        pdfs = [a for c in row for a in c["links"]
                if urlparse(a["href"]).path.lower().endswith(".pdf")]
        # Chọn PDF chính theo tên, trước khi chạy OCR; không chọn theo độ đúng.
        pdfs = [a for a in pdfs if not any(w in a["text"].lower() for w in
                                         ("phụ lục", "danh sách", "ds ", "thông tin tài khoản"))]
        if not pdfs:
            continue
        title = row[1]["text"]
        if any(w in title.lower() for w in ("thông tin tài khoản", "danh sách", "người có công")):
            continue
        detail = next((urljoin(base, a["href"]) for a in row[1]["links"]
                       if urlparse(a["href"]).path.endswith(".html")), None)
        found.append({"title": title, "number": row[date_index - 1]["text"],
                      "date": row[date_index]["text"], "detail_url": detail,
                      "pdf_url": urljoin(base, pdfs[0]["href"]), "portal_url": base})
    return found


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ra", type=Path, default=Path("data/metadata_ung_vien_cong_khai"))
    p.add_argument("--so-van-ban", type=int, default=60)
    p.add_argument("--so-moi-nguon", type=int, default=15,
                   help="Giới hạn mỗi cổng để không lấy gần hết mẫu từ một cơ quan")
    p.add_argument("--nguon", action="append", help="URL bảng văn bản chính thức; lặp để thêm")
    a = p.parse_args()
    if a.so_van_ban < 1 or a.so_moi_nguon < 1:
        raise ValueError("Số văn bản phải dương")
    a.ra.mkdir(parents=True, exist_ok=True)
    status = {"schema": "public-metadata-candidate-collection-v1",
              "status": "COLLECTING", "started_at": datetime.now(timezone.utc).isoformat(),
              "human_field_reviewed": False, "benchmark_results": False,
              "selection_rule": "Bảng chính thức, PDF đầu tiên không mang tên phụ lục/danh sách; "
                                "bỏ mục tài khoản, danh sách và người có công; <=20 trang, <=15MiB; "
                                "không chọn theo kết quả OCR/extractor",
              "documents": [], "errors": [], "portal_snapshots": []}
    status["max_documents_per_portal"] = a.so_moi_nguon
    def save():
        tmp = a.ra / "nguon.dang_ghi"
        tmp.write_text(json.dumps(status, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(a.ra / "nguon.json")
    save()
    import pymupdf
    seen, labels = set(), []
    for portal in a.nguon or PORTALS:
        if len(labels) >= a.so_van_ban:
            break
        try:
            raw_html = fetch(portal, 4 * 1024 * 1024)
            tag = urlparse(portal).hostname.split(".")[0]
            snapshot = a.ra / f"portal_{tag}.html"
            snapshot.write_bytes(raw_html)
            status["portal_snapshots"].append({"url": portal, "path": str(snapshot),
                                               "sha256": hashlib.sha256(raw_html).hexdigest()})
            found = candidates(table(raw_html), portal)
            print(f"{portal}: {len(found)} mục PDF", flush=True)
            count_portal = 0
            for item in found:
                if len(labels) >= a.so_van_ban or count_portal >= a.so_moi_nguon:
                    break
                try:
                    key = hashlib.sha256(item["pdf_url"].encode()).hexdigest()[:12]
                    code = f"PUBLIC_{tag.upper()}_{key}"
                    out = a.ra / code
                    out.mkdir(exist_ok=True)
                    pdf = out / "ban_quet.pdf"
                    raw = pdf.read_bytes() if pdf.exists() else fetch(item["pdf_url"], 15 * 1024 * 1024)
                    if not raw.startswith(b"%PDF"):
                        raise ValueError("Đính kèm không phải PDF")
                    digest = hashlib.sha256(raw).hexdigest()
                    if digest in seen:
                        continue
                    with pymupdf.open(stream=raw, filetype="pdf") as doc:
                        if not 1 <= len(doc) <= 20:
                            raise ValueError("Ngoài phạm vi 1–20 trang đã định")
                        info = {**item, "ma_van_ban": code, "pdf_sha256": digest, "pages": len(doc),
                                "source_kind": "official_portal_metadata_not_yet_verified_against_pdf",
                                "human_field_reviewed": False, "muc_suy_giam": None,
                                "cach_thu_nhan": None}
                        text = "\n\n".join(pg.get_text() for pg in doc)
                        info["text_layer_characters"] = len(text)
                        # Lớp chữ PDF chỉ là tài liệu đối chiếu, tuyệt đối không giả làm OCR.
                        (out / "lop_chu_PDF_CHUA_SOAT.txt").write_text(text, encoding="utf-8")
                        for page_number in sorted({0, len(doc) - 1}):
                            doc[page_number].get_pixmap(dpi=110).save(str(out / f"trang_{page_number+1:04d}.jpg"))
                    if not pdf.exists():
                        pdf.write_bytes(raw)
                    if item["detail_url"]:
                        try:
                            detail = fetch(item["detail_url"], 4 * 1024 * 1024)
                            (out / "trang_nguon.html").write_bytes(detail)
                            pairs = {r[0]["text"].strip().rstrip(":"): r[1]["text"]
                                     for r in table(detail) if len(r) == 2}
                            info["portal_fields"] = pairs
                        except Exception as e:
                            info["detail_error"] = str(e)
                    fields = info.get("portal_fields", {})
                    label = {"ma_van_ban": code, "so_ky_hieu": item["number"],
                             "ngay_ban_hanh": item["date"],
                             "co_quan_ban_hanh": fields.get("Cơ quan ban hành", ""),
                             "trich_yeu": item["title"], "loai_van_ban": fields.get("Loại văn bản", ""),
                             "nguoi_ky": fields.get("Người ký", ""),
                             "ghi_chu": "NHÁP PORTAL, CHƯA SOÁT THEO PDF. Ô trống có thể do thiếu metadata portal, "
                                        "không xác nhận trường vắng mặt trong văn bản."}
                    (out / "nguon.json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
                    seen.add(digest)
                    labels.append(label)
                    count_portal += 1
                    status["documents"].append(info)
                    save()
                    print(f"Đã tải {len(labels)}: {code}, {info['pages']} trang", flush=True)
                    time.sleep(.25)
                except Exception as e:
                    status["errors"].append({"url": item["pdf_url"], "error": str(e)})
                    save()
        except Exception as e:
            status["errors"].append({"url": portal, "error": str(e)})
            save()
    with (a.ra / "nhan_portal_CHUA_XAC_NHAN.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(labels)
    status.update(status="COLLECTION_FINISHED_LABEL_REVIEW_PENDING", n=len(labels),
                  finished_at=datetime.now(timezone.utc).isoformat())
    save()
    print(f"{len(labels)} PDF ứng viên, không phải {len(labels)} nhãn gold đã xác nhận.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
