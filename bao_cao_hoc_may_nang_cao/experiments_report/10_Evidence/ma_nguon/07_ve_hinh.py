"""Ve toan bo bieu do tu CSV/JSON trong experiments_report (khong nhap so tay). PNG 200 dpi + SVG."""
from chung import *
import re,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.ticker import MaxNLocator
plt.rcParams.update({'font.family':'Segoe UI','font.size':10,'axes.spines.top':False,'axes.spines.right':False,'axes.edgecolor':'#c9c9c9','axes.grid':True,'grid.color':'#e9e9e9','grid.linewidth':.8,'axes.axisbelow':True,'text.color':'#191919','axes.labelcolor':'#666666','xtick.color':'#666666','ytick.color':'#666666','axes.titlesize':11,'axes.titleweight':'bold','axes.titlelocation':'left','svg.fonttype':'none','legend.frameon':False})
MAU={'nen':'#257de0','lan1':'#f47230','lan2':'#00b894'}; XANH=['#cfe1f8','#8fbbef','#4b93e6','#174f8f']; XAM='#666666'
J=lambda p:json.load(open(G/p,encoding='utf-8')); so=lambda v,n=2:f'{v:.{n}f}'.replace('.',',')
DS=[]
def luu(f,ten,tieu,nguon,ben=None):
    from matplotlib.ticker import ScalarFormatter
    for a in f.axes:
        for q in(a.xaxis,a.yaxis):
            if type(q.get_major_formatter()) is ScalarFormatter: q.set_major_formatter(lambda v,_:f'{v:.10g}'.replace('.',','))
    f.suptitle(tieu,x=.01,ha='left',fontsize=12.5,fontweight='bold'); f.text(.01,-.02,'Nguồn: '+nguon,fontsize=8,color=XAM,va='top',wrap=True); f.tight_layout(rect=(0,.01,1,.97))
    for d in('png','svg'): f.savefig(G/'08_Figures'/f'{ten}.{d}',dpi=200,bbox_inches='tight',facecolor='white')
    plt.close(f); DS.append(dict(tep=ten,tieu_de=tieu,nguon=nguon)); print(ten)
def cot(ax,nhan,day,rong=.24,cs=2,ktc=None,to=True):
    n=len(day)
    for i,(k,v,c) in enumerate(day):
        x=[j+(i-(n-1)/2)*(rong+.03) for j in range(len(nhan))]; ax.bar(x,v,rong,color=c,label=k)
        if ktc: ax.errorbar(x,v,yerr=[[max(0,a-l) for a,l in zip(v,ktc[i][0])],[max(0,u-a) for a,u in zip(v,ktc[i][1])]],fmt='none',ecolor='#444',elinewidth=1,capsize=3)
        if to:
            for a,b,h in zip(x,v,(ktc[i][1] if ktc else v)): ax.annotate(so(b,cs),(a,max(h,b)),xytext=(0,3),textcoords='offset points',ha='center',fontsize=8)
    ax.set_xticks(range(len(nhan)),nhan); ax.grid(axis='x',visible=False)
NH=('Không trùng','Dưới 50%','50% đến dưới 100%','Phủ hoàn toàn')
TL=J('02_Data_Leakage/cer_theo_nhom_trung_lap.json'); NG='10_Evidence/dau_vao (dự đoán từng dòng, hồ sơ thực nghiệm lần 2)'
def h1():
    f,ax=plt.subplots(figsize=(8,2.6))
    for y,t in enumerate(('dev','doc_lap')):
        tr=0
        for g,c in zip(NH,XANH):
            v=next(h['ti_le_dong'] for h in TL if h['tap']==t and h['pham_vi']=='mọi dòng' and h['nhom']==g); ax.barh(y,v,.5,left=tr,color=c,label=g if y==0 else None,edgecolor='white',linewidth=2)
            if v>6: ax.text(tr+v/2,y,so(v,1)+'%',ha='center',va='center',fontsize=9,color='white' if c in XANH[2:] else '#191919')
            tr+=v
    ax.set_yticks([0,1],['Tập phát triển\n(5 văn bản, 2.316 dòng)','Tập độc lập A\n(12 văn bản, 1.816 dòng)']); ax.set_xlabel('Tỉ lệ dòng (%)'); ax.set_xlim(0,100); ax.grid(axis='y',visible=False); ax.legend(ncol=4,loc='upper center',bbox_to_anchor=(.45,1.28),fontsize=8.5)
    luu(f,'H01_phan_bo_trung_lap','Phần chữ của mỗi dòng đã có trong nhãn huấn luyện (n-gram 20 ký tự)','02_Data_Leakage/phu_trung_tung_dong.csv; 23.214 nhãn huấn luyện lần 2')
