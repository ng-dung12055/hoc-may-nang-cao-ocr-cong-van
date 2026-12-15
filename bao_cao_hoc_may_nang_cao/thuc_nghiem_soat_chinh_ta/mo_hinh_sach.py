"""Học lại mô hình soát chính tả sau khi loại mọi đơn vị corpus chứa văn bản của hai tập đánh giá OCR."""
import sys,json,re,unicodedata,pathlib,random,collections,os
R=sys.argv[1]+'/training/chinh_ta/'; H=sys.argv[2]; RA=sys.argv[3]
sys.path.insert(0,R); import huan_luyen_chinh_ta as h
nz=lambda s:re.sub(r'\s+',' ',unicodedata.normalize('NFC',s)).strip().lower()
vb=h.doc_van_ban(pathlib.Path(R+'du_lieu/corpus.txt'),pathlib.Path(R+'du_lieu/ban_go'))
random.Random(2026).shuffle(vb); n=len(vb)
tr,va,te=vb[:int(n*.8)],vb[int(n*.8):int(n*.9)],vb[int(n*.9):]
docs=collections.defaultdict(list)
for t in ('doc_lap','dev'):
    for r in json.load(open(f'{H}/{t}_lan2.json',encoding='utf-8'))['dong']:
        s=nz(r['nhan'])
        if len(s)>=40: docs[(t,r['anh'].split('_')[0])].append(s)
df=collections.Counter()
F=[nz(' '.join(x)) for x in tr]
# dong dac trung: xuat hien trong <=3 don vi cua ca corpus
Fall=[nz(' '.join(x)) for x in vb]
rieng={}
for k,ls in docs.items():
    rieng[k]=[s for s in set(ls) if 0<sum(s in f for f in Fall)<=3]
bo=set()
for i,f in enumerate(F):
    for k,ls in rieng.items():
        c=sum(s in f for s in ls)
        if c>=2 or (ls and c/len(ls)>0.05): bo.add(i)
print('loai',len(bo),'don vi train tren',len(tr))
import os as _o
DC=_o.environ.get('DOI_CHUNG')
if DC:
    can=sum(len(F[i]) for i in bo); con=[i for i in range(len(tr)) if i not in bo]; random.Random(int(DC)).shuffle(con); b2=set(); t=0
    for i in con:
        if t+len(F[i])>can*1.05: continue
        b2.add(i); t+=len(F[i])
        if t>=can*.98: break
    print('doi chung bo',len(b2),'don vi, ky tu',t,'/',can); bo=b2
tr2=[x for i,x in enumerate(tr) if i not in bo]
T=' '.join(nz(' '.join(x)) for x in tr2)
for t in ('doc_lap','dev'):
    L=[s for k,ls in docs.items() if k[0]==t for s in ls]; print(t,'dong >=40 ky tu con trung: %.1f%%'%(100*sum(s in T for s in L)/len(L)))
uni,bi,bm=h.dem([c for x in tr2 for c in x])
uni=collections.Counter({k:c for k,c in uni.items() if c>=2}); bi=collections.Counter({k:c for k,c in bi.items() if c>=2 and k[0] in uni and k[1] in uni})
V=[c for x in va for c in x]
pp=[(l,h.perplexity(h.MoHinhBigram(uni,bi,l),V)) for l in (.8,.9,.95)]; lam=min(pp,key=lambda x:x[1])[0]
N=sum(uni.values()); print('V',len(uni),'N',N,'bigram',len(bi),'lambda',lam,pp)
tu=sorted(uni,key=lambda k:-uni[k]); cs={k:i for i,k in enumerate(tu)}
json.dump({'phienBan':1,'soLuot':N,'tu':[[k,bm[k].most_common(1)[0][0],uni[k]] for k in tu],
 'bigram':[x for (p,w),c in sorted(bi.items(),key=lambda kv:-kv[1]) for x in (cs[p],cs[w],c)],
 'sieuThamSo':{'lambda':lam,'gamma':4,'theta':3,'chiPhiThanh':.5,'chiPhiMu':.5,'chiPhiNet':.7}},open(RA,'w',encoding='utf-8'),ensure_ascii=False)
# danh dau cau test trung nguyen van voi train
trs=set(c for x in tr for c in x)
te_s=[json.loads(l) for l in open(R+'du_lieu/test_loi_ocr.jsonl',encoding='utf-8')]
if not DC: json.dump([x['dung'] in trs for x in te_s],open(os.path.dirname(RA)+'/test_trung.json','w'))
