"""4.6 - P0..P3. Don vi dem loi: TU (token tach theo khoang trang) cua NHAN, can chinh Levenshtein muc tu voi dau ra.
Moi tu cua nhan co trang thai dung/sai TRUOC va SAU hieu chinh: sai->dung = sua dung, sai->sai = chua sua, dung->sai = phat sinh."""
from chung import *
X=json.load(open(G/'05_End_to_End/van_ban_sau_sua.json',encoding='utf-8'))
def trang_thai(a,b):
    n,m=len(a),len(b);d=[[0]*(m+1) for _ in range(n+1)]
    for i in range(n+1): d[i][0]=i
    for j in range(m+1): d[0][j]=j
    for i in range(1,n+1):
        for j in range(1,m+1): d[i][j]=min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!=b[j-1]))
    ok=[0]*n;th=0;i,j=n,m
    while i or j:
        if i and j and d[i][j]==d[i-1][j-1]+(a[i-1]!=b[j-1]): i-=1;j-=1;ok[i]=int(a[i]==b[j])
        elif i and d[i][j]==d[i-1][j]+1: i-=1
        else: j-=1;th+=1
    return ok,th,d[n][m]
CS={'khong':'không hiệu chỉnh','do':'chỉ lỗi đỏ','moi':'đỏ + cam'}
kq=[];vd=[];VV={}
for t in TAP:
    R=nap_gop(t)
    for o in MO_HINH:
        goc=[trang_thai(r['nhan'].split(),r[o].split()) for r in R]
        for mh in ('sach','trienKhai'):
            D=X[f'{t}|{o}|{mh}']
            for cs in ('khong','do','moi'):
                if cs=='khong' and mh!='sach': continue
                g={}
                for r,(ok0,th0,w0),z in zip(R,goc,D['dong']):
                    assert r['anh']==z['anh']
                    s=r[o] if cs=='khong' else nfc(z[cs]); same=s==r[o]
                    ok1,th1,w1=(ok0,th0,w0) if same else trang_thai(r['nhan'].split(),s.split())
                    c1=r[f'c_{o}'] if same else kc(r['nhan'],s)
                    v=[c1,r['kt'],w1,r['tu'],int(s==r['nhan']),1,r[f'c_{o}'],w0, ok0.count(0),sum(a==0 and b==1 for a,b in zip(ok0,ok1)),sum(a==0 and b==0 for a,b in zip(ok0,ok1)),sum(a==1 and b==0 for a,b in zip(ok0,ok1)),ok0.count(1),th0,th1,int(c1<r[f'c_{o}']),int(c1>r[f'c_{o}'])]
                    k=r['vb'];g[k]=[a+b for a,b in zip(g[k],v)] if k in g else v
                    if not same: vd.append(dict(tap=t,ocr=o,mo_hinh_chinh_ta=mh,chinh_sach=cs,anh=r['anh'],nhan=r['nhan'],truoc=r[o],sau=s,loi_truoc=r[f'c_{o}'],loi_sau=c1,canh_bao='; '.join(f"{a[2]}[{a[4]}/{a[3]}]→{a[5] if len(a)>5 else '–'}" for a in z['canhBao'])))
                VV[(t,o,mh,cs)]=g; T=[sum(x) for x in zip(*g.values())]
                cau={'nen':'P0' if cs=='khong' else 'P2','lan2':'P1' if cs=='khong' else 'P3','lan1':'P1*' if cs=='khong' else 'P3*'}[o]
                h=dict(cau_hinh=cau,tap=t,ocr=o,chinh_ta='–' if cs=='khong' else mh,chinh_sach=CS[cs],loi_ky_tu=T[0],CER=100*T[0]/T[1],loi_tu=T[2],WER=100*T[2]/T[3],EM=100*T[4]/T[5],
                  tu_sai_ban_dau=T[8],sua_dung=T[9],chua_sua=T[10],phat_sinh=T[11],ti_le_sua_nham=100*T[11]/T[12],giam_rong_tu=T[7]-T[2],giam_rong_ky_tu=T[6]-T[0],dong_tot_hon=T[15],dong_xau_hon=T[16],ms_moi_dong=None if cs=='khong' else D['msMoiDong'])
                if cs!='khong':
                    h['dCER_duoi'],h['dCER_tren']=boot(g,lambda s:100*(s[0]-s[6])/s[1]); h['dWER_duoi'],h['dWER_tren']=boot(g,lambda s:100*(s[2]-s[7])/s[3])
                kq.append(h)
kq.sort(key=lambda h:(h['tap']!='doc_lap',h['cau_hinh'],h['chinh_ta'],h['chinh_sach']))
ghi('05_End_to_End/P0_P3',kq); ghi('05_End_to_End/cac_dong_bi_sua',vd); bang(kq)
# cap P0-P1-P2-P3 truc tiep
cap=[]
for t in TAP:
    for mh in('sach','trienKhai'):
        for cs in('do','moi'):
            for ten,a,b in (('P2 so với P1',('lan2','khong'),('nen',cs)),('P3 so với P0',('nen','khong'),('lan2',cs)),('P3 so với P1',('lan2','khong'),('lan2',cs)),('P2 so với P0',('nen','khong'),('nen',cs))):
                ga=VV[(t,a[0],'sach' if a[1]=='khong' else mh,a[1])];gb=VV[(t,b[0],mh,b[1])]; W={k:[ga[k][0],gb[k][0],ga[k][1],ga[k][2],gb[k][2],ga[k][3]] for k in ga}; S=[sum(x) for x in zip(*W.values())]
                h=dict(tap=t,chinh_ta=mh,chinh_sach=CS[cs],cap=ten,dCER=100*(S[1]-S[0])/S[2],dWER=100*(S[4]-S[3])/S[5]); h['dCER_duoi'],h['dCER_tren']=boot(W,lambda s:100*(s[1]-s[0])/s[2]); h['dWER_duoi'],h['dWER_tren']=boot(W,lambda s:100*(s[4]-s[3])/s[5]); h['van_ban_tot_hon']=sum(v[1]<v[0] for v in W.values()); h['van_ban_xau_hon']=sum(v[1]>v[0] for v in W.values()); cap.append(h)
ghi('07_Statistical_Analysis/hieu_P0_P3',cap); bang([c for c in cap if c['chinh_ta']=='sach'])
print('\nVI DU A lan2 sach, moi');
for v in vd:
    if v['tap']=='doc_lap' and v['ocr']=='lan2' and v['mo_hinh_chinh_ta']=='sach' and v['chinh_sach']=='moi': print(v['anh'],v['loi_truoc'],'->',v['loi_sau'],'|',v['canh_bao'])
