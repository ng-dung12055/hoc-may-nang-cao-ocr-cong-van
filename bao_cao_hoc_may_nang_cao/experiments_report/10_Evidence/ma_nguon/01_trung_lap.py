"""4.3 - Do phu chu cua tung dong danh gia trong nhan huan luyen (n-gram 20 ky tu, dung ham cua repo) va CER theo nhom."""
from chung import *
sys.path.insert(0,str(REPO/'training'))
from soat_trung_lap import doc_nhan,chuan_hoa,tap_ngram,do_phu
from do_moc import la_cum_the_thuc
N=20
H=[(t.startswith('th_') or pathlib.Path(t).name.startswith('th_'),chuan_hoa(n)) for t,n in doc_nhan(VAO/'nhan_huanluyen.txt')]
print('nhan huan luyen',len(H),'tong hop',sum(a for a,_ in H))
B={'tatCa':tap_ngram([c for _,c in H],N),'tongHop':tap_ngram([c for a,c in H if a],N),'anhThat':tap_ngram([c for a,c in H if not a],N)}
tap_nhan={c for _,c in H}
NH=('Không trùng','Dưới 50%','50% đến dưới 100%','Phủ hoàn toàn')
def nhom(p): return NH[0] if p==0 else NH[1] if p<.5 else NH[2] if p<1 else NH[3]
tung=[];R={}
for t in TAP:
    R[t]=nap_gop(t)
    for r in R[t]:
        c=chuan_hoa(r['nhan']); r['phu']={k:do_phu(c,N,v) for k,v in B.items()}; r['nhom']=nhom(r['phu']['tatCa']); r['thethuc']=la_cum_the_thuc(r['nhan']); r['dai']=len(c)>=40
        r['trungNguyen']=c in tap_nhan
        tung.append(dict(tap=t,anh=r['anh'],ky_tu=r['kt'],phu_tat_ca=r['phu']['tatCa'],phu_tong_hop=r['phu']['tongHop'],phu_anh_that=r['phu']['anhThat'],nhom=r['nhom'],cum_the_thuc=r['thethuc'],nhan_trung_nguyen_van=r['trungNguyen'],**{f'loi_{m}':r[f'c_{m}'] for m in MO_HINH}))
ghi('02_Data_Leakage/phu_trung_tung_dong',tung)
# doi chieu voi ket qua da luu trong repo
for t,f in (('doc_lap','soat_trung_lap_doc_lap'),('dev','soat_trung_lap_dev')):
    o=json.load(open(REPO/f'training/tap_doc_lap/{f}.json',encoding='utf-8'))['tatCa']['tatCa']
    p=[r['phu']['tatCa'] for r in R[t]]; print('doi chieu',t,o,'| tinh lai: phuTB',round(sum(p)/len(p),4),'phu het',round(sum(x>=1 for x in p)/len(p),4),'0%',round(sum(x==0 for x in p)/len(p),4))
kq=[]
for t in TAP:
    for pv,loc in (('mọi dòng',lambda r:True),('dòng dài ≥40 ký tự',lambda r:r['dai']),('bỏ cụm thể thức',lambda r:not r['thethuc'])):
        S=[r for r in R[t] if loc(r)]
        for g in NH:
            Q=[r for r in S if r['nhom']==g]
            if not Q: continue
            h=dict(tap=t,pham_vi=pv,nhom=g,dong=len(Q),ti_le_dong=100*len(Q)/len(S),van_ban=len({r['vb'] for r in Q}),ky_tu=sum(r['kt'] for r in Q),ky_tu_moi_dong=sum(r['kt'] for r in Q)/len(Q))
            for m in MO_HINH:
                c=chi_so(Q,m); h.update({f'CER_{m}':c['CER'],f'WER_{m}':c['WER'],f'EM_{m}':c['EM'],f'loi_{m}':c['loi_ky_tu']})
            V=cong(Q,lambda r:r['vb'],lambda r:[r['c_nen'],r['c_lan1'],r['c_lan2'],r['kt']])
            lo,hi=boot(V,lambda s:100*(s[0]-s[2])/s[3]) if len(V)>=5 else (None,None)
            h.update(giam_CER=h['CER_nen']-h['CER_lan2'],giam_tuong_doi=100*(1-h['loi_lan2']/h['loi_nen']) if h['loi_nen'] else None,giam_KTC_duoi=lo,giam_KTC_tren=hi); kq.append(h)
ghi('02_Data_Leakage/cer_theo_nhom_trung_lap',kq); bang(kq)
ng=[]
for t in TAP:
    for k in B:
        p=[r['phu'][k] for r in R[t]]; ng.append(dict(tap=t,nguon=k,phu_trung_binh=100*sum(p)/len(p),khong_trung=100*sum(x==0 for x in p)/len(p),phu_het=100*sum(x>=1 for x in p)/len(p)))
    ng.append(dict(tap=t,nguon='nhãn trùng nguyên văn với một nhãn huấn luyện',phu_het=100*sum(r['trungNguyen'] for r in R[t])/len(R[t])))
ghi('02_Data_Leakage/phu_theo_nguon',ng); bang(ng)
# muc van ban
tr=collections.Counter(vb(pathlib.Path(t).name) for t,_ in doc_nhan(VAO/'nhan_huanluyen.txt') if not pathlib.Path(t).name.startswith('th_'))
print('van ban anh that trong huan luyen',len(tr),'giao voi dev/doc lap:',set(tr)&({r['vb'] for t in TAP for r in R[t]}))
th=collections.Counter(vb(pathlib.Path(t).name) for t,_ in doc_nhan(VAO/'nhan_theodoi.txt')); print('theo doi',len(th),dict(list(th.items())[:4]),'giao huan luyen',len(set(th)&set(tr)))
ghi('02_Data_Leakage/van_ban_huan_luyen',[dict(van_ban=k,dong=v) for k,v in tr.most_common()])
