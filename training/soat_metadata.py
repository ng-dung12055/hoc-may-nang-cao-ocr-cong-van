"""Tạo trang soát metadata và nhập kết quả có hash nguồn; không tự xác nhận nhãn."""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys


FIELDS = ["so_ky_hieu", "ngay_ban_hanh", "co_quan_ban_hanh", "trich_yeu", "loai_van_ban", "nguoi_ky"]
HEADERS = ["ma_van_ban", *FIELDS, "ghi_chu"]
LABELS = {"so_ky_hieu": "Số/ký hiệu", "ngay_ban_hanh": "Ngày ban hành (dd/mm/yyyy)",
          "co_quan_ban_hanh": "Cơ quan ban hành", "trich_yeu": "Trích yếu",
          "loai_van_ban": "Loại văn bản", "nguoi_ky": "Người ký"}


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def csv_rows(path):
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, headers, rows):
    if path.exists():
        raise ValueError(f"Không ghi đè nhãn: {path}; chọn --ra thư mục phiên bản khác")
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)


def validate_review(review, manifest):
    """Bản tải từ HTML phải khớp đúng nguồn, không tự biến nháp thành gold."""
    if review.get("schema") != "metadata-review-export-v1" or review.get("bundle_sha256") != manifest["bundle_sha256"]:
        raise ValueError("Kết quả soát khác phiên bản trang/nguồn")
    reviewer = review.get("reviewer", "").strip()
    if not reviewer:
        raise ValueError("Thiếu tên/người gán nhãn")
    for path, digest in manifest["source_sha256"].items():
        if not Path(path).is_file() or sha256(path) != digest:
            raise ValueError(f"Nguồn đã thay đổi sau khi tạo trang soát: {path}")
    allowed = {r["ma_van_ban"] for r in manifest["records"]}
    seen, accepted = set(), []
    for row in review.get("records", []):
        code = row.get("ma_van_ban")
        if code not in allowed or code in seen:
            raise ValueError(f"Mã lạ hoặc trùng: {code}")
        seen.add(code)
        if row.get("reviewed") is not True:
            continue
        if any(not isinstance(row.get(k), str) for k in FIELDS):
            raise ValueError(f"{code}: trường nhãn không hợp lệ")
        if row["ngay_ban_hanh"]:
            date = datetime.strptime(row["ngay_ban_hanh"], "%d/%m/%Y")
            if date.strftime("%d/%m/%Y") != row["ngay_ban_hanh"]:
                raise ValueError(f"{code}: ngày phải đúng dd/mm/yyyy")
        if type(row.get("muc_suy_giam")) is not int or row["muc_suy_giam"] not in range(6):
            raise ValueError(f"{code}: chưa chọn mức suy giảm 0–5")
        if row.get("cach_thu_nhan") not in ("scan", "ảnh chụp"):
            raise ValueError(f"{code}: chưa chọn nhóm thu nhận")
        accepted.append(row)
    if not accepted:
        raise ValueError("Chưa có bản ghi được đánh dấu đã soát")
    return reviewer, accepted


