import json,glob,os,collections,sys,re,zipfile
b='training/du_lieu/huan_luyen_sach_20260927/quet_that'
print(os.listdir(b)); d0=os.listdir(b)[0]; print(os.listdir(f'{b}/{d0}')[:4])
rot={}
for d in os.listdir(b):
  for t in glob.glob(f'{b}/{d}/*.json'):
    k=json.load(open(t,encoding='utf8'))
    m=re.search(r'(\d{4})',os.path.basename(t))
    if isinstance(k,dict) and 'debug' in k or 'text' in k: rot[(d,m[1])]=k.get('rotatedDegrees',0)
pc=collections.Counter(d for (d,_),v in rot.items() if v); pt=collections.Counter(d for d,_ in rot)
print('trang',len(rot),'xoay',sum(pc.values()))
for d in pt: print(' ',d,pc[d],'/',pt[d])
z=zipfile.ZipFile('ho-so-thuc-nghiem-lan-2.zip');P='ho-so-thuc-nghiem-lan-2/06-anh-va-nhan/gop/'
for f in('nhan_huanluyen.txt','nhan_theodoi.txt'):
  n=0;by=collections.Counter();al=collections.Counter();unk=collections.Counter()
  for l in z.read(P+f).decode('utf8').splitlines():
    nm=l.split('\t')[0].split('/')[-1]; m=re.match(r'(.+)_(\d{4})_(\d{3})\.jpg$',nm)
    if not m: continue
    al[m[1]]+=1
    if (m[1],m[2]) not in rot: unk[m[1]]+=1
    elif rot[(m[1],m[2])]: by[m[1]]+=1
  print(f,sum(al.values()),'xoay',sum(by.values()),dict(by),'khong ro',dict(unk)); print(dict(al))
