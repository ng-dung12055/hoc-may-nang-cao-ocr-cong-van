import sys,json,random,pathlib
sys.dont_write_bytecode=True
R,S=sys.argv[1:3]; sys.path.insert(0,R+'/training/chinh_ta'); import huan_luyen_chinh_ta as h
vb=h.doc_van_ban(pathlib.Path(R+'/training/chinh_ta/du_lieu/corpus.txt'),pathlib.Path(R+'/training/chinh_ta/du_lieu/ban_go'))
random.Random(2026).shuffle(vb); n=len(vb); trs=set(c for x in vb[:int(n*.8)] for c in x)
out={}
for t,x in (('val',vb[int(n*.8):int(n*.9)]),('test',vb[int(n*.9):])):
    L=[(c,i) for i,y in enumerate(x) for c in y if len(c)<=300][:3000]
    J=[json.loads(l)['dung'] for l in open(R+f'/training/chinh_ta/du_lieu/{t}_loi_ocr.jsonl',encoding='utf8')]
    print(t,'khop thu tu',[a for a,_ in L]==J,'don vi',len(set(i for _,i in L)),'trung train',sum(c in trs for c in J),'1500 dau trung',sum(c in trs for c in J[:1500]),'don vi 1500',len(set(i for _,i in L[:1500])))
    al=[c for y in x for c in y]; print('  toan tap trung',sum(c in trs for c in al),len(al))
    out[t]=[i for _,i in L]; out[t+'_dup']=[c in trs for c in J]
json.dump(out,open(S+'/units.json','w'))