def h2():
    f,axs=plt.subplots(1,2,figsize=(10,3.8))
    for ax,t in zip(axs,('doc_lap','dev')):
        H=[next(h for h in TL if h['tap']==t and h['pham_vi']=='dòng dài ≥40 ký tự' and h['nhom']==g) for g in NH]
        cot(ax,[f"{g}\n({h['dong']} dòng)" for g,h in zip(('Không trùng','<50%','50–<100%','100%'),H)],[(TEN[m],[h[f'CER_{m}'] for h in H],MAU[m]) for m in MO_HINH]); ax.set_title(TEN[t]); ax.set_ylabel('CER (%)'); ax.set_xlabel('Phần chữ trùng với nhãn huấn luyện')
    axs[0].legend(fontsize=8.5); luu(f,'H02_CER_theo_nhom_trung_lap','CER theo mức trùng chữ, chỉ dòng dài từ 40 ký tự','02_Data_Leakage/cer_theo_nhom_trung_lap.csv. Hai khung có thang trục khác nhau.')
def h3():
    T=J('03_VietOCR/so_sanh_mo_hinh.json'); f,axs=plt.subplots(1,3,figsize=(11,3.8))
    for ax,(c,n) in zip(axs,(('CER','CER (%) – thấp hơn là tốt'),('WER','WER (%) – thấp hơn là tốt'),('EM','Dòng đúng nguyên vẹn (%) – cao hơn là tốt'))):
        L={m:[next(h for h in T if h['tap']==t and h['mo_hinh']==m) for t in TAP] for m in MO_HINH}
        cot(ax,[TEN[t] for t in TAP],[(TEN[m],[h[c] for h in L[m]],MAU[m]) for m in MO_HINH],ktc=[([h[c+'_duoi'] for h in L[m]],[h[c+'_tren'] for h in L[m]]) for m in MO_HINH],cs=1 if c=='EM' else 2); ax.set_title(n,fontsize=10)
        if c=='EM': ax.set_ylim(60,104)
    axs[0].legend(fontsize=8.5,loc='upper left'); luu(f,'H03_so_sanh_mo_hinh','Mô hình nền và hai lần tinh chỉnh trên hai tập đánh giá','03_VietOCR/so_sanh_mo_hinh.csv. Vạch đen: khoảng tin cậy 95%, bootstrap theo văn bản (10.000 lượt). Giải mã tham lam. Trục cột phải bắt đầu từ 60.')
def h4():
    T=[h for h in J('03_VietOCR/theo_dac_diem.json') if h['dac_diem']=='văn bản']; f,axs=plt.subplots(1,2,figsize=(10.5,4.2),gridspec_kw={'width_ratios':[12,7]})
    for ax,t in zip(axs,TAP):
        H=sorted([h for h in T if h['tap']==t],key=lambda h:h['CER_nen'])
        for y,h in enumerate(H):
            ax.plot([h['CER_nen'],h['CER_lan2']],[y,y],color='#c9c9c9',lw=2,zorder=1)
            for m in('nen','lan2'): ax.scatter(h[f'CER_{m}'],y,s=48,color=MAU[m],edgecolor='white',linewidth=1.5,zorder=2,label=TEN[m] if y==0 else None)
        ax.set_yticks(range(len(H)),[h['nhom'] for h in H]); ax.set_xlim(left=-.03); ax.set_xlabel('CER (%)'); ax.set_title(TEN[t]); ax.grid(axis='y',visible=False)
    axs[0].legend(loc='lower right'); luu(f,'H04_CER_tung_van_ban','CER giảm ở cả 12 văn bản độc lập và cả 5 văn bản phát triển','03_VietOCR/theo_dac_diem.csv. Hai khung có thang trục khác nhau.')
def h5():
    T=J('03_VietOCR/theo_dac_diem.json'); f,axs=plt.subplots(1,2,figsize=(11,3.9))
    H=[h for h in T if h['dac_diem']=='mức nhiễu']; cot(axs[0],[f"Mức {h['nhom']}\n({h['van_ban']} VB, {h['dong']} dòng)" for h in H],[(TEN[m],[h[f'CER_{m}'] for h in H],MAU[m]) for m in MO_HINH]); axs[0].set_title('Theo mức nhiễu (tập phát triển)'); axs[0].set_ylabel('CER (%)'); axs[0].legend(fontsize=8.5,loc='upper left')
    th=['<20','20–39','40–59','60–79','≥80']; H=[next(h for h in T if h['dac_diem'].startswith('độ dài') and h['tap']=='dev' and h['nhom']==k) for k in th]
    cot(axs[1],[f"{k}\n({h['dong']})" for k,h in zip(th,H)],[(TEN[m],[h[f'CER_{m}'] for h in H],MAU[m]) for m in MO_HINH],cs=1); axs[1].set_title('Theo độ dài dòng (tập phát triển)'); axs[1].set_xlabel('Số ký tự của dòng (số dòng)'); axs[1].set_ylabel('CER (%)')
    luu(f,'H05_CER_theo_nhieu_va_do_dai','Tinh chỉnh giúp ở bản nhiễu và dòng dài, nhưng làm xấu dòng dưới 20 ký tự','03_VietOCR/theo_dac_diem.csv. Mức 3, 4, 5 mỗi mức chỉ có một văn bản nên không tách được ảnh hưởng của nhiễu với nội dung.')
