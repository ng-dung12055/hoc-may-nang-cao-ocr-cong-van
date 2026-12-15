"""Xuat anh dong (jpg q95, le 0,12 nhu gom_dong_that.py) tu quad. python 06g_xuat_anh.py <A>"""
from chung import *
import cv2,numpy as np
sys.path.insert(0,str(REPO/'training')); from gom_dong_that import cat_anh
A=pathlib.Path(sys.argv[1]);(A/'anh').mkdir(exist_ok=True);c={}
for x in json.load(open(A/'dong.json',encoding='utf-8')):
    if x['tep'] not in c: c={x['tep']:cv2.imdecode(np.frombuffer((A/x['tep']).read_bytes(),np.uint8),cv2.IMREAD_COLOR)}
    cv2.imencode('.jpg',cat_anh(c[x['tep']],x['quad'],.12),[cv2.IMWRITE_JPEG_QUALITY,95])[1].tofile(str(A/'anh'/x['anh']))
print(len(list((A/'anh').iterdir())))
