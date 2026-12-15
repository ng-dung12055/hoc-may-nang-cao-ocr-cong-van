import json,random,collections,difflib
S=__import__('sys').argv[1]
A=json.load(open(S+'/doc_lap.json',encoding='utf8'));D=json.load(open(S+'/dev.json',encoding='utf8'));X=json.load(open(S+'/exp.json',encoding='utf8'))
def agg(R,key):
  g=collections.defaultdict(lambda:[0,0,0,0])
  for r in R:
    k=key(r);g[k][3]+=len(r['nhan'])
    for j in range(3):g[k][j]+=r['e'][j]
  return g
def boot(g,f,B=20000):
  rng=random.Random(7);K=list(g);o=[]
  for _ in range(B):
    t=[sum(c) for c in zip(*(g[K[rng.randrange(len(K))]] for _ in K))];
    try:o.append(f(t))
    except ZeroDivisionError:pass
  o.sort();return o[int(.025*len(o))],o[int(.975*len(o))]
ag=dict(A01='BCT',A10='BCT',A02='CP',A03='CP',A04='GD',A08='GD',A05='TC',A06='TC',A07='KH',A09='KH',A11='QP',A12='QP')
gv=agg(A,lambda r:r['anh'][:3]);gc=agg(A,lambda r:ag[r['anh'][:3]])
for n,g in(('12VB',gv),('6CQ',gc)):
  t=[sum(c) for c in zip(*g.values())];print(n,t,[round(x/t[3]*100,3) for x in t[:3]])
  for j,nm in enumerate(('nen','l1','l2')):print('  CER',nm,[round(100*x,4) for x in boot(g,lambda t:t[j]/t[3])])
  print('  d(nen-l2)',[round(100*x,4) for x in boot(g,lambda t:(t[0]-t[2])/t[3])],'d(l1-l2)',[round(100*x,4) for x in boot(g,lambda t:(t[1]-t[2])/t[3])])
  for k,v in g.items():print('   ',k,v)
gd=agg(D,lambda r:r['anh'].split('_')[0]);print('DEV',{k:v+[round(v[j]/v[3]*100,3) for j in range(3)] for k,v in gd.items()})
big=max(gd,key=lambda k:gd[k][3]);t=[sum(v[j] for k,v in gd.items() if k!=big) for j in range(4)];print('bo',big,t,[round(x/t[3]*100,3) for x in t[:3]])
# tan suat dong hong nang
for n,R in(('A',A),('D',D)):
  print(n,'dong>50%',[sum(r['e'][j]>.5*max(len(r['nhan']),1) for r in R) for j in range(3)],'chen cuoi (pred bat dau = nhan + them)',[sum(r[m]!=r['nhan'] and r[m].startswith(r['nhan']) for r in R) for m in('nen','lan1','lan2')],'cat cuoi',[sum(r[m]!=r['nhan'] and r['nhan'].startswith(r[m]) for r in R) for m in('nen','lan1','lan2')], 'dai hon nhan>=3',[sum(len(r[m])-len(r['nhan'])>=3 for r in R) for m in('nen','lan1','lan2')])
ex=[r for r in D if len(r['lan2'])-len(r['nhan'])>=3];
for r in ex[:14]:print('   ',repr(r['nhan']),'|',repr(r['nen']),'|',repr(r['lan2']))
# do nhay
L=sum(len(r['nhan']) for r in A);e2=83
# F1
def F(c):
  p=c[3]/c[2] if c[2] else 0;r=c[1]/c[0] if c[0] else 0
  return 2*p*r/(p+r) if p+r else 0
def bf(CA,CB,m=None):
  K=sorted(set(CA)|set(CB)); 
  if m: 
    G=collections.defaultdict(list)
    for k in K:G[m[k]].append(k)
  else:G={k:[k] for k in K}
  def s(C,ks):return [sum(C.get(k,[0]*5)[j] for k in ks) for j in range(5)]
  a={g:s(CA,ks) for g,ks in G.items()};b={g:s(CB,ks) for g,ks in G.items()};Q=list(G);rng=random.Random(3);d=[];fb=[]
  for _ in range(10000):
    q=[Q[rng.randrange(len(Q))] for _ in Q];x=F([sum(a[g][j] for g in q) for j in range(5)]);y=F([sum(b[g][j] for g in q) for j in range(5)]);d.append(y-x);fb.append(y)
  d.sort();fb.sort();z=lambda v:(round(v[250],3),round(v[9749],3));return 'n',len(Q),'F1B',z(fb),'dF1',z(d)
print('SIM sach B-A',bf(X['sim']['sach|bi|A']['C'],X['sim']['sach|bi|B']['C']))
print('SIM sach bi - unicost',bf(X['sim']['sach|unicost|B']['C'],X['sim']['sach|bi|B']['C']))
for t in('doc_lap','dev'):
  for o in('nen','lan2'):
    g=lambda k,c:X['real'][f'{t}|{o}|sach|{k}|{c}']['C']
    print(t,o,'B-A',bf(g('bi','A'),g('bi','B')),'| bi-uni',bf(g('uni','B'),g('bi','B')),'| bi-unicost',bf(g('unicost','B'),g('bi','B')))
for o in('nen','lan2'):
  ty=X['real'][f'dev|{o}|sach|bi|B']['types'];print(o,sorted(ty.items(),key=lambda x:-(x[1] if isinstance(x[1],int) else x[1][0]))[:6])
