"""So du doan chay lai voi du doan da luu trong ho so lan 2 (kiem tai lap). python 06h_doi_chieu.py <A>"""
from chung import *
A=pathlib.Path(sys.argv[1]); h=[]
for m in('nen','lan2'):
    C={r['anh']:r for r in nap('doc_lap',m)}; K=json.load(open(A/'kq'/f'greedy_{m}.json',encoding='utf-8'))
    g=sum(C[x['anh']]['doc']==x['doc'] for x in K['dong']); c0=sum(C[x['anh']]['kyTuSai'] for x in K['dong']); c1=sum(kc(C[x['anh']]['nhan'],x['doc']) for x in K['dong'])
    h.append(dict(mo_hinh=m,dong=len(K['dong']),giong_het=g,ti_le_giong=100*g/len(K['dong']),loi_ky_tu_luu=c0,loi_ky_tu_chay_lai=c1,CER_luu=100*c0/sum(C[x['anh']]['kyTu'] for x in K['dong']),CER_chay_lai=100*c1/sum(C[x['anh']]['kyTu'] for x in K['dong'])))
    for x in K['dong']:
        if C[x['anh']]['doc']!=x['doc'] and m=='lan2': print(x['anh'],'|',C[x['anh']]['doc'][-60:],'|',x['doc'][-60:])
ghi('03_VietOCR/kiem_tai_lap_tap_A',h); bang(h)
