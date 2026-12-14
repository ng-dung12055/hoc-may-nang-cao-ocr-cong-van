"""Tạo trang soát OCR nháp và gói PDF quét ứng viên, chưa có nhãn chuẩn."""

import html
import json
import zipfile
from pathlib import Path

import fitz
from PIL import Image


GOC = Path("data/test_ung_vien/scan_that")


def ban_nhap(thu_muc: Path) -> tuple[Path, dict]:
    """Ưu tiên bản đã đối chiếu, vẫn cần người gán nhãn xác nhận."""
    tep = thu_muc / "ban_nhap_AI_DOI_CHIEU_CHUA_XAC_NHAN.json"
    if tep.exists():
        return tep, json.loads(tep.read_text(encoding="utf-8"))
    tep = thu_muc / "ban_nhap_da_xoay_CHUA_SOAT.json"
    if not tep.exists():
        tep = thu_muc / "ban_nhap_tesseract_CHUA_SOAT.json"
    return tep, json.loads(tep.read_text(encoding="utf-8"))


def tao_anh(pdf: Path, ma: str, so_trang: int, xoay: int) -> Path:
    """Chỉ tạo ảnh xem; giữ nguyên PDF nguồn và OCR nháp."""
    ra = GOC / "anh_soat" / ma / f"trang_{so_trang:04d}.jpg"
    ra.parent.mkdir(parents=True, exist_ok=True)
    with fitz.open(pdf) as doc:
        trang = doc[so_trang - 1]
        # Pillow dùng góc ngược chiều kim đồng hồ; PyMuPDF dùng chiều ngược lại.
        pix = trang.get_pixmap(matrix=fitz.Matrix(2, 2).prerotate((-xoay) % 360),
                               alpha=False)
    anh = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    anh.save(ra, quality=88, optimize=True)
    return ra