def h6():
    L=[(int(a),float(b)) for a,b in re.findall(r'iter: (\d+) - train loss: ([\d.]+)',open(VAO/'nhat_ky.log',encoding='utf-8',errors='replace').read())]; V=[(int(a),float(b),float(c),float(d)) for a,b,c,d in re.findall(r'iter: (\d+) - valid loss: ([\d.]+) - acc full seq: ([\d.]+) - acc per char: ([\d.]+)',open(VAO/'nhat_ky.log',encoding='utf-8',errors='replace').read())]
    ghi('03_VietOCR/nhat_ky_huan_luyen_lan2',[dict(buoc=a,train_loss=b) for a,b in L]+[dict(buoc=a,valid_loss=b,acc_dong=c,acc_ky_tu=d) for a,b,c,d in V])
    f,axs=plt.subplots(1,2,figsize=(10,3.5)); axs[0].plot(*zip(*L),color=MAU['nen'],lw=2,label='Huấn luyện'); axs[0].plot([v[0] for v in V],[v[1] for v in V],color=MAU['lan1'],lw=2,marker='o',ms=6,label='Theo dõi'); axs[0].set_title('Hàm mất mát (entropy chéo, làm mượt nhãn 0,1)'); axs[0].set_ylabel('Mất mát'); axs[0].legend()
    axs[1].plot([v[0] for v in V],[100*v[2] for v in V],color=MAU['lan2'],lw=2,marker='o',ms=6); axs[1].set_title('Dòng đúng nguyên vẹn trên tập theo dõi'); axs[1].set_ylabel('Tỉ lệ dòng (%)')
    for v in (V[0],V[-1]): axs[1].annotate(so(100*v[2],1),(v[0],100*v[2]),xytext=(0,8),textcoords='offset points',ha='center',fontsize=9)
    for a in axs: a.set_xlabel('Bước huấn luyện')
    luu(f,'H06_duong_huan_luyen','Nhật ký huấn luyện lần 2 (12.000 bước, lô 24)','10_Evidence/dau_vao/nhat_ky.log. Tập theo dõi 718 dòng lấy từ cùng văn bản với tập huấn luyện nên không đo tổng quát hoá.')
def h7():
    O=J('10_Evidence/dau_vao/luoi_sieu_tham_so.json'); P=O['danhGiaHuanLuyen']['perplexityVal']; f,ax=plt.subplots(figsize=(6.4,3.6)); ax.plot([p['lambda'] for p in P],[p['pp'] for p in P],color=MAU['nen'],lw=2,marker='o',ms=6,markeredgecolor='white'); ax.set_yscale('log'); ax.set_yticks([40,60,100,200,500],['40','60','100','200','500']); ax.minorticks_off()
    for p,d in((P[0],(28,-2)),(P[-1],(-4,9))): ax.annotate(so(p['pp'],1),(p['lambda'],p['pp']),xytext=d,textcoords='offset points',ha='center',fontsize=9)
    ax.set_xlabel('λ (trọng số bigram trong làm mượt Jelinek–Mercer)'); ax.set_ylabel('Độ hỗn loạn (thang log)'); ax.set_ylim(38,620)
    luu(f,'H07_perplexity_theo_lambda','Độ hỗn loạn trên tập kiểm định giảm 11 lần khi dùng bigram','10_Evidence/dau_vao/luoi_sieu_tham_so.json (19.955 câu kiểm định). λ = 0,95 nằm ở biên lưới.')
def h8():
    import numpy as np; L=J('10_Evidence/dau_vao/luoi_sieu_tham_so.json')['chonThamSoTrenVal']['luoi']; g=sorted({x['gamma'] for x in L});t=sorted({x['theta'] for x in L}); A=np.array([[next(x['f1'] for x in L if x['gamma']==a and x['theta']==b) for b in t] for a in g])
    from matplotlib.colors import LinearSegmentedColormap; f,ax=plt.subplots(figsize=(7.4,3.7)); im=ax.imshow(A,cmap=LinearSegmentedColormap.from_list('x',['#f3f8fe','#8fbbef','#257de0','#123f73']),aspect='auto'); ax.grid(False)
    for i in range(len(g)):
        for j in range(len(t)): ax.text(j,i,so(A[i,j],3),ha='center',va='center',fontsize=9,color='white' if A[i,j]>.6 else '#191919',fontweight='bold' if A[i,j]==A.max() else None)
    i,j=np.unravel_index(A.argmax(),A.shape); ax.add_patch(plt.Rectangle((j-.5,i-.5),1,1,fill=False,ec='#f47230',lw=2.5)); ax.set_xticks(range(len(t)),t); ax.set_yticks(range(len(g)),[str(x).replace('.',',') for x in g]); ax.set_xlabel('θ (ngưỡng chênh điểm để báo lỗi ngữ cảnh)'); ax.set_ylabel('γ (hệ số chi phí sửa)'); f.colorbar(im,label='F1')
    luu(f,'H08_heatmap_gamma_theta','F1 phát hiện lỗi ngữ cảnh trên tập kiểm định theo γ và θ','10_Evidence/dau_vao/luoi_sieu_tham_so.json (1.500 câu, 419 lỗi từ thật mô phỏng). Ô viền cam: cấu hình được chọn γ = 4, θ = 3; nằm ở biên γ.')
