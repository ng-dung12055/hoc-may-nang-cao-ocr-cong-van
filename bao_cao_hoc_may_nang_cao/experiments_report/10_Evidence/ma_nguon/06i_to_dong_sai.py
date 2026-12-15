"""Dung to anh cac dong mo hinh lan 2 con sai: anh cat + nhan + du doan. python 06i_to_dong_sai.py <A> <thu_muc_ra>"""
from chung import *
from PIL import Image,ImageDraw,ImageFont
A=pathlib.Path(sys.argv[1]);O=pathlib.Path(sys.argv[2]);F=ImageFont.truetype('segoeui.ttf',20)
L=[r for r in nap_gop('doc_lap') if r['c_lan2']]; print(len(L)); W=1250
for k in range(0,len(L),14):
    o=Image.new('RGB',(W,14*112),'white');d=ImageDraw.Draw(o)
    for i,r in enumerate(L[k:k+14]):
        y=i*112;p=A/'anh'/r['anh']
        if p.exists(): a=Image.open(p).convert('RGB'); w=min(W-10,int(a.width*42/a.height)); o.paste(a.resize((w,42)),(5,y+2))
        d.text((5,y+46),f"{r['anh'][:-4]}  N: {r['nhan']}",fill='#006400',font=F);d.text((5,y+74),f"D({r['c_lan2']}): {r['lan2']}",fill='#b00000',font=F);d.line((0,y+109,W,y+109),fill='#ccc')
    o.save(O/f'to_{k//14}.png')
