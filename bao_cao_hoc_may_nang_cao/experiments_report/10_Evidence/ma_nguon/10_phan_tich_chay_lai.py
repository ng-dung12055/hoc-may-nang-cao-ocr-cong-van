"""Phan tich ket qua CHAY LAI tren tap A (06d, 06e, 06f): le cat dong, beam/greedy, cat doan dong dai, nhieu nhan tao, engine khac, tu sua chinh ta khi anh xau dan.
python 10_phan_tich_chay_lai.py  -> 03_VietOCR/{le_cat_dong,giai_ma,cat_doan,nhieu_nhan_tao,so_sanh_engine}, 05_End_to_End/tu_sua_theo_do_nhieu. Cau hinh chua co tep thi bo qua."""
from chung import *
import subprocess,importlib.util
C=VAO.parent/'chay_lai'; K=C/'kq'; NH={x['anh']:x['nhan'] for x in json.load(open(C/'dong.json',encoding='utf-8'))}
_c={}
def nap1(t):
    if t in _c: return _c[t]
    p=K/f'{t}.json'
    if not p.exists(): return None
    d=json.load(open(p,encoding='utf-8')); o={}
    for r in d['dong']:
        n=NH[r['anh']];y=nfc(r['doc']); o[r['anh']]=(kc(n,y),len(n),kc(n.split(),y.split()),len(n.split()),int(y==n),y)
    _c[t]=(o,d); return _c[t]
def gop(o,S): return [sum(o[a][i] for a in S) for i in range(5)]
def do(t,S=None,moc=None):
    r=nap1(t)
    if r is None: return None
    o,d=r; S=S or sorted(o); T=gop(o,S); h=dict(cau_hinh=t,so_dong=len(S),loi_ky_tu=T[0],CER=100*T[0]/T[1],WER=100*T[2]/T[3],EM=100*T[4]/len(S),ms_moi_dong=d.get('ms_moi_dong'))
    if moc and nap1(moc):
        m=nap1(moc)[0]; g={}
        for a in S:
            v=[o[a][0],m[a][0],o[a][1],o[a][2],m[a][2],o[a][3]]; k=vb(a); g[k]=[x+y for x,y in zip(g[k],v)] if k in g else v
        h.update(moc=moc,CER_moc=100*sum(v[1] for v in g.values())/T[1],dong_tot_hon=sum(o[a][0]<m[a][0] for a in S),dong_xau_hon=sum(o[a][0]>m[a][0] for a in S),van_ban_xau_hon=sum(v[0]>v[1] for v in g.values()))
        h['dCER']=h['CER']-h['CER_moc']; h['dCER_duoi'],h['dCER_tren']=boot(g,lambda s:100*(s[0]-s[1])/s[2]); h['dWER_duoi'],h['dWER_tren']=boot(g,lambda s:100*(s[3]-s[4])/s[5])
    return h
def lam(ten,L):
    L=[h for h in L if h]
    if L: ghi(ten,L); print('\n==',ten); bang(L)
    return L
MM=('nen','lan2')
def con(): # mau con 600 dong
    for t in('nhieu_mo_0.03_lan2','le0_nen'):
        if nap1(t): return sorted(nap1(t)[0])
S6=con()
L=[]
for m in MM:
    for le in('0','0.04','0.08','0.12','0.2','0.3'):
        h=do(f'greedy_{m}',S6) if le=='0.12' else do(f'le{le}_{m}',S6,f'greedy_{m}')
        if h: h.update(mo_hinh=m,le=float(le)); L.append(h)