def h9():
    L=[x for x in J('10_Evidence/dau_vao/luoi_sieu_tham_so.json')['chonThamSoTrenVal']['luoi'] if x['gamma']==4]; Q=J('10_Evidence/dau_vao/v3_kq_theta.json'); f,axs=plt.subplots(1,2,figsize=(10.5,4))
    axs[0].plot([100*x['recall'] for x in L],[100*x['precision'] for x in L],color=MAU['nen'],lw=2,marker='o',ms=7,markeredgecolor='white')
    for x in L:
        if x['theta'] in(0,1,3,5,6,8): axs[0].annotate(f"θ={x['theta']}",(100*x['recall'],100*x['precision']),xytext=(-6,-13),textcoords='offset points',fontsize=8.5,ha='right')
    axs[0].set_title('Lỗi mô phỏng, tập kiểm định (γ = 4)')
    for o,c in(('nen',MAU['nen']),('lan2',MAU['lan2'])):
        K=[(k,Q[f'doc_lap|{o}|sach|{k}']) for k in(1,2,3,4,5,6,8)]; axs[1].plot([100*v['R'] for _,v in K],[100*v['P'] for _,v in K],color=c,lw=2,marker='o',ms=7,markeredgecolor='white',label='OCR: '+TEN[o])
        for k,v in K:
            if k in(1,3,5,8): axs[1].annotate(f'θ={k}',(100*v['R'],100*v['P']),xytext=(6,6),textcoords='offset points',fontsize=8.5)
    axs[1].set_title('Lỗi OCR thật, tập độc lập A'); axs[1].legend(loc='lower left')
    for a in axs: a.set_xlabel('Recall (%)'); a.set_ylabel('Precision (%)'); a.set_ylim(0,104); a.set_xlim(50,104)
    luu(f,'H09_precision_recall_theo_nguong','Ngưỡng θ đổi precision lấy recall; cùng ngưỡng, precision trên lỗi thật thấp hơn nhiều','luoi_sieu_tham_so.json, v3_kq_theta.json (mô hình chính tả sạch). Khung phải chỉ để phân tích độ nhạy, KHÔNG dùng để chọn θ.')
def h10():
    X=J('10_Evidence/dau_vao/ablation_chinh_ta.json'); nh=[('Lỗi mô phỏng',lambda k:X['sim'][f'sach|{k}']),('A – OCR nền',lambda k:X['real'][f'doc_lap|nen|sach|{k}']),('A – OCR lần 2',lambda k:X['real'][f'doc_lap|lan2|sach|{k}']),('Phát triển – nền',lambda k:X['real'][f'dev|nen|sach|{k}']),('Phát triển – lần 2',lambda k:X['real'][f'dev|lan2|sach|{k}'])]
    f,axs=plt.subplots(1,3,figsize=(13,3.9)); CH=[('Luật + từ điển','bi|A','#8fbbef'),('+ unigram','uni|B','#f2a600'),('+ bigram (đề xuất)','bi|B','#257de0')]
    for ax,(c,n) in zip(axs,(('P','Precision'),('R','Recall'),('F1','F1'))): cot(ax,[a.replace(' – ','\n') for a,_ in nh],[(t,[100*g(k)[c] for _,g in nh],m) for t,k,m in CH],cs=0); ax.set_title(n); ax.set_ylim(0,112); ax.tick_params(axis='x',labelsize=8.5)
    axs[0].set_ylabel('%'); axs[2].legend(fontsize=8,loc='upper right',ncol=1); luu(f,'H10_ablation_chinh_ta','Đóng góp của ngữ cảnh: lỗi mô phỏng và lỗi OCR thật','10_Evidence/dau_vao/ablation_chinh_ta.json. Mô hình chính tả sạch; γ, θ của từng biến thể chọn lại trên tập kiểm định.')
