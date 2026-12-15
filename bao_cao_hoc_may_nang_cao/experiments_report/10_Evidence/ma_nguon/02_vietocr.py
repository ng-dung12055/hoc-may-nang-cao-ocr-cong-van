"""4.4 + 4.7 - So sanh trong so, theo do dai / chu hoa / nhieu / van ban, phan loai loi ky tu, KTC ghep cap."""
from chung import *
import difflib
R={t:nap_gop(t) for t in TAP}; v5=lambda m:(lambda r:[r['c_nen'],r['c_lan1'],r['c_lan2'],r['kt'],r['w_nen'],r['w_lan1'],r['w_lan2'],r['tu'],r['x_nen'],r['x_lan1'],r['x_lan2'],1])
tong=[];hieu=[]
for t in TAP:
    V=cong(R[t],lambda r:r['vb'],v5(0))
    for j,m in enumerate(MO_HINH):
        h=dict(tap=t,mo_hinh=m,van_ban=len(V),**chi_so(R[t],m))
        for ten,a,b in(('CER',j,3),('WER',4+j,7),('EM',8+j,11)): h[f'{ten}_duoi'],h[f'{ten}_tren']=boot(V,lambda s:100*s[a]/s[b])
        h['CER_trung_binh_van_ban']=sum(100*v[j]/v[3] for v in V.values())/len(V); tong.append(h)
    cum=[('văn bản',V)]+([('cơ quan',cong(R[t],lambda r:CO_QUAN[r['vb']],v5(0)))] if t=='doc_lap' else [])
    for tc,W in cum:
        for a,b,ten in((0,2,'nền → lần 2'),(0,1,'nền → lần 1'),(1,2,'lần 1 → lần 2')):
            h=dict(tap=t,cap=ten,cum=tc,so_cum=len(W))
            for cs,o,d in(('CER',0,3),('WER',4,7),('EM',8,11)):
                S=[sum(v[i] for v in W.values()) for i in range(12)]; h[f'd{cs}']=100*(S[o+b]-S[o+a])/S[d]; h[f'd{cs}_duoi'],h[f'd{cs}_tren']=boot(W,lambda s:100*(s[o+b]-s[o+a])/s[d])
            m1,m2=MO_HINH[a],MO_HINH[b]; h.update(dong_tot_hon=sum(r[f'c_{m2}']<r[f'c_{m1}'] for r in R[t]),dong_xau_hon=sum(r[f'c_{m2}']>r[f'c_{m1}'] for r in R[t])); 
            h['van_ban_tot_hon']=sum(v[b]<v[a] for v in W.values()); hieu.append(h)
ghi('03_VietOCR/so_sanh_mo_hinh',tong); ghi('07_Statistical_Analysis/hieu_ghep_cap',hieu); bang(tong); bang(hieu)
ND={'22-2026-TTNHNN':0,'49-2026-TTBCA':0,'9-2023-TTBKHDT':3,'6-2023-TTBKHDT':4,'9-2023-TTBLDTBXH':5}
def lop_dai(r): k=r['kt'];return '<20' if k<20 else '20–39' if k<40 else '40–59' if k<60 else '60–79' if k<80 else '≥80'
def hoa(r):
    c=[x for x in r['nhan'] if x.isalpha()]; return 'toàn chữ hoa' if c and all(x==x.upper() for x in c) else 'có chữ thường' if c else 'chỉ số/ký hiệu'
def so(r): return 'có chữ số' if any(x.isdigit() for x in r['nhan']) else 'không chữ số'
cat=[]
for t in TAP:
    for ten,f in(('độ dài dòng (ký tự)',lop_dai),('chữ hoa',hoa),('chữ số',so),('văn bản',lambda r:r['vb']))+((('mức nhiễu',lambda r:f"{ND[r['vb']]}"),) if t=='dev' else ()):
        for k in sorted({f(r) for r in R[t]}):
            Q=[r for r in R[t] if f(r)==k]; h=dict(tap=t,dac_diem=ten,nhom=k,dong=len(Q),van_ban=len({r['vb'] for r in Q}),ky_tu=sum(r['kt'] for r in Q))
            for m in MO_HINH: c=chi_so(Q,m); h.update({f'CER_{m}':c['CER'],f'WER_{m}':c['WER'],f'EM_{m}':c['EM'],f'loi_{m}':c['loi_ky_tu']})
            cat.append(h)
