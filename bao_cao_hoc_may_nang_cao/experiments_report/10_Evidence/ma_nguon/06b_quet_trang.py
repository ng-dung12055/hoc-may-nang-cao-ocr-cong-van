"""Quet 12 van ban nhom A (5 trang dau) bang DUNG ma dich vu OCR cua repo, mo hinh nen, giai ma tham lam."""
import os,sys,io,json,pathlib,time
sys.dont_write_bytecode=True
_G=pathlib.Path(__file__).resolve().parents[4]; R=_G/'he_thong_quan_ly_cong_van_di_va_den-main'; R=R if R.exists() else _G
O=pathlib.Path(sys.argv[1]).resolve()
os.environ.update(VIETOCR_WEIGHTS=str(R/'training/du_lieu/trong_so_nen/vgg_transformer.pth'),VIETOCR_BEAMSEARCH='0',VIETOCR_DEVICE='cuda',KMP_DUPLICATE_LIB_OK='TRUE')
import torch
sys.path.insert(0,str(R/'services/ocr-service')); sys.path.insert(0,str(R/'training'))
sys.stdout.reconfigure(encoding='utf8')
import main as m, quet_scan as q, pymupdf
class F:  # thay UploadFile
    def __init__(s,b): s.file=io.BytesIO(b)
for pdf in sorted((O/'pdf').glob('*.pdf')):
    d=O/'quet'/pdf.stem; d.mkdir(parents=True,exist_ok=True)
    for t in range(1,min(5,pymupdf.open(pdf).page_count)+1):
        j=d/f'trang_{t:04d}.json'
        if j.exists(): continue
        b,ext=q.anh_cua_trang(pdf,t-1); a=d/f'trang_{t:04d}.{ext}'; a.write_bytes(b)
        t0=time.time(); k=m._ocr_dong_bo(F(b),True,True,False,True,t0); k['anh']=a.name
        j.write_text(json.dumps(k,ensure_ascii=False),encoding='utf8')
        print(pdf.stem,t,len(k['debug']['kept']),k.get('rotatedDegrees',0),round(time.time()-t0,1),flush=True)