def main() -> None:
    ds = json.loads((GOC / "danh_sach_uu_tien.json").read_text(encoding="utf-8"))
    goi = Path(f"output/scan_doc_lap_{len(ds)}_ung_vien_CHUA_SOAT.zip")
    phan = []
    tong_trang = 0
    for muc in ds:
        ma = muc["ma_van_ban"]
        thu_muc = GOC / ma
        tep_nhap, nhap = ban_nhap(thu_muc)
        tep_2x = thu_muc / "ban_nhap_tesseract_2x_CHUA_SOAT.json"
        nhap_2x = json.loads(tep_2x.read_text(encoding="utf-8")) if tep_2x.exists() else None
        if nhap_2x and nhap_2x["pdf_sha256"] != nhap["pdf_sha256"]:
            raise ValueError(f"{ma}: bản OCR nháp 2x không khớp PDF")
        trang_2x = {p["page"]: p for p in nhap_2x["pages"]} if nhap_2x else {}
        nguon = json.loads((thu_muc / "nguon.json").read_text(encoding="utf-8"))
        pdf = thu_muc / "ban_quet.pdf"
        with fitz.open(pdf) as doc:
            if len(doc) != len(nhap["pages"]):
                raise ValueError(f"{ma}: số trang PDF khác OCR nháp")
        phan.append(f'<section class="doc" id="{html.escape(ma)}" '
                    f'data-sha="{html.escape(nguon["sha256"])}">'
                    f'<h2>{html.escape(ma)} — {html.escape(muc["loai_van_ban"])}</h2>'
                    f'<p>{html.escape(muc["co_quan_ban_hanh"])} · '
                    f'<a href="{html.escape(nguon["pdf_url"], quote=True)}" '
                    f'target="_blank" rel="noopener">PDF trên cổng nguồn</a> · '
                    f'<a href="{html.escape(ma)}/ban_quet.pdf" target="_blank">PDF trong gói</a></p>')
        for p in nhap["pages"]:
            n = p["page"]
            xoay = p.get("rotation_degrees_counterclockwise", 0)
            anh = tao_anh(pdf, ma, n, xoay)
            thay_the = trang_2x.get(n)
            ghi_chu = ''.join(f'<li>{html.escape(note)}</li>'
                              for note in p.get('review_notes', []))
            ghi_chu_html = (f'<div class="notice"><strong>Bản nháp đã được AI '
                             f'đối chiếu, chưa có xác nhận của người gán nhãn.</strong>'
                             f'<ul>{ghi_chu}</ul></div>') if ghi_chu else ''
            nhan_ban_nhap = ('Bản nháp đã được AI đối chiếu' if p.get('reviewer_type') == 'AI'
                            else f'OCR nháp · độ tin cậy máy: {p.get("confidence", "--")}%')
            goi_y_2x = (f'<details><summary>OCR nháp thứ hai (ảnh 2x, '
                         f'độ tin cậy máy {thay_the["confidence"]}%)</summary>'
                         f'<pre>{html.escape(thay_the["text"])}</pre></details>') \
                        if thay_the else ''
            phan.append(
                f'<article><div><h3>Trang {n}</h3>'
                f'<img src="{html.escape(anh.relative_to(GOC).as_posix())}" '
                f'alt="Ảnh quét trang {n} của {html.escape(ma)}"></div>'
                f'<div><p>{nhan_ban_nhap} · xoay ảnh: {xoay}°</p>'
                f'{ghi_chu_html}'
                f'<textarea data-page="{n}" spellcheck="false">'
                f'{html.escape(p["text"])}</textarea>'
                f'{goi_y_2x}'
                f'<label><input type="checkbox" class="checked"> '
                f'Đã đối chiếu toàn bộ trang với ảnh</label> '
                f'<button type="button" onclick="savePage(this)">Tải nhãn trang</button>'
                f'</div></article>')
            tong_trang += 1
        phan.append('<button type="button" class="save" onclick="saveDoc(this)">'
                    'Tải ban_chuan.txt sau khi soát hết các trang</button></section>')

    trang = '''<!doctype html><html lang="vi"><meta charset="utf-8">
<title>Soát {so_van_ban} văn bản quét ứng viên</title>
<style>
body{font:16px system-ui;max-width:1600px;margin:auto;padding:20px;color:#162334}
section{border-top:3px solid #3375ba;margin:36px 0;padding-top:16px}
article{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:22px 0;
 border:1px solid #ccd7e2;padding:12px;background:#f8fafc}
img{width:100%;height:auto}textarea{width:100%;height:72vh;box-sizing:border-box;
 font:15px/1.45 monospace;white-space:pre-wrap}button{padding:8px 12px;cursor:pointer}
details{margin:12px 0}pre{white-space:pre-wrap;max-height:40vh;overflow:auto;
 background:#eef2f5;padding:10px}
.notice{background:#fff3d6;border:1px solid #d69e32;padding:12px}
@media(max-width:800px){article{grid-template-columns:1fr}textarea{height:45vh}}
</style><h1>Soát bản quét ứng viên</h1>
<p class="notice"><strong>Chưa có nhãn chuẩn.</strong> Cột chữ là bản nháp từ OCR Tesseract,
có thể sai hoặc thiếu cả dòng; một số trang đã được trợ lý AI sửa và ghi chú.
Hãy xem ảnh và sửa từng dòng, kể cả bảng/phụ lục.
Chỉ đánh dấu trang sau khi đã đối chiếu toàn bộ. Không dùng trực tiếp bản nháp này
để tính CER/WER hoặc ghi số vào bài báo.</p>
<p>Trang này hoạt động ngoại tuyến. Sau khi soát, nút tải từng trang tạo tệp
<code>trang_0001.txt</code> cho <code>ban_chuan_trang/</code>; nút cuối mỗi văn bản
tạo <code>ban_chuan.txt</code>. Đặt các tệp đã soát vào
<code>data/test_doc_lap/&lt;ma_van_ban&gt;/</code> cùng PDF và
<code>thong_tin.json</code> đã xác nhận. OCR nháp không tạo tự động nhãn dòng.</p>
<p><button type="button" onclick="saveProgress()">Tải tiến độ soát (.json)</button>
<label>Nạp tiến độ đã lưu: <input type="file" accept="application/json,.json"
 onchange="loadProgress(this)"></label>. Hãy tải tiến độ trước khi đóng trang.</p>
''' + "\n".join(phan) + '''
<script>
function download(name,text){const a=document.createElement('a');
 const u=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
function saveProgress(){const docs={};
 for(const doc of document.querySelectorAll('.doc')){
  docs[doc.id]={sha256:doc.dataset.sha,pages:[...doc.querySelectorAll('article')]
   .map(a=>({page:Number(a.querySelector('textarea').dataset.page),
             text:a.querySelector('textarea').value,
             reviewed:a.querySelector('.checked').checked}))}}
 download('tien_do_soat.json',JSON.stringify({format:'ocr-scan-review-v1',
  saved_at:new Date().toISOString(),docs},null,2))}
async function loadProgress(input){const file=input.files[0];if(!file)return;
 try{const saved=JSON.parse(await file.text());
  if(saved.format!=='ocr-scan-review-v1'||!saved.docs||typeof saved.docs!=='object')
   throw Error('Định dạng tiến độ không đúng');
  const changes=[];
  for(const doc of document.querySelectorAll('.doc')){
   const item=saved.docs[doc.id];if(!item)continue;
   if(item.sha256!==doc.dataset.sha)throw Error('PDF nguồn đã thay đổi: '+doc.id);
   if(!Array.isArray(item.pages))throw Error('Thiếu trang: '+doc.id);
   for(const a of doc.querySelectorAll('article')){
    const page=Number(a.querySelector('textarea').dataset.page);
    const value=item.pages.find(p=>p.page===page);if(!value)continue;
    if(typeof value.text!=='string'||typeof value.reviewed!=='boolean')
     throw Error('Nhãn trang không hợp lệ: '+doc.id+' '+page);
    changes.push({a,value})}}
  for(const {a,value} of changes){a.querySelector('textarea').value=value.text;
   a.querySelector('.checked').checked=value.reviewed}
  alert('Đã nạp tiến độ cho '+changes.length+' trang.');
 }catch(err){alert('Không nạp được tiến độ: '+err.message)}
 input.value=''}
function hasUnresolved(text){return /\\[CHUA_DOC_CHAC[^\\]]*\\]/.test(text)}
function savePage(button){const item=button.closest('article');
 if(!item.querySelector('.checked').checked){alert('Hãy soát và đánh dấu trang trước.');return}
 if(hasUnresolved(item.querySelector('textarea').value)){
  alert('Còn chữ chưa đọc chắc. Hãy xác nhận và thay các dấu CHUA_DOC_CHAC trước khi xuất nhãn.');return}
 const code=button.closest('.doc').id,n=item.querySelector('textarea').dataset.page;
 download(code+'_trang_'+n.padStart(4,'0')+'.txt',
          item.querySelector('textarea').value.trim()+'\\n')}
function saveDoc(button){const doc=button.closest('.doc');
 const pages=[...doc.querySelectorAll('article')];
 if(pages.some(p=>!p.querySelector('.checked').checked)){
  alert('Còn trang chưa được đánh dấu đã soát.');return}
 if(pages.some(p=>hasUnresolved(p.querySelector('textarea').value))){
  alert('Còn chữ chưa đọc chắc. Hãy xác nhận và thay các dấu CHUA_DOC_CHAC trước khi xuất nhãn.');return}
 download(doc.id+'_ban_chuan.txt',pages.map(p=>p.querySelector('textarea').value.trim())
          .join('\\n')+'\\n')}
</script></html>'''
    trang = trang.replace("{so_van_ban}", str(len(ds)))
    (GOC / "soat_tay.html").write_text(trang, encoding="utf-8")

    goi.parent.mkdir(parents=True, exist_ok=True)
    chung = [GOC / n for n in ("danh_sach_uu_tien.json",
             "bao_cao_trung_lap_so_bo.json", "HUONG_DAN.md", "soat_tay.html")]
    chung.extend(GOC / n for n in ("doi_chieu_ai.json", "bao_cao_doi_chieu_ai.json",
                                 "BAO_CAO_SOAT_AI.md") if (GOC / n).exists())
    for muc in ds:
        thu_muc = GOC / muc["ma_van_ban"]
        chung.extend(p for p in thu_muc.iterdir() if p.is_file()
                    and p.name in ("ban_quet.pdf", "nguon.json",
                                   "ban_nhap_tesseract_CHUA_SOAT.json",
                                   "ban_nhap_tesseract_CHUA_SOAT.txt",
                                   "ban_nhap_da_xoay_CHUA_SOAT.json",
                                   "ban_nhap_da_xoay_CHUA_SOAT.txt",
                                   "ban_nhap_tesseract_2x_CHUA_SOAT.json",
                                   "ban_nhap_tesseract_2x_CHUA_SOAT.txt",
                                   "ban_nhap_AI_DOI_CHIEU_CHUA_XAC_NHAN.json",
                                   "ban_nhap_AI_DOI_CHIEU_CHUA_XAC_NHAN.txt"))
    for muc in ds:
        chung.extend((GOC / "anh_soat" / muc["ma_van_ban"]).rglob("*.jpg"))
    with zipfile.ZipFile(goi, "w", compression=zipfile.ZIP_DEFLATED,
                         compresslevel=6) as zf:
        for tep in chung:
            zf.write(tep, f"scan_doc_lap_{len(ds)}_ung_vien/"
                     + tep.relative_to(GOC).as_posix())
    print(f"Da tao {len(ds)} van ban, {tong_trang} trang: {goi}")


if __name__ == "__main__":
    main()
