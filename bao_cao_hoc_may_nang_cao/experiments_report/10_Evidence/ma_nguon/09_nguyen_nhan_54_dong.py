"""4.7 - Nguyen nhan tung dong lan 2 con sai tren tap A, xep bang cach NHIN ANH DONG (tro ly AI soat so bo, can mot thanh vien xac nhan)."""
from chung import *
L={'ngoài bảng ký tự (“ ” –)':'A01_0001_007 A01_0001_008 A01_0001_009 A01_0001_010 A01_0001_027 A01_0001_029 A10_0001_002 A10_0001_005 A10_0001_007 A10_0001_009 A10_0001_010',
'nhãn sai so với bản in':'A02_0001_024 A04_0005_000 A05_0005_023 A08_0005_010','vết bẩn trên bản quét đọc thành dấu':'A02_0001_027 A02_0001_030 A02_0005_008',
'khoảng cách quanh số viết tay/đóng số':'A01_0001_004 A07_0001_003','sinh thừa ở cuối dòng':'A03_0002_027 A11_0004_013 A07_0004_005','mã hiệu lạ có ngoặc vuông':'A07_0003_019',
'nhầm chữ cái, chữ số, dấu câu':'A05_0003_011 A08_0003_037 A09_0004_001 A09_0005_014 A11_0004_028'}
N={a+'.jpg':k for k,v in L.items() for a in v.split()}; R={r['anh']:r for r in nap_gop('doc_lap')}; S=[r for r in R.values() if r['c_lan2']]
h=[dict(anh=r['anh'],nguyen_nhan='ngoài bảng ký tự (2) + thừa khoảng trắng (1)' if r['anh']=='A01_0001_026.jpg' else N.get(r['anh'],'sai dấu thanh, dấu mũ/móc, đ–d'),loi_ky_tu=r['c_lan2'],nhan=r['nhan'],du_doan=r['lan2'],nguoi_xac_nhan='') for r in S]
ghi('06_Error_Analysis/soat_54_dong_sai_lan2',h)
c=collections.Counter();d=collections.Counter()
for x in h:
    if x['anh']=='A01_0001_026.jpg': c['ngoài bảng ký tự (“ ” –)']+=2;c['nhầm chữ cái, chữ số, dấu câu']+=1;d['ngoài bảng ký tự (“ ” –)']+=1
    else: c[x['nguyen_nhan']]+=x['loi_ky_tu'];d[x['nguyen_nhan']]+=1
T=ghi('06_Error_Analysis/nguyen_nhan_lan2',[dict(nguyen_nhan=k,dong=d[k],loi_ky_tu=v,ti_le=100*v/83) for k,v in c.most_common()]); bang(T); assert sum(c.values())==83 and sum(d.values())==54
SUA={'A02_0001_024.jpg':lambda s:s.replace('hồ sơ;','hồ sơ,'),'A04_0005_000.jpg':lambda s:'g) '+s,'A05_0005_023.jpg':lambda s:'b) '+s,'A08_0005_010.jpg':lambda s:'1. '+s}
q=[]
for m in MO_HINH:
    e=sum(kc(SUA.get(a,lambda s:s)(r['nhan']),r[m]) for a,r in R.items()); n=sum(len(SUA.get(a,lambda s:s)(r['nhan'])) for a,r in R.items()); q.append(dict(mo_hinh=m,loi_goc=sum(r[f'c_{m}'] for r in R.values()),loi_sau_sua_4_nhan=e,CER_sau_sua=100*e/n))
ghi('06_Error_Analysis/do_nhay_sua_nhan',q); bang(q)
