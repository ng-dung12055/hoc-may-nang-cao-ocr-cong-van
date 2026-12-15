import statistics as st,re,glob,os
R='D:/NCKH/Project2(OCR+CKS)/he_thong_quan_ly_cong_van_di_va_den-main/training/chinh_ta/du_lieu/'
L=open(R+'corpus.txt',encoding='utf-8').read().splitlines()
n=[len(x) for x in L]
print(len(L),sum(n),'median',st.median(n),'max',max(n),'min',min(n), sorted(n)[::len(n)//12])
for x in L[:6]+L[400:404]: print('  |',len(x),x[:160],'...',x[-80:])
print('co tieu ngu', sum('CỘNG HÒA XÃ HỘI' in x.upper() or 'CỘNG HOÀ XÃ HỘI' in x.upper() for x in L))
F=glob.glob(R+'ban_go/*.txt'); m=[os.path.getsize(f) for f in F]; t=[len(open(f,encoding='utf-8',errors='replace').read()) for f in F]
print(len(F),sum(t),st.median(t),max(t)); print(open(F[0],encoding='utf-8').read()[:500])
