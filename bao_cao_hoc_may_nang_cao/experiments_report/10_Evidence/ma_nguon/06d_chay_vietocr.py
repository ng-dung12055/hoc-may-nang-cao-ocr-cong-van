"""Chay lai VietOCR tren anh dong dung lai tu PDF goc. python 06d_chay_vietocr.py <A> <ten_bo_thuc_nghiem>
Bo: tai_lap | beam | le | dai | nhieu. Moi cau hinh ghi A/kq/<ten>.json (bo qua neu da co)."""
from chung import *
import os,time
os.environ['KMP_DUPLICATE_LIB_OK']='TRUE'
import torch,cv2,numpy as np,yaml
sys.path.insert(0,str(REPO/'training')); import tuong_thich  # noqa
from gom_dong_that import cat_anh
from PIL import Image
from vietocr.tool.config import Cfg
from vietocr.tool.predictor import Predictor
sys.path.insert(0,str(REPO/'services/ocr-service')); import cat_dong
A=pathlib.Path(sys.argv[1]);(A/'kq').mkdir(exist_ok=True); D=json.load(open(A/'dong.json',encoding='utf-8'))
TS={'nen':REPO/'training/du_lieu/trong_so_nen/vgg_transformer.pth','lan2':REPO/'services/ocr-service/trong_so/vgg_transformer_hanhchinh.pth'}
C={}
for f in('base.yml','vgg-transformer.yml'): C.update(yaml.safe_load(open(REPO/'services/ocr-service/cau_hinh'/f,encoding='utf-8')) or {})
def mo_hinh(m,beam=False):
    c=Cfg(json.loads(json.dumps(C))); c['device']='cuda'; c['predictor']['beamsearch']=beam; c['weights']=str(TS[m]); p=Predictor(c); p.model.eval(); return p
_t={}
def trang(x):
    if x['tep'] not in _t:
        if len(_t)>8: _t.clear()
        _t[x['tep']]=cv2.imdecode(np.frombuffer((A/x['tep']).read_bytes(),np.uint8),cv2.IMREAD_COLOR)
    return _t[x['tep']]
def cat(x,le=.12):
    a=cat_anh(trang(x),x['quad'],le); return cv2.imdecode(cv2.imencode('.jpg',a,[cv2.IMWRITE_JPEG_QUALITY,95])[1],cv2.IMREAD_COLOR)
pil=lambda a:Image.fromarray(cv2.cvtColor(a,cv2.COLOR_BGR2RGB))
def doc(p,anh,lo=48):
    """Gom anh cung be rong (nhu predict_batch) tren TOAN tap roi chia lo, nen moi lo day hon; ket qua khong doi."""
    import math; g=collections.defaultdict(list); o=[None]*len(anh)
    for i,a in enumerate(anh): w,h=a.size; g[min(512,max(32,math.ceil(int(32*w/h)/10)*10))].append(i)
    for k in sorted(g):
        for i in range(0,len(g[k]),lo):
            q=g[k][i:i+lo]
            for j,y in zip(q,p.predict_batch([anh[j] for j in q])): o[j]=y
    return o
def luu(ten,kq,t,**k):
    c=sum(kc(x['nhan'],nfc(y)) for x,y in zip(D,kq));n=sum(len(x['nhan']) for x in D)
    json.dump(dict(ten=ten,giay=t,ms_moi_dong=1000*t/len(D),may='NVIDIA GeForce GTX 1650 4GB',**k,dong=[dict(anh=x['anh'],doc=nfc(y)) for x,y in zip(D,kq)]),open(A/'kq'/f'{ten}.json','w',encoding='utf-8'),ensure_ascii=False)
    print(ten,'CER %.4f%%'%(100*c/n),'loi',c,'%.1fs'%t,flush=True)
co=lambda t:(A/'kq'/f'{t}.json').exists()
bo=sys.argv[2]
if bo in('nhieu','le','beam'):   # mau con 50 dong moi van ban, hat giong 2026, chot truoc khi chay, de giam thoi gian
    r=random.Random(2026); g=collections.defaultdict(list); [g[x['vb']].append(x) for x in D]
    D=[x for v in sorted(g) for x in sorted(r.sample(g[v],min(50,len(g[v]))),key=lambda x:x['anh'])]; print('mau con',len(D))