def h11():
    T=[h for h in J('04_Spelling_Correction/theo_kieu_loi.json') if h['chinh_ta']=='sach' and h['ocr']=='nen' and h['phan_nhom']=='kiểu lỗi']; th=['dấu thanh','dấu mũ/móc (có thể kèm thanh)','nhầm chữ cái','thêm ký tự','thiếu ký tự','dính/tách/thừa từ','hoa/thường']; f,ax=plt.subplots(figsize=(8.6,4.2))
    for i,(t,c) in enumerate((('doc_lap','#257de0'),('dev','#f47230'))):
        for y,k in enumerate(th[::-1]):
            h=next((x for x in T if x['tap']==t and x['nhom']==k),None)
            if h: ax.barh(y+(.5-i)*.38,h['ti_le_phat_hien'],.34,color=c,label=TEN[t] if y==0 else None); ax.text(h['ti_le_phat_hien']+1,y+(.5-i)*.38,f"{h['phat_hien']}/{h['so_loi']}",va='center',fontsize=8.5)
    ax.set_yticks(range(len(th)),th[::-1]); ax.set_xlabel('Tỉ lệ lỗi được phát hiện (%) – nhãn: số phát hiện / số lỗi'); ax.set_xlim(0,112); ax.grid(axis='y',visible=False); ax.legend(loc='lower right'); luu(f,'H11_phat_hien_theo_kieu_loi','Bộ soát bắt tốt lỗi dấu thanh, gần như không bắt lỗi dính/tách từ và hoa/thường','04_Spelling_Correction/theo_kieu_loi.json. Đầu ra OCR: mô hình nền. Mô hình chính tả sạch.')
def h12():
    T=J('05_End_to_End/P0_P3.json'); ch=[('P0\nnền','P0',None),('P2 đỏ','P2','chỉ lỗi đỏ'),('P2\nđỏ+cam','P2','đỏ + cam'),('P1\nlần 2','P1',None),('P3 đỏ','P3','chỉ lỗi đỏ'),('P3\nđỏ+cam','P3','đỏ + cam')]; f,axs=plt.subplots(2,2,figsize=(11,6.6))
    for i,t in enumerate(TAP):
        for j,c in enumerate(('CER','WER')):
            ax=axs[i][j]; v=[next(h for h in T if h['tap']==t and h['cau_hinh']==k and (p is None or (h['chinh_sach']==p and h['chinh_ta']=='sach')))[c] for _,k,p in ch]
            ax.bar(range(6),v,.5,color=[MAU['nen'],'#8fbbef','#8fbbef',MAU['lan2'],'#7fdcc9','#7fdcc9']); [ax.annotate(so(b,3),(a,b),xytext=(0,3),textcoords='offset points',ha='center',fontsize=9) for a,b in enumerate(v)]; ax.set_xticks(range(6),[a for a,_,_ in ch],fontsize=9); ax.set_title(f'{TEN[t]} – {c}'); ax.set_ylabel(f'{c} (%)'); ax.grid(axis='x',visible=False)
    luu(f,'H12_P0_P3','Bốn cấu hình P0–P3: tinh chỉnh quyết định, tự sửa chính tả thêm rất ít','05_End_to_End/P0_P3.csv. Mô hình chính tả sạch. Đậm: không hiệu chỉnh; nhạt: có hiệu chỉnh tự động.')
def h13():
    T=J('05_End_to_End/P0_P3.json'); f,axs=plt.subplots(1,2,figsize=(11,4),sharey=True); ch=[('P2','chỉ lỗi đỏ'),('P2','đỏ + cam'),('P3','chỉ lỗi đỏ'),('P3','đỏ + cam')]
    for ax,t in zip(axs,TAP):
        n=[];a=[];b=[]
        for mh,tn in(('sach','sạch'),('trienKhai','triển khai')):
            for c,p in ch: h=next(h for h in T if h['tap']==t and h['cau_hinh']==c and h['chinh_sach']==p and h['chinh_ta']==mh); n.append(f'{c}, {p}\n(mô hình {tn})'); a.append(h['sua_dung']); b.append(h['phat_sinh'])
        y=list(range(8))[::-1]; ax.barh(y,a,.55,color='#257de0',label='Từ sai → đúng'); ax.barh(y,[-x for x in b],.55,color='#f47230',label='Từ đúng → sai'); m=max(a+b)
        for i,u,w in zip(y,a,b): ax.text(u+m*.02,i,u,va='center',fontsize=9); ax.text(-w-m*.02,i,w,va='center',ha='right',fontsize=9)
        ax.set_yticks(y,n,fontsize=8.5); ax.set_xlim(-m*.75,m*1.2); ax.axvline(0,color='#999',lw=1); ax.set_xticks([]); ax.set_title(TEN[t]); ax.grid(False)
    axs[0].legend(loc='lower left',fontsize=8.5,bbox_to_anchor=(-.02,-.16),ncol=2); luu(f,'H13_sua_dung_va_phat_sinh','Số từ được sửa đúng và số từ bị sửa hỏng khi tự động áp dụng gợi ý đầu tiên','05_End_to_End/P0_P3.csv. Mô hình "triển khai" có rò rỉ: một phần corpus của nó chứa văn bản đánh giá.')
def h14():
    T=J('06_Error_Analysis/loai_loi_ky_tu.json'); f,axs=plt.subplots(1,2,figsize=(11.5,4.4))
    for ax,t in zip(axs,TAP):
        H=[h for h in T if h['tap']==t and h['nen']+h['lan2']>3][::-1]
        for i,m in enumerate(('nen','lan2')):
            y=[k+(.5-i)*.38 for k in range(len(H))]; ax.barh(y,[h[m] for h in H],.34,color=MAU[m],label=TEN[m]); [ax.text(h[m]+2,a,h[m],va='center',fontsize=8.5) for h,a in zip(H,y)]
        ax.set_yticks(range(len(H)),[h['loai'] for h in H]); ax.set_title(TEN[t]); ax.set_xlabel('Số lỗi ký tự'); ax.grid(axis='y',visible=False)
    axs[0].legend(loc='lower right'); luu(f,'H14_loai_loi_ky_tu','Loại lỗi ký tự trước và sau tinh chỉnh','06_Error_Analysis/loai_loi_ky_tu.csv (căn chỉnh Levenshtein từng dòng)')