ghi('03_VietOCR/theo_dac_diem',cat); bang(cat)
# phan loai loi ky tu
THANH={'̀','́','̃','̉','̣'}; MU={'̂','̆','̛'}
def tach(c):
    d=unicodedata.normalize('NFD',c.lower()); g=d[0]; th=''.join(x for x in d[1:] if x in THANH); mu=''.join(x for x in d[1:] if x in MU)
    if g=='đ': g,mu='d','đ'
    return g,mu,th
def can(a,b):
    n,m=len(a),len(b);d=[[0]*(m+1) for _ in range(n+1)]
    for i in range(n+1): d[i][0]=i
    for j in range(m+1): d[0][j]=j
    for i in range(1,n+1):
        for j in range(1,m+1): d[i][j]=min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!=b[j-1]))
    o=[];i,j=n,m
    while i or j:
        if i and j and d[i][j]==d[i-1][j-1]+(a[i-1]!=b[j-1]):
            i-=1;j-=1
            if a[i]!=b[j]: o.append((a[i],b[j]))
        elif i and d[i][j]==d[i-1][j]+1: i-=1;o.append((a[i],''))
        else: j-=1;o.append(('',b[j]))
    return o
def loai(a,b):
    if not a: return 'thừa khoảng trắng' if b==' ' else 'thừa ký tự'
    if not b: return 'thiếu khoảng trắng' if a==' ' else 'thiếu ký tự'
    if a.lower()==b.lower(): return 'hoa/thường'
    if a.isalpha() and b.isalpha():
        x,y=tach(a),tach(b)
        if x[0]==y[0]: return 'dấu thanh' if x[1]==y[1] else 'dấu mũ/móc' if x[2]==y[2] else 'dấu mũ + thanh'
        return 'nhầm chữ cái'
    if a.isdigit() or b.isdigit(): return 'chữ số'
    return 'dấu câu/ký hiệu'
pl=[];cap=[]
for t in TAP:
    C={m:collections.Counter() for m in MO_HINH};P={m:collections.Counter() for m in MO_HINH}
    for r in R[t]:
        for m in MO_HINH:
            if r[f'c_{m}']:
                for a,b in can(r['nhan'],r[m]): C[m][loai(a,b)]+=1; P[m][(a or '∅')+'→'+(b or '∅')]+=1
    for m in MO_HINH: assert sum(C[m].values())==sum(r[f'c_{m}'] for r in R[t]),(t,m)
    for k in sorted(set().union(*C.values()),key=lambda k:-C['nen'][k]): pl.append(dict(tap=t,loai=k,**{m:C[m][k] for m in MO_HINH}))
    for m in MO_HINH:
        for k,v in P[m].most_common(12): cap.append(dict(tap=t,mo_hinh=m,cap_nham=k,so_lan=v))
ghi('06_Error_Analysis/loai_loi_ky_tu',pl); ghi('06_Error_Analysis/cap_ky_tu_nham',cap); bang(pl); bang([c for c in cap if c['mo_hinh']!='lan1'])
# bo hoa thuong + dau cau
bo=lambda s:''.join(c for c in s.lower() if c.isalnum() or c==' ')
ph=[dict(tap=t,mo_hinh=m,CER_chu_thuong=100*sum(kc(nfc(r['nhan'].lower()),nfc(r[m].lower())) for r in R[t])/sum(r['kt'] for r in R[t]),CER_bo_dau_cau=100*sum(kc(nfc(bo(r['nhan'])),nfc(bo(r[m]))) for r in R[t])/sum(len(nfc(bo(r['nhan']))) for r in R[t])) for t in TAP for m in MO_HINH]
ghi('03_VietOCR/cer_quy_tac_khac',ph); bang(ph)