def chay(ten,m,anh,p):
    torch.cuda.synchronize();t=time.time();k=doc(p,anh);torch.cuda.synchronize();luu(ten,k,time.time()-t,trong_so=m,giai_ma='greedy')
if bo=='tai_lap':
    X=[pil(cat(x)) for x in D]
    for m in TS:
        if not co(f'greedy_{m}'): p=mo_hinh(m); doc(p,X[:32]); chay(f'greedy_{m}',m,X,p)
if bo=='beam':
    X=[pil(cat(x)) for x in D]
    for m in TS:
        for b in (False,True):
            ten=f"tung_dong_{'beam' if b else 'greedy'}_{m}"
            if co(ten): continue
            p=mo_hinh(m,b); p.predict(X[0]); t=time.time(); k=[p.predict(a) for a in X]; luu(ten,k,time.time()-t,trong_so=m,giai_ma='beam 4' if b else 'greedy',lo=1)
if bo=='le':
    for le in (0,.04,.08,.2,.3):
        X=[pil(cat(x,le)) for x in D]
        for m in TS:
            if not co(f'le{le}_{m}'): chay(f'le{le}_{m}',m,X,mo_hinh(m))
if bo=='dai':   # cat doan dong dai dung nhu dich vu (main.split_wide_crop), so voi bop ngang ve 512 px
    TR=(512-10)/32
    def doan(a):
        h,w=a.shape[:2]
        if h<4 or w/h<=TR: return [a]
        g=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY); b=cv2.adaptiveThreshold(g,255,cv2.ADAPTIVE_THRESH_GAUSSIAN_C,cv2.THRESH_BINARY_INV,31,15)
        mc=cat_dong.ke_hoach_cat((b.sum(0)/255.).tolist(),float(h),TR); tt=max(1,int(round(cat_dong.TI_LE_MANH_TOI_THIEU*h)))
        return [a[:,mc[i]:mc[i+1]] for i in range(len(mc)-1) if mc[i+1]-mc[i]>=tt]
    P=[doan(cat(x)) for x in D]; print('dong bi cat doan',sum(len(q)>1 for q in P),'/',len(P))
    json.dump([x['anh'] for x,q in zip(D,P) if len(q)>1],open(A/'dong_bi_cat_doan.json','w'))
    F=[pil(q) for qs in P for q in qs]
    for m in TS:
        if co(f'cat_doan_{m}'): continue
        p=mo_hinh(m);t=time.time();k=doc(p,F);t=time.time()-t;it=iter(k); luu(f'cat_doan_{m}',[' '.join(next(it).strip() for _ in qs) for qs in P],t,trong_so=m,giai_ma='greedy')
if bo=='nhieu':
    rng=np.random.default_rng(2026)
    def bien(a,k,v):
        h,w=a.shape[:2]
        if k=='mo': s=v*h; return cv2.GaussianBlur(a,(0,0),s)
        if k=='hat': return np.clip(a.astype(np.float32)+rng.normal(0,v,a.shape),0,255).astype(np.uint8)
        if k=='jpeg': return cv2.imdecode(cv2.imencode('.jpg',a,[cv2.IMWRITE_JPEG_QUALITY,v])[1],cv2.IMREAD_COLOR)
        if k=='phan_giai': z=v/h; return cv2.resize(cv2.resize(a,(max(4,int(w*z)),v),interpolation=cv2.INTER_AREA),(w,h),interpolation=cv2.INTER_CUBIC) if z<1 else a
    MUC={'mo':(.03,.05,.07),'hat':(30,60),'jpeg':(15,7),'phan_giai':(16,12),}
    for k,vs in MUC.items():
        for v in vs:
            if all(co(f'nhieu_{k}_{v}_{m}') for m in TS): continue
            X=[pil(bien(cat(x),k,v)) for x in D]
            for m in TS: chay(f'nhieu_{k}_{v}_{m}',m,X,mo_hinh(m))