def _co(p): return (G/p).exists()
def h15():
    p='03_VietOCR/nhieu_nhan_tao.json'
    if not _co(p): return
    T=J(p); bo=[('mo','Mờ (σ / chiều cao dòng)'),('hat','Nhiễu hạt (độ lệch chuẩn, thang 255)'),('jpeg','Nén JPEG (chất lượng)'),('phan_giai','Hạ phân giải (chiều cao còn lại, điểm ảnh)')]; bo=[b for b in bo if any(h['loai']==b[0] for h in T)]
    f,axs=plt.subplots(1,len(bo),figsize=(3.1*len(bo)+.6,3.9),squeeze=False)
    for ax,(k,tn) in zip(axs[0],bo):
        muc=[0.]+[h['muc'] for h in T if h['loai']==k and h['mo_hinh']=='nen']
        for m in('nen','lan2'):
            v=[next(h for h in T if h['mo_hinh']==m and h['muc']==u and h['loai']==(k if i else 'khong'))['CER'] for i,u in enumerate(muc)]
            ax.plot(range(len(muc)),v,'-o',color=MAU[m],lw=2,ms=7,mec='white',label=TEN[m])
            for i,y in enumerate(v): ax.annotate(so(y),(i,y),xytext=(0,7 if m=='nen' else -14),textcoords='offset points',ha='center',fontsize=8)
        ax.set_yscale('log'); ax.set_ylim(.04,60); ax.set_yticks([.1,1,10],['0,1','1','10']); ax.minorticks_off(); ax.set_xticks(range(len(muc)),['ảnh gốc']+[so(u,2) if u<1 else f'{u:.0f}' for u in muc[1:]]); ax.set_xlim(-.4,len(muc)-.6); ax.set_title(tn,fontsize=9.5); ax.grid(axis='x',visible=False)
    axs[0][0].set_ylabel('CER (%), thang log'); axs[0][0].legend(fontsize=8.5,loc='upper left')
    luu(f,'H15_nhieu_nhan_tao','Ở mọi kiểu và mức làm xấu ảnh, mô hình tinh chỉnh sai ít hơn mô hình nền từ 4 đến 24 lần','03_VietOCR/nhieu_nhan_tao.csv. Mẫu 600 dòng của tập A (50 dòng mỗi văn bản, hạt giống 2026), ảnh được làm xấu nhân tạo.')
def h16():
    if not _co('03_VietOCR/le_cat_dong.json'): return
    T=J('03_VietOCR/le_cat_dong.json'); f,ax=plt.subplots(figsize=(7.4,4))
    for m in('nen','lan2'):
        H=sorted([h for h in T if h['mo_hinh']==m],key=lambda h:h['le']); ax.plot([h['le'] for h in H],[h['CER'] for h in H],'-o',color=MAU[m],lw=2,ms=7,mec='white',label=TEN[m])
        for h in H: ax.annotate(so(h['CER']),(h['le'],h['CER']),xytext=(0,8),textcoords='offset points',ha='center',fontsize=8.5)
    ax.axvline(.12,color='#999',lw=1,ls='--'); ax.text(.123,ax.get_ylim()[1]*.6,'lề đang dùng (0,12)',fontsize=8.5,color=XAM); ax.set_yscale('log'); ax.set_yticks([.1,1,10],['0,1','1','10']); ax.minorticks_off(); ax.set_ylim(.05,20); ax.set_xlabel('Lề thêm quanh khung chữ (lần chiều cao dòng)'); ax.set_ylabel('CER (%), thang log'); ax.legend()
    luu(f,'H16_le_cat_dong','Không có lề, mô hình nền sai gấp nhiều lần; mô hình tinh chỉnh chịu được hơn','03_VietOCR/le_cat_dong.csv. Mẫu 600 dòng của tập A. Chỉ để phân tích độ nhạy, không dùng để chọn lề.')
