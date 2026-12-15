import sys,json,re,unicodedata,pathlib,random,collections,glob,os
R='D:/NCKH/Project2(OCR+CKS)/he_thong_quan_ly_cong_van_di_va_den-main/training/chinh_ta/'
sys.path.insert(0,R)
import huan_luyen_chinh_ta as h
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A=h.doc_van_ban(pathlib.Path(R+'du_lieu/corpus.txt'),pathlib.Path(R+'khong_co'))
B=h.doc_van_ban(pathlib.Path('khong'),pathlib.Path(R+'du_lieu/ban_go'))
print('corpus.txt don vi',len(A),'cau',sum(map(len,A)),'| ban_go',len(B),'cau',sum(map(len,B)))
vb=[('A',i,x) for i,x in enumerate(A)]+[('B',i,x) for i,x in enumerate(B)]
rng=random.Random(2026); idx=list(vb); rng.shuffle(idx); n=len(idx)
tr,va,te=idx[:int(n*.8)],idx[int(n*.8):int(n*.9)],idx[int(n*.9):]
for t,x in (('train',tr),('val',va),('test',te)):
    print(t,'don vi A/B',collections.Counter(k for k,_,_ in x),'cau A/B',{k:sum(len(c) for kk,_,c in x if kk==k) for k in 'AB'})
trs=set(c for _,_,x in tr for c in x)
for t,x in (('val',va),('test',te)):
    cs=[c for _,_,y in x for c in y]; print(t,'cau trung nguyen van voi train %.1f%%'%(100*sum(c in trs for c in cs)/len(cs)))
    f=[c for c in cs if len(c)<=300][:3000]; print('   3000 cau dau: trung %.1f%%'%(100*sum(c in trs for c in f)/len(f)))
    s=0;u=0
    for k,i,y in x:
        s+=sum(len(c)<=300 for c in y);u+=1
        if s>=3000:break
    print('   den tu',u,'don vi')
uni,bi,_=h.dem([c for _,_,x in tr for c in x]); uni=collections.Counter({k:c for k,c in uni.items() if c>=2}); bi=collections.Counter({k:c for k,c in bi.items() if c>=2 and k[0] in uni and k[1] in uni})
M=h.MoHinhBigram(uni,bi,.95);U=h.MoHinhBigram(uni,bi,0)
print('V',len(uni),'N',sum(uni.values()),'bigram',len(bi))
for k in 'AB':
    c=[c for kk,_,x in te if kk==k for c in x]; print('pp test',k,len(c),round(h.perplexity(U,c),1),round(h.perplexity(M,c),2))
c=[c for _,_,x in te for c in x]; print('pp test all',h.perplexity(U,c),h.perplexity(M,c)); c2=[x for x in c if x not in trs]; print('pp test khong trung',len(c2),h.perplexity(U,c2),h.perplexity(M,c2))
c=[c for _,_,x in va for c in x]; print('pp val .95 .97 .99 .999',[round(h.perplexity(h.MoHinhBigram(uni,bi,l),c),3) for l in (.9,.92,.93,.95,.97,.98,.99,.999)])
# trung voi tap danh gia OCR
nz=lambda s:re.sub(r'\s+',' ',unicodedata.normalize('NFC',s)).strip().lower()
full=[nz(' '.join(x)) for _,_,x in vb]
alltxt=' '.join(full)
H=S+'/hoso/ho-so-thuc-nghiem-lan-2/08-ocr-chi-tiet-tung-dong/'
for t in ('doc_lap','dev'):
    d=json.load(open(H+t+'_lan2.json',encoding='utf-8'))['dong']
    by=collections.defaultdict(lambda:[0,0,collections.Counter()])
    for r in d:
        s=nz(r['nhan'])
        if len(s)<20: continue
        k=r['anh'].split('_')[0]; by[k][0]+=1
        if s in alltxt:
            by[k][1]+=1
    print(t,{k:(v[0],v[1]) for k,v in by.items()}, sum(v[1] for v in by.values())/sum(v[0] for v in by.values()))
