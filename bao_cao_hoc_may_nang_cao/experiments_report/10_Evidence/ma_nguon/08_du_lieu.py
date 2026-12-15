"""4.2 - Thong ke du lieu + SHA-256 moi dau vao, trong so, mo hinh."""
from chung import *
import hashlib,re
sha=lambda p:hashlib.sha256(open(p,'rb').read()).hexdigest()
AM=re.compile(r'[^\W\d_]+'); hang=[]
def tk(ten,L,vbs): hang.append(dict(tap=ten,van_ban=len(vbs),dong=len(L),ky_tu=sum(map(len,L)),tu=sum(len(x.split()) for x in L),am_tiet=sum(len(AM.findall(x)) for x in L),ky_tu_moi_dong=sum(map(len,L))/len(L)))
H=[l.rstrip('\n').split('\t') for l in open(VAO/'nhan_huanluyen.txt',encoding='utf-8')]; T=[l.rstrip('\n').split('\t') for l in open(VAO/'nhan_theodoi.txt',encoding='utf-8')]
th=lambda a:pathlib.Path(a).name.startswith('th_')
for n,S in(('huấn luyện',H),('theo dõi',T)):
    for t,f in((' – ảnh thật',lambda a:not th(a)),(' – tổng hợp',th)):
        Q=[x for x in S if f(x[0])]; tk(n+t,[nfc(x[1]) for x in Q],{vb(pathlib.Path(x[0]).name) for x in Q} if 'thật' in t else [])
for t in TAP: R=nap(t,'nen'); tk(TEN[t],[r['nhan'] for r in R],{vb(r['anh']) for r in R})
ghi('01_Dataset/thong_ke_du_lieu',hang); bang(hang)
hoa=lambda s:(lambda c:bool(c) and all(x==x.upper() for x in c))([x for x in s if x.isalpha()])
print('toan chu hoa: that',sum(hoa(n) for a,n in H if not th(a)),'tong hop',sum(hoa(n) for a,n in H if th(a)))
S=[]
for p in [REPO/'services/ocr-service/trong_so/vgg_transformer_hanhchinh.pth',REPO/'training/du_lieu/trong_so_nen/vgg_transformer.pth',REPO/'public/models/chinh-ta-vi.json',*sorted(VAO.iterdir()),*sorted((VAO.parent/'chay_lai').rglob('*.json')),*sorted((G/'10_Evidence/ma_nguon/bundle_tu_ma_TypeScript').glob('*.mjs')),*[REPO/f'src/app/services/{x}.ts' for x in('kiemTraChinhTa','moHinhChinhTa','amTietTiengViet')],REPO/'training/chinh_ta/du_lieu/corpus.txt',REPO/'training/tap_doc_lap/danh_muc.json']: S.append(dict(tep=str(p.relative_to(G.parents[1])),byte=p.stat().st_size,sha256=sha(p)))
ghi('10_Evidence/sha256',S)
dm={v['pdf']['sha256']:v['ma'] for v in json.load(open(REPO/'training/tap_doc_lap/danh_muc.json',encoding='utf-8'))['vanBan']}
P=list((REPO/'data').rglob('*.pdf'))+list((REPO/'training').rglob('*.pdf')); tr=[(dm[sha(p)],str(p.relative_to(REPO))) for p in P if sha(p) in dm]; print('PDF tren may',len(P),'trung SHA voi tap doc lap:',tr)