def h17():
    if not _co('03_VietOCR/so_sanh_engine.json'): return
    T=J('03_VietOCR/so_sanh_engine.json'); N={'tesseract':'Tesseract 5 (vie)','easyocr':'EasyOCR (vi)','greedy_nen':'VietOCR nền','greedy_lan2':'VietOCR lần 2'}; f,axs=plt.subplots(1,3,figsize=(11.5,3)); H=T[::-1]
    for ax,(c,n) in zip(axs,(('CER','CER (%) – thấp hơn là tốt'),('WER','WER (%) – thấp hơn là tốt'),('EM','Dòng đúng nguyên vẹn (%)'))):
        ax.barh(range(len(H)),[h[c] for h in H],.5,color=[{'greedy_nen':MAU['nen'],'greedy_lan2':MAU['lan2']}.get(h['cau_hinh'],'#b5b5b5') for h in H]); m=max(h[c] for h in H)
        for i,h in enumerate(H): ax.text(h[c]+m*.02,i,so(h[c],1 if c=='EM' else 2),va='center',fontsize=9)
        ax.set_yticks(range(len(H)),[N[h['cau_hinh']] for h in H] if c=='CER' else ['']*len(H)); ax.set_title(n,fontsize=10); ax.set_xlim(0,m*1.2); ax.grid(axis='y',visible=False)
    luu(f,'H17_so_sanh_engine','Cùng 1.814 ảnh dòng của tập A, bốn bộ nhận dạng','03_VietOCR/so_sanh_engine.csv. Chỉ tầng nhận dạng dòng. Nhãn được lọc bằng VietOCR nền nên phép so nghiêng về phía VietOCR.')
def h18():
    p='05_End_to_End/tu_sua_theo_do_nhieu.json'
    if not _co(p): return
    T=[h for h in J(p) if h['chinh_sach']=='đỏ + cam']; f,ax=plt.subplots(figsize=(7.6,4.4)); X=[h['tu_sai_ban_dau'] for h in T]
    ax.scatter(X,[h['sua_dung'] for h in T],s=56,color='#257de0',edgecolor='white',label='Từ sai → đúng'); ax.scatter(X,[h['phat_sinh'] for h in T],s=56,color='#f47230',edgecolor='white',marker='D',label='Từ đúng → sai'); ax.set_xscale('log'); t=[t for t in(30,100,300,1000,3000) if t<=max(X)*1.3]; ax.set_xticks(t,[f'{v:,}'.replace(',','.') for v in t]); ax.minorticks_off(); ax.set_xlabel('Số từ OCR đọc sai trong 600 dòng (thang log)'); ax.set_ylabel('Số từ thay đổi sau tự sửa'); ax.legend()
    luu(f,'H18_tu_sua_theo_do_nhieu','Số từ bị sửa hỏng gần như cố định, số từ sửa đúng tăng theo số lỗi của OCR','05_End_to_End/tu_sua_theo_do_nhieu.csv. Mỗi cặp điểm là một mô hình OCR ở một mức làm xấu ảnh. Mô hình chính tả sạch, sửa cả đỏ và cam.')
def h19():
    D=G/'10_Evidence/chay_lai/anh_vi_du'; f,axs=plt.subplots(2,1,figsize=(9,4.6))
    for ax,(a,t) in zip(axs,(('khung_A08_tr1.png','A08 trang 1: một dòng "Số: … /2026/TT-BGDĐT  Hà Nội, ngày … tháng … năm 2026" bị tách thành 5 khung'),('khung_A05_tr5.png','A05 trang 5: số trang "5" không được tìm thấy; nhiều khung cắt sát hoặc cắt mất dấu phía trên'))): ax.imshow(plt.imread(D/a)); ax.set_title(t,fontsize=9.5); ax.axis('off')
    luu(f,'H19_vi_du_loi_tim_khung','Ví dụ lỗi ở tầng tìm khung chữ (khung cam: đầu ra PaddleOCR)','tập độc lập A, quét lại bằng dịch vụ OCR của hệ thống')
def h20():
    D=G/'10_Evidence/chay_lai/anh_vi_du'; B=J('06_Error_Analysis/vi_du_dien_hinh.json'); B=[b for b in B if b['hinh']]; f,axs=plt.subplots(len(B),1,figsize=(11.5,1.02*len(B)))
    for ax,b in zip(axs,B):
        im=plt.imread(D/b['hinh']); h,w=im.shape[:2]; ax.imshow(im,extent=(0,w/h,0,1),aspect='equal'); ax.set_xlim(0,37); ax.set_ylim(-1.75,1.55); ax.axis('off'); ax.set_anchor('W')
        ax.text(0,1.12,b['ma']+'. '+b['loai'],fontsize=8.5,fontweight='bold',va='bottom'); ax.text(0,-.12,'Đọc: '+b['du_doan'],fontsize=7.6,va='top'); ax.text(0,-.92,'Sau sửa: '+b['sau_sua'],fontsize=7.6,va='top',color=XAM)
    luu(f,'H20_vi_du_loi_dong','Ví dụ lỗi trên ảnh dòng thật, gồm cả trường hợp bộ chính tả làm sai thêm','06_Error_Analysis/vi_du_dien_hinh.csv. Mô hình lần 2, tập A.')
