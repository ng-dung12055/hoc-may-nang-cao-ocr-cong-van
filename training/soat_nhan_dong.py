"""Soát nhãn crop dòng trong HTML, xuất/nhập JSON; không tự đóng băng tập test."""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def create(root):
    labels = root / "nhan_dong_NHAP.tsv"
    with labels.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    if not rows:
        raise ValueError("Chưa có nhãn dòng nháp")
    hashes = {labels.name: sha256(labels)}
    records = []
    for row in rows:
        name = row["anh_dong"]
        path = (root / name).resolve()
        if not path.is_relative_to(root.resolve()) or not path.is_file():
            raise ValueError(f"Ảnh không hợp lệ: {name}")
        hashes[name] = sha256(path)
        records.append({"anh_dong": name, "nhan": row["nhan"], "reviewed": False})
    if len({r["anh_dong"] for r in records}) != len(records):
        raise ValueError("Ảnh dòng trùng trong TSV")
    binding = hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()
    manifest = {"schema": "line-review-source-v1", "bundle_sha256": binding,
                "created_at": datetime.now(timezone.utc).isoformat(), "source_sha256": hashes,
                "records": records}
    (root / "nguon_soat_dong.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    data = json.dumps({"bundle_sha256": binding, "records": records}, ensure_ascii=False).replace("<", "\\u003c")
    page = """<!doctype html><html lang="vi"><meta charset="utf-8"><title>Soát ảnh dòng OCR</title>
<style>body{font:16px system-ui;margin:0;background:#eef2f5}header{position:sticky;top:0;background:#fff;padding:16px;border-bottom:1px solid #bbb}button,input,textarea{font:inherit}button{padding:8px;background:#0757ab;color:#fff;border:0;border-radius:4px}article{background:#fff;margin:16px;padding:16px;border:1px solid #ccc;border-radius:6px}img{max-width:100%;height:auto}textarea{display:block;width:97%;min-height:55px;margin:12px 0}small{display:block;color:#555}label{display:block;margin:12px 0}.reviewed{border-color:#238343}</style>
<header><b>Soát mọi ảnh dòng</b><p>Sửa nhãn theo chữ nhìn thấy trên crop, kể cả dòng khó. Không xóa dòng hoặc bỏ lỗi OCR. Crop hỏng/ngoài phạm vi: ghi nhận để chốt phạm vi riêng, không tự xác nhận nhãn rỗng.</p>
<label>Người soát: <input id="reviewer"></label><button id="export">Tải JSON kết quả soát</button> <span id="progress"></span><small id="storage"></small></header><main id="rows"></main>
<script type="application/json" id="source">__DATA__</script><script>
const source=JSON.parse(document.getElementById('source').textContent),key='line-review-'+source.bundle_sha256;
let state={reviewer:'',records:structuredClone(source.records)};try{const old=JSON.parse(localStorage.getItem(key));if(old&&Array.isArray(old.records)&&old.records.length===source.records.length)state=old;}catch(e){}
function save(){document.getElementById('progress').textContent=state.records.filter(r=>r.reviewed).length+'/'+state.records.length+' dòng đã soát';try{localStorage.setItem(key,JSON.stringify(state));document.getElementById('storage').textContent='Đã lưu trong trình duyệt; tải JSON để bàn giao.';}catch(e){document.getElementById('storage').textContent='Không lưu được trong trình duyệt, hãy tải JSON.';}}
const reviewer=document.getElementById('reviewer');reviewer.value=state.reviewer;reviewer.oninput=()=>{state.reviewer=reviewer.value;save();};
for(const [i,r] of state.records.entries()){const card=document.createElement('article'),caption=document.createElement('small');caption.textContent=(i+1)+'. '+r.anh_dong;const image=document.createElement('img');image.src=r.anh_dong;image.alt=r.anh_dong;image.loading='lazy';const area=document.createElement('textarea');area.value=r.nhan;const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=r.reviewed;card.className=r.reviewed?'reviewed':'';area.oninput=()=>{r.nhan=area.value;r.reviewed=false;check.checked=false;card.className='';save();};check.onchange=()=>{if(check.checked&&!r.nhan.trim()){alert('Nhãn còn rỗng; cần soát crop/phạm vi, không tự bỏ dòng này.');check.checked=false;}r.reviewed=check.checked;card.className=r.reviewed?'reviewed':'';save();};label.append(check,document.createTextNode(' Tôi đã đối chiếu nhãn với ảnh dòng.'));card.append(caption,image,area,label);document.getElementById('rows').append(card);}
document.getElementById('export').onclick=()=>{if(!state.reviewer.trim()){alert('Điền người soát trước.');return;}const data={schema:'line-review-export-v1',bundle_sha256:source.bundle_sha256,reviewer:state.reviewer,saved_at:new Date().toISOString(),records:state.records};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='nhan_dong_soat.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};save();
</script></html>""".replace("__DATA__", data)
    (root / "soat_dong.html").write_text(page, encoding="utf-8")
    print(f"Trang soát {len(records)} dòng: {root / 'soat_dong.html'}")


def import_review(root, file, out):
    manifest = json.loads((root / "nguon_soat_dong.json").read_text(encoding="utf-8"))
    review = json.loads(file.read_text(encoding="utf-8-sig"))
    if review.get("schema") != "line-review-export-v1" or review.get("bundle_sha256") != manifest["bundle_sha256"]:
        raise ValueError("Bản soát khác phiên bản nguồn")
    if not review.get("reviewer", "").strip():
        raise ValueError("Thiếu người soát")
    for name, expected in manifest["source_sha256"].items():
        path = (root / name).resolve()
        if not path.is_relative_to(root.resolve()) or not path.is_file() or sha256(path) != expected:
            raise ValueError(f"Nguồn đã đổi: {name}")
    rows = review.get("records", [])
    if len(rows) != len(manifest["records"]) or {r.get("anh_dong") for r in rows} != {
            r["anh_dong"] for r in manifest["records"]}:
        raise ValueError("Không được thêm/bỏ/trùng dòng khi soát")
    for row in rows:
        if not isinstance(row.get("nhan"), str) or type(row.get("reviewed")) is not bool:
            raise ValueError("Nhãn/cờ soát sai kiểu")
        if row["reviewed"] and not row["nhan"].strip():
            raise ValueError("Dòng nhãn rỗng chưa thể xác nhận")
    if out.exists() or out.with_suffix(".nguon.json").exists():
        raise ValueError("Không ghi đè bản soát; chọn --ra khác")
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, delimiter="\t", lineterminator="\n")
        writer.writerow(["anh_dong", "nhan", "co_can_soat"])
        writer.writerows([r["anh_dong"], r["nhan"], int(not r["reviewed"])] for r in rows)
    out.with_suffix(".nguon.json").write_text(json.dumps({"reviewer": review["reviewer"],
        "review_sha256": sha256(file), "labels_sha256": sha256(out), "bundle_sha256": manifest["bundle_sha256"],
        "lines": len(rows), "reviewed_lines": sum(r["reviewed"] for r in rows),
        "frozen_test": False, "note": "Chưa xác nhận phạm vi trang/trùng lặp; không tự đóng băng test."},
        ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã nhập {sum(r['reviewed'] for r in rows)}/{len(rows)} dòng; chưa đóng băng tập test.")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=("tao", "nhap"))
    p.add_argument("--root", type=Path, default=Path("data/test_ung_vien/nhan_dong_ung_vien"))
    p.add_argument("--tep", type=Path)
    p.add_argument("--ra", type=Path)
    a = p.parse_args()
    if a.action == "tao":
        create(a.root)
    elif a.tep and a.ra:
        import_review(a.root, a.tep, a.ra)
    else:
        p.error("Nhập cần --tep và --ra")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
