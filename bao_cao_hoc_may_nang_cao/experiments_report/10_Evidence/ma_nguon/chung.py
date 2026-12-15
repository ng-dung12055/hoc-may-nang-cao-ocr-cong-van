"""Ham dung chung: doc du doan tung dong, khoang cach, bootstrap theo van ban, ghi CSV/JSON."""
import json,csv,pathlib,random,sys,unicodedata,collections
sys.dont_write_bytecode=True
if hasattr(sys.stdout,'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')
G=pathlib.Path(__file__).resolve().parents[2]          # experiments_report/
VAO=G/'10_Evidence'/'dau_vao'
REPO=G.parents[1]/'he_thong_quan_ly_cong_van_di_va_den-main'
if not REPO.exists(): REPO=G.parents[1]              # khi ho so nam ngay trong kho ma
MO_HINH=('nen','lan1','lan2'); TAP=('doc_lap','dev')
TEN={'nen':'VietOCR nền','lan1':'Tinh chỉnh lần 1','lan2':'Tinh chỉnh lần 2','doc_lap':'Tập độc lập A','dev':'Tập phát triển'}
CO_QUAN=dict(A01='BCT',A10='BCT',A02='CP',A03='CP',A04='BGDDT',A08='BGDDT',A05='BTC',A06='BTC',A07='BKHCN',A09='BKHCN',A11='BQP',A12='BQP')
vb=lambda anh: anh.rsplit('_',2)[0]
nfc=lambda s: ' '.join(unicodedata.normalize('NFC',s).split())
def kc(a,b):
    t=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        h=[i]
        for j,y in enumerate(b,1): h.append(min(t[j]+1,h[-1]+1,t[j-1]+(x!=y)))
        t=h
    return t[-1]
def nap(tap,mh): return json.load(open(VAO/f'{tap}_{mh}.json',encoding='utf-8'))['dong']
def nap_gop(tap):
    """Ghep 3 mo hinh theo ten anh; kiem nhan trung nhau."""
    D={m:nap(tap,m) for m in MO_HINH}; ra=[]
    for i,r in enumerate(D['nen']):
        assert all(D[m][i]['anh']==r['anh'] and D[m][i]['nhan']==r['nhan'] for m in MO_HINH)
        ra.append({'anh':r['anh'],'vb':vb(r['anh']),'nhan':r['nhan'],'kt':len(r['nhan']),'tu':len(r['nhan'].split()),
            **{f'{m}':D[m][i]['doc'] for m in MO_HINH},**{f'c_{m}':D[m][i]['kyTuSai'] for m in MO_HINH},
            **{f'w_{m}':D[m][i]['tuSai'] for m in MO_HINH},**{f'x_{m}':int(D[m][i]['doc']==r['nhan']) for m in MO_HINH}})
    return ra
def chi_so(R,m):
    k=sum(r['kt'] for r in R) or 1;t=sum(r['tu'] for r in R) or 1;n=len(R) or 1
    c,w,x=(sum(r[f'{p}_{m}'] for r in R) for p in 'cwx')
    return dict(dong=len(R),ky_tu=k,loi_ky_tu=c,CER=100*c/k,tu=t,loi_tu=w,WER=100*w/t,dung_dong=x,EM=100*x/n)
def boot(nhom,f,B=10000,hat=2026):
    """nhom: {cum: vecto tong}; lay mau lai theo CUM (van ban/co quan); tra KTC 95% phan vi."""
    import numpy as np
    K=sorted(nhom); V=np.array([nhom[k] for k in K],float); rng=np.random.default_rng(hat)
    I=rng.integers(0,len(K),(B,len(K))); S=V[I].sum(1).T
    with np.errstate(all='ignore'): o=f(S)
    o=o[np.isfinite(o)]; return float(np.percentile(o,2.5)),float(np.percentile(o,97.5))
def cong(R,khoa,f):
    g={}
    for r in R:
        v=f(r);k=khoa(r);g[k]=[a+b for a,b in zip(g[k],v)] if k in g else list(v)
    return g
def ghi(duong,hang):
    p=G/duong; p.parent.mkdir(parents=True,exist_ok=True)
    cot=list(dict.fromkeys(k for h in hang for k in h))
    with open(p.with_suffix('.csv'),'w',encoding='utf-8-sig',newline='') as fh:
        w=csv.DictWriter(fh,cot); w.writeheader(); [w.writerow({k:(round(v,4) if isinstance(v,float) else v) for k,v in h.items()}) for h in hang]
    json.dump(hang,open(p.with_suffix('.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    return hang
def bang(hang):
    for h in hang: print(' | '.join(f'{k}={round(v,3) if isinstance(v,float) else v}' for k,v in h.items()))