O,CT='VietOCR nền, lần 1, lần 2','Chính tả sạch'
MT={ # ma: (phien ban mo hinh, y nghia, vi tri de xuat)
'H01':('Không dùng mô hình','Tập phát triển lộ chữ nhiều (74,3% dòng phủ hoàn toàn); tập A chỉ ở mức trùng tự nhiên của văn phong hành chính.','Phần dữ liệu'),
'H02':(O,'Trên chữ chưa từng thấy, CER vẫn giảm 72%: mô hình không chỉ thuộc lòng câu chữ.','Phần tổng quát hoá'),
'H03':(O,'Tinh chỉnh giảm lỗi trên cả hai tập; lần 2 hơn lần 1 trên A nhưng không hơn trên tập phát triển.','Hình chính, phần kết quả OCR'),
'H04':('VietOCR nền, lần 2','Cải thiện ở mọi văn bản, không do một văn bản kéo.','Phần kết quả OCR'),
'H05':(O,'Tinh chỉnh kém đi ở dòng dưới 20 ký tự. Mức nhiễu thật mỗi mức một văn bản nên chỉ để mô tả.','Phần phân tích lỗi'),
'H06':('VietOCR lần 2','Mất mát giảm nhanh trong 2.000 bước đầu rồi đi ngang; không thấy dấu hiệu quá khớp trên tập theo dõi, nhưng tập này cùng nguồn với tập huấn luyện.','Phần huấn luyện'),
'H07':('Mô hình ngôn ngữ bigram','Một từ ngữ cảnh làm độ hỗn loạn giảm 11 lần.','Phần phương pháp chính tả'),
'H08':('Mô hình ngôn ngữ bigram','F1 đổi ít quanh điểm chọn nên kết quả không nhạy với γ, θ.','Phụ lục'),
'H09':(CT,'Đánh đổi precision và recall theo θ; precision trên lỗi thật thấp hơn trên lỗi mô phỏng.','Phụ lục'),
'H10':(CT,'Bigram là thành phần có đóng góp lớn nhất khi OCR còn nhiều lỗi.','Hình chính, phần chính tả'),
'H11':(CT+'; OCR nền','Bộ soát mạnh ở dấu thanh, không xử lý dính/tách từ và hoa/thường.','Phần phân tích lỗi'),
'H12':('VietOCR nền, lần 2; '+CT.lower(),'Tinh chỉnh tạo phần lớn cải thiện; tự sửa chính tả thêm ít và có thể làm xấu CER.','Hình chính, phần cả chuỗi'),
'H13':('VietOCR nền, lần 2; chính tả sạch và triển khai','Sửa được nhiều thì cũng sửa nhầm nhiều. Mô hình triển khai trông tốt hơn do rò rỉ.','Phần cả chuỗi'),
'H14':('VietOCR nền, lần 2','Tinh chỉnh gần như xoá lỗi thừa, thiếu ký tự và hoa/thường trên tập A; lỗi dấu thanh trên tập phát triển không giảm.','Phần phân tích lỗi'),
'H15':('VietOCR nền, lần 2','Mô hình tinh chỉnh chịu ảnh xấu tốt hơn. Một phần vì tăng cường dữ liệu có phép mờ và nén JPEG.','Phần kết quả OCR'),
'H16':('VietOCR nền, lần 2','Tiền xử lý cũng quan trọng như mô hình: bỏ lề làm CER tăng nhiều lần.','Phần ablation tiền xử lý'),
'H17':('Tesseract 5, EasyOCR, VietOCR nền, lần 2','Định vị mức của VietOCR so với công cụ phổ biến.','Phần so với công cụ khác'),
'H18':('VietOCR nền, lần 2; '+CT.lower(),'Giải thích vì sao tự sửa có lợi khi OCR kém và có hại khi OCR đã tốt.','Hình chính, phần thảo luận'),
'H19':('PaddleOCR DB','Lỗi trước khi VietOCR kịp đọc: bỏ sót, tách dòng, cắt dấu.','Phần hạn chế'),
'H20':('VietOCR lần 2; '+CT.lower(),'Cho người đọc thấy lỗi thật trên ảnh, gồm cả trường hợp bộ soát làm sai.','Hình chính, phần phân tích lỗi')}
if __name__=='__main__':
    for k,v in list(globals().items()):
        if re.fullmatch(r'h\d+',k): v()
    DS=[{**d,'phien_ban_mo_hinh':MT[d['tep'][:3]][0],'y_nghia':MT[d['tep'][:3]][1],'vi_tri_de_xuat':MT[d['tep'][:3]][2]} for d in DS]
    ghi('08_Figures/danh_muc_hinh',DS)
    (G/'08_Figures/README.md').write_text('# Danh mục hình\n\nMỗi hình có bản PNG (200 dpi, đưa vào Word) và SVG (phóng to không vỡ). Tên trục, đơn vị và nguồn nằm trong hình.\n\n| Hình | Tên | Phiên bản mô hình | Ý nghĩa | Vị trí đề xuất |\n|---|---|---|---|---|\n'+''.join(f"| [{d['tep'][:3]}]({d['tep']}.png) | {d['tieu_de']} | {d['phien_ban_mo_hinh']} | {d['y_nghia']} | {d['vi_tri_de_xuat']} |\n" for d in DS),encoding='utf-8')