def create_page(out):
    out.mkdir(parents=True, exist_ok=True)
    records, hashes = [], {}
    old_csv = Path("data/metadata_nhan/nhan_truong_AI_CHUA_XAC_NHAN.csv")
    if old_csv.is_file():
        hashes[str(old_csv)] = sha256(old_csv)
        for row in csv_rows(old_csv):
            code = row["ma_van_ban"]
            pdf = Path("data/test_ung_vien/scan_that") / code / "ban_quet.pdf"
            images = sorted((Path("data/test_ung_vien/scan_that/anh_soat") / code).glob("trang_*.jpg"))
            hashes[str(pdf)] = sha256(pdf)
            for image in images:
                hashes[str(image)] = sha256(image)
            records.append({**row, "pdf": os.path.relpath(pdf, out).replace("\\", "/"),
                            "images": [os.path.relpath(x, out).replace("\\", "/") for x in images],
                            "source_kind": "AI_DRAFT_FROM_HUMAN_PAGE_TRANSCRIPT",
                            "muc_suy_giam": None, "cach_thu_nhan": None, "reviewed": False})
    public_csv = Path("data/metadata_ung_vien_cong_khai/nhan_portal_CHUA_XAC_NHAN.csv")
    if public_csv.is_file():
        hashes[str(public_csv)] = sha256(public_csv)
        for row in csv_rows(public_csv):
            code = row["ma_van_ban"]
            folder = public_csv.parent / code
            pdf, source = folder / "ban_quet.pdf", folder / "nguon.json"
            info = json.loads(source.read_text(encoding="utf-8"))
            images = sorted(folder.glob("trang_*.jpg"))
            for path in [pdf, source, *images]:
                hashes[str(path)] = sha256(path)
            records.append({**row, "pdf": os.path.relpath(pdf, out).replace("\\", "/"),
                            "images": [os.path.relpath(x, out).replace("\\", "/") for x in images],
                            "portal": info["portal_url"], "source_kind": "OFFICIAL_PORTAL_DRAFT_UNVERIFIED",
                            "muc_suy_giam": None, "cach_thu_nhan": None, "reviewed": False})
    if not records or len({r["ma_van_ban"] for r in records}) != len(records):
        raise ValueError("Không có nháp hoặc mã văn bản trùng")
    bundle = {"records": records, "source_sha256": hashes}
    digest = hashlib.sha256(json.dumps(bundle, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    manifest = {"schema": "metadata-review-page-v1", "created_at": datetime.now(timezone.utc).isoformat(),
                "bundle_sha256": digest, **bundle}
    (out / "nguon_trang_soat.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    data = json.dumps({"records": records, "bundle_sha256": digest, "fields": FIELDS,
                       "labels": LABELS}, ensure_ascii=False).replace("<", "\\u003c")
    document = """<!doctype html><html lang="vi"><meta charset="utf-8">
<title>Soát nhãn metadata</title><style>
body{font:16px system-ui;margin:0;color:#162232;background:#eef2f5}header{position:sticky;top:0;background:#fff;padding:16px;border-bottom:1px solid #bbb;z-index:2}button,input,select,textarea{font:inherit}button{padding:8px 16px;margin:4px;background:#0757ab;color:white;border:0;border-radius:5px}main{max-width:1300px;margin:auto}.card{background:white;margin:20px;padding:20px;border-radius:8px;border:1px solid #ccd}.columns{display:grid;grid-template-columns:1fr 1fr;gap:20px}label{display:block;margin:12px 0}textarea{width:95%;min-height:45px}img{width:100%;height:auto}small{display:block;color:#5b6674} .warn{color:#9a3f00}a{color:#0757ab}@media(max-width:800px){.columns{grid-template-columns:1fr}}
</style><header><b>Soát metadata theo ảnh/PDF gốc</b><br>
<small>Nháp chưa phải nhãn chuẩn. Kiểm tra cả trường trống; không xem dự đoán extractor khi gán nhãn. Ngày ĐẾN khác ngày ban hành. PDF số được xếp nhóm scan theo quy ước gộp, ghi rõ PDF số trong ghi chú.</small>
<label>Người gán nhãn: <input id="reviewer" autocomplete="name"></label><button id="download">Tải kết quả soát JSON</button><span id="progress"></span><span id="saved"></span></header><main id="cards"></main>
<script id="source" type="application/json">__DATA__</script><script>
const source=JSON.parse(document.getElementById('source').textContent), key='metadata-review-'+source.bundle_sha256;
let state={reviewer:'',records:structuredClone(source.records)};
try{const old=JSON.parse(localStorage.getItem(key));if(old&&Array.isArray(old.records)&&old.records.length===source.records.length)state=old;}catch(e){}
const save=()=>{try{localStorage.setItem(key,JSON.stringify(state));document.getElementById('saved').textContent=' Đã lưu trong trình duyệt';}catch(e){document.getElementById('saved').textContent=' Không lưu được trong trình duyệt; hãy tải JSON';}document.getElementById('progress').textContent=state.records.filter(r=>r.reviewed).length+'/'+state.records.length+' bản đã soát';};
const reviewer=document.getElementById('reviewer');reviewer.value=state.reviewer;reviewer.oninput=()=>{state.reviewer=reviewer.value;save();};
for(const [i,r] of state.records.entries()){
const article=document.createElement('article');article.className='card';const h=document.createElement('h2');h.textContent=(i+1)+'. '+r.ma_van_ban;article.append(h);
const note=document.createElement('small');note.className='warn';note.textContent=r.source_kind+' — Nhãn chưa xác nhận; portal có thể khác PDF.';article.append(note);
const link=document.createElement('a');link.href=r.pdf;link.target='_blank';link.textContent='Mở toàn bộ PDF';article.append(link);
const columns=document.createElement('div');columns.className='columns';const pictures=document.createElement('div');for(const url of r.images){const img=document.createElement('img');img.src=url;img.loading='lazy';img.alt='Trang nguồn '+r.ma_van_ban;pictures.append(img);}const form=document.createElement('div');
for(const f of [...source.fields,'ghi_chu']){const label=document.createElement('label');label.textContent=source.labels[f]||'Ghi chú (PDF số/scan, trường không đọc được...)';const area=document.createElement('textarea');area.value=r[f]||'';area.oninput=()=>{r[f]=area.value;r.reviewed=false;check.checked=false;save();};label.append(area);form.append(label);}
for(const [field,title,options] of [['muc_suy_giam','Mức suy giảm (đánh giá theo ảnh)',[[0,'0: sạch'],[1,'1: nhẹ'],[2,'2: vừa nhẹ'],[3,'3: vừa'],[4,'4: nặng'],[5,'5: rất nặng']]],['cach_thu_nhan','Cách thu nhận / nhóm',[['scan','Scan hoặc PDF số (ghi chú phân biệt)'],['ảnh chụp','Ảnh chụp điện thoại']]]]){
const label=document.createElement('label');label.textContent=title;const select=document.createElement('select');const empty=document.createElement('option');empty.value='';empty.textContent='Chưa chọn';select.append(empty);for(const [v,t] of options){const o=document.createElement('option');o.value=String(v);o.textContent=t;select.append(o);}select.value=r[field]===null?'':String(r[field]);select.onchange=()=>{r[field]=field==='muc_suy_giam'?(select.value===''?null:Number(select.value)):select.value;r.reviewed=false;check.checked=false;save();};label.append(select);form.append(label);}
const confirm=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=r.reviewed;check.onchange=()=>{if(check.checked&&(r.muc_suy_giam===null||!r.cach_thu_nhan)){alert('Chọn mức suy giảm và cách thu nhận trước.');check.checked=false;}r.reviewed=check.checked;save();};confirm.append(check,document.createTextNode(' Tôi đã đối chiếu tất cả trường với PDF, kể cả ô trống.'));form.append(confirm);columns.append(pictures,form);article.append(columns);document.getElementById('cards').append(article);}
document.getElementById('download').onclick=()=>{if(!state.reviewer.trim()){alert('Điền người gán nhãn trước.');return;}const output={schema:'metadata-review-export-v1',bundle_sha256:source.bundle_sha256,reviewer:state.reviewer,saved_at:new Date().toISOString(),records:state.records};const url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='nhan_metadata_soat.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};save();
</script></html>""".replace("__DATA__", data)
    (out / "soat_metadata.html").write_text(document, encoding="utf-8")
    print(f"Trang soát {len(records)} nhãn nháp: {out / 'soat_metadata.html'}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="action", required=True)
    create = sub.add_parser("tao")
    create.add_argument("--ra", type=Path, default=Path("data/metadata_nhan"))
    load = sub.add_parser("nhap")
    load.add_argument("tep", type=Path)
    load.add_argument("--nguon", type=Path, default=Path("data/metadata_nhan/nguon_trang_soat.json"))
    load.add_argument("--ra", type=Path, required=True, help="Thư mục phiên bản mới; không ghi đè CSV cũ")
    a = p.parse_args()
    if a.action == "tao":
        create_page(a.ra)
        return
    manifest = json.loads(a.nguon.read_text(encoding="utf-8"))
    review = json.loads(a.tep.read_text(encoding="utf-8-sig"))
    reviewer, rows = validate_review(review, manifest)
    a.ra.mkdir(parents=True, exist_ok=True)
    label_file, group_file, report_file = (a.ra / n for n in
                                         ("nhan_truong.csv", "phan_nhom.csv", "ho_so_nhan.json"))
    if any(x.exists() for x in (label_file, group_file, report_file)):
        raise ValueError("Thư mục phiên bản đã có nhãn/hồ sơ; không ghi đè")
    write_csv(label_file, HEADERS, [{k: r.get(k, "") for k in HEADERS} for r in rows])
    keys = ["ma_van_ban", "muc_suy_giam", "cach_thu_nhan"]
    write_csv(group_file, keys, [{k: r[k] for k in keys} for r in rows])
    report_file.write_text(json.dumps({"status": "USER_REVIEW_IMPORTED", "n": len(rows),
        "enough_for_metadata_benchmark": len(rows) >= 50, "reviewer": reviewer,
        "imported_at": datetime.now(timezone.utc).isoformat(), "review_sha256": sha256(a.tep),
        "manifest_sha256": sha256(a.nguon), "labels_sha256": sha256(label_file),
        "groups_sha256": sha256(group_file), "source_sha256": manifest["source_sha256"]},
        ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã nhập {len(rows)}/50 nhãn được đánh dấu đã soát; chưa chạy phép đo metadata.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