lam('03_VietOCR/le_cat_dong',L)
lam('03_VietOCR/giai_ma',[h and {**h,'mo_hinh':m,'giai_ma':g} for m in MM for g,h in (('greedy',do(f'tung_dong_greedy_{m}')),('beam 4',do(f'tung_dong_beam_{m}',None,f'tung_dong_greedy_{m}')))])
lam('03_VietOCR/cat_doan',[h and {**h,'mo_hinh':m} for m in MM for h in(do(f'greedy_{m}'),do(f'cat_doan_{m}',None,f'greedy_{m}'))])
L=[do('tesseract',None,'greedy_lan2'),do('easyocr',None,'greedy_lan2'),do('greedy_nen',None,'greedy_lan2'),do('greedy_lan2')]
lam('03_VietOCR/so_sanh_engine',L)
MUC=[('khong','0')]+[('mo',v) for v in('0.03','0.05','0.07')]+[('hat',v) for v in('30','60')]+[('jpeg',v) for v in('15','7')]+[('phan_giai',v) for v in('16','12')]
L=[]
for k,v in MUC:
    for m in MM:
        t=f'greedy_{m}' if k=='khong' else f'nhieu_{k}_{v}_{m}'; h=do(t,S6,f'greedy_{m}')
        if h: h.update(loai=k,muc=float(v),mo_hinh=m); L.append(h)
lam('03_VietOCR/nhieu_nhan_tao',L)
# chenh nen - lan2 tai tung muc nhieu
L=[]
for k,v in MUC:
    a,b=(('greedy_nen','greedy_lan2') if k=='khong' else (f'nhieu_{k}_{v}_nen',f'nhieu_{k}_{v}_lan2')); h=do(b,S6,a) if nap1(a) and nap1(b) else None
    if h: h.update(loai=k,muc=float(v)); L.append(h)
lam('07_Statistical_Analysis/nen_lan2_theo_nhieu',L)
# tu sua chinh ta theo do nhieu
if '--chinhta' in sys.argv:
    B={t:[dict(anh=a,doc=nap1(t)[0][a][5]) for a in S6] for k,v in MUC for m in MM for t in [f'greedy_{m}' if k=='khong' else f'nhieu_{k}_{v}_{m}'] if nap1(t)}
    json.dump(B,open(C/'vao_chinh_ta.json','w',encoding='utf-8'),ensure_ascii=False)
    subprocess.run(['node','03_sua_tu_dong.mjs',str(C/'vao_chinh_ta.json'),str(C/'ra_chinh_ta.json')],check=True,cwd=pathlib.Path(__file__).parent,stdout=subprocess.DEVNULL)
    X=json.load(open(C/'ra_chinh_ta.json',encoding='utf-8'))
    src=open(pathlib.Path(__file__).with_name('04_end_to_end.py'),encoding='utf-8').read(); ns={}; exec(src[src.index('def trang_thai'):src.index('CS={')],ns); tt=ns['trang_thai']; L=[]
    for t in B:
        for cs,tn in(('do','chỉ lỗi đỏ'),('moi','đỏ + cam')):
            g={}
            for z in X[f'{t}|sach']['dong']:
                a=z['anh'];o=nap1(t)[0][a];n=NH[a].split();s=nfc(z[cs]); ok0,_,w0=tt(n,o[5].split())
                if s==o[5]: ok1,w1,c1=ok0,w0,o[0]
                else: ok1,_,w1=tt(n,s.split()); c1=kc(NH[a],s)
                v=[c1,o[0],o[1],w1,w0,o[3],ok0.count(0),sum(p==0 and q==1 for p,q in zip(ok0,ok1)),sum(p==1 and q==0 for p,q in zip(ok0,ok1))]; k=vb(a); g[k]=[x+y for x,y in zip(g[k],v)] if k in g else v
            T=[sum(x) for x in zip(*g.values())]; h=dict(dau_ra=t,chinh_sach=tn,CER_truoc=100*T[1]/T[2],CER_sau=100*T[0]/T[2],WER_truoc=100*T[4]/T[5],WER_sau=100*T[3]/T[5],tu_sai_ban_dau=T[6],sua_dung=T[7],phat_sinh=T[8])
            h['dCER_duoi'],h['dCER_tren']=boot(g,lambda s:100*(s[0]-s[1])/s[2]); h['dWER_duoi'],h['dWER_tren']=boot(g,lambda s:100*(s[3]-s[4])/s[5]); L.append(h)
    lam('05_End_to_End/tu_sua_theo_do_nhieu',L)
