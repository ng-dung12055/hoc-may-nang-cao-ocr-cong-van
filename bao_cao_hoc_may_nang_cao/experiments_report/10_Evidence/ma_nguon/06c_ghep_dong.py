"""Ghep khung chu vua do lai voi nhan dong da luu (theo thu tu doc + do giong chu cua mo hinh nen). Khong tao nhan moi.
python 06c_ghep_dong.py <thu_muc_A> ; sinh A/dong.json: [{anh,nhan,vb,trang,quad,doc_cu,doc_moi}]"""
from chung import *
import difflib,re
A=pathlib.Path(sys.argv[1]); R=nap('doc_lap','nen'); theo=collections.defaultdict(list)
for r in R: theo[r['anh'].rsplit('_',1)[0]].append(r)
ra=[];thieu=[]
for tr,L in theo.items():
    v,t=tr.split('_'); k=json.load(open(A/'quet'/v/f'trang_{t}.json',encoding='utf-8'))
    K=sorted(k['debug']['kept'],key=lambda x:(x.get('line',0),x.get('x0',0.)))
    T=[nfc(x['text']) for x in K]; n,m=len(L),len(K)
    sim=[[difflib.SequenceMatcher(None,nfc(L[i]['doc']),T[j],autojunk=False).ratio() if abs(len(L[i]['doc'])-len(T[j]))<=12 else 0 for j in range(m)] for i in range(n)]
    d=[[0.]*(m+1) for _ in range(n+1)]
    for i in range(1,n+1):
        for j in range(1,m+1): d[i][j]=max(d[i-1][j],d[i][j-1],d[i-1][j-1]+(sim[i-1][j-1] if sim[i-1][j-1]>.6 else -9))
    i,j=n,m;g={}
    while i and j:
        if sim[i-1][j-1]>.6 and abs(d[i][j]-d[i-1][j-1]-sim[i-1][j-1])<1e-9: g[i-1]=j-1;i-=1;j-=1
        elif d[i][j]==d[i-1][j]: i-=1
        else: j-=1
    for i,r in enumerate(L):
        if i in g: ra.append(dict(anh=r['anh'],nhan=r['nhan'],vb=v,trang=int(t),tep=f"quet/{v}/{k['anh']}",quad=K[g[i]]['quad'],xoay=k.get('rotatedDegrees',0),doc_cu=r['doc'],doc_moi=T[g[i]]))
        else: thieu.append(r['anh'])
json.dump(ra,open(A/'dong.json','w',encoding='utf-8'),ensure_ascii=False)
print('ghep',len(ra),'/',len(R),'thieu',len(thieu),thieu[:20],'| chu mo hinh nen (dich vu, co cat doan) giong het ban cu:',sum(x['doc_cu']==x['doc_moi'] for x in ra),'| xoay',sum(bool(x['xoay']) for x in ra))
print('khung chu do lai',sum(len(json.load(open(p,encoding='utf-8'))['debug']['kept']) for p in (A/'quet').rglob('*.json')))
