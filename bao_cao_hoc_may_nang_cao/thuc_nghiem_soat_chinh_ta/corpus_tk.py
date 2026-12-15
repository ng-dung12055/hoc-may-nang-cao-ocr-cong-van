import sys,json,re,unicodedata,pathlib,random,collections
R='D:/NCKH/Project2(OCR+CKS)/he_thong_quan_ly_cong_van_di_va_den-main/training/chinh_ta/'
sys.path.insert(0,R)
import huan_luyen_chinh_ta as h
vb=h.doc_van_ban(pathlib.Path(R+'du_lieu/corpus.txt'),pathlib.Path(R+'du_lieu/ban_go'))
print('van ban',len(vb),'cau',sum(map(len,vb)))
