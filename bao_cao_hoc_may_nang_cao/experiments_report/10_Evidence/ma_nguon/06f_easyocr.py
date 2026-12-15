"""EasyOCR (vi) chi tang nhan dang tren anh dong. python 06f_easyocr.py <A> <thu_muc_anh>"""
from chung import *
import os,time; os.environ['KMP_DUPLICATE_LIB_OK']='TRUE'
import torch,cv2,easyocr
A=pathlib.Path(sys.argv[1]);I=pathlib.Path(sys.argv[2]);D=json.load(open(A/'dong.json',encoding='utf-8'))
r=easyocr.Reader(['vi'],gpu=True,verbose=False,model_storage_directory=str(A/'easyocr')); o=[];t=time.time()
for x in D:
    g=cv2.imread(str(I/x['anh']),0);h,w=g.shape
    z=r.recognize(g,horizontal_list=[[0,w,0,h]],free_list=[],detail=1); o.append(dict(anh=x['anh'],doc=nfc(' '.join(q[1] for q in z))))
t=time.time()-t; json.dump(dict(ten='easyocr',giay=t,ms_moi_dong=1000*t/len(D),may='GTX 1650',phien_ban=easyocr.__version__,dong=o),open(A/'kq'/'easyocr.json','w',encoding='utf-8'),ensure_ascii=False)
n=sum(len(x['nhan']) for x in D);print('easyocr CER',100*sum(kc(x['nhan'],y['doc']) for x,y in zip(D,o))/n,t)
