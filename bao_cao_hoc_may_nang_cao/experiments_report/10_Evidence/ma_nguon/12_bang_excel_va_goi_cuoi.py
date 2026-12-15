"""Gom cac bang chinh vao 09_Tables/bang_chinh.xlsx; chep cau hinh vao 00_Protocol, hinh chinh vao 11_Final_Report."""
from chung import *
import shutil,openpyxl
from openpyxl.styles import Font,PatternFill,Alignment
J=lambda p:json.load(open(G/p,encoding='utf-8')); wb=openpyxl.Workbook(); wb.remove(wb.active)
B=[('B1 Ba mô hình','Nhận dạng dòng: mô hình nền và hai lần tinh chỉnh','03_VietOCR/so_sanh_mo_hinh'),('B2 Hiệu ghép cặp','Chênh lệch giữa hai mô hình, KTC 95%','07_Statistical_Analysis/hieu_ghep_cap'),('B3 Theo mức trùng','CER theo phần chữ trùng với huấn luyện','02_Data_Leakage/cer_theo_nhom_trung_lap'),('B4 Lề cắt ảnh','Ảnh hưởng của lề, A-600','03_VietOCR/le_cat_dong'),('B5 Giải mã','Tham lam và beam search, A-600','03_VietOCR/giai_ma'),('B6 Cắt đoạn','Cắt và không cắt dòng dài, tập A','03_VietOCR/cat_doan'),('B7 Nhiễu','Ảnh bị làm xấu, A-600','03_VietOCR/nhieu_nhan_tao'),('B8 Công cụ khác','Cùng 1.814 ảnh dòng','03_VietOCR/so_sanh_engine'),('B9 P0–P3','Cả chuỗi OCR và tự sửa chính tả','05_End_to_End/P0_P3'),('B10 Hiệu P0–P3','Chênh lệch giữa các cấu hình','07_Statistical_Analysis/hieu_P0_P3'),('B11 Tự sửa theo nhiễu','Khi nào tự sửa có lợi','05_End_to_End/tu_sua_theo_do_nhieu'),('B12 Chính tả theo lỗi','Phát hiện theo kiểu lỗi','04_Spelling_Correction/theo_kieu_loi'),('B13 Loại lỗi ký tự','Trước và sau tinh chỉnh','06_Error_Analysis/loai_loi_ky_tu'),('B14 Nguyên nhân lỗi','54 dòng lần 2 còn sai (chờ người xác nhận)','06_Error_Analysis/nguyen_nhan_lan2'),('B15 Ví dụ','Ví dụ điển hình','06_Error_Analysis/vi_du_dien_hinh')]
X=J('10_Evidence/dau_vao/ablation_chinh_ta.json')['real']; abl=[dict(tap=TEN[k[0]],ocr=TEN[k[1]],bien_the={'bi|A':'A: luật + từ điển','uni|B':'B1: + unigram','bi|B':'B: + bigram','unicost|B':'B2: bigram, chi phí đều'}['|'.join(k[3:])],tu_sai=v['err'],bat_duoc=v['hit'],canh_bao=v['alerts'],precision=v['P'],recall=v['R'],f1=v['F1'],canh_bao_sai_tren_1000_tu=v['fp1000']) for kk,v in X.items() for k in [kk.split('|')] if k[2]=='sach']
ghi('04_Spelling_Correction/ablation',abl); B.insert(11,('B12a Ablation chính tả','Đóng góp từng thành phần, mô hình sạch','04_Spelling_Correction/ablation'))
for ten,td,p in B:
    H=J(p+'.json'); cot=list(dict.fromkeys(k for h in H for k in h)); w=wb.create_sheet(ten); w.append([td]); w['A1'].font=Font(bold=True,size=13); w.append(['Nguồn: '+p+'.csv']); w['A2'].font=Font(italic=True,color='666666'); w.append([]); w.append(cot)
    for c in w[4]: c.font=Font(bold=True); c.fill=PatternFill('solid',fgColor='E8F0FB'); c.alignment=Alignment(wrap_text=True,vertical='center')
    for h in H: w.append([round(h.get(k),4) if isinstance(h.get(k),float) else h.get(k) for k in cot])
    for i,k in enumerate(cot,1): w.column_dimensions[openpyxl.utils.get_column_letter(i)].width=min(60,max(11,max(len(str(h.get(k,'') if not isinstance(h.get(k),float) else round(h[k],4))) for h in H)+2))
    w.freeze_panes='A5'
(G/'09_Tables').mkdir(exist_ok=True); wb.save(G/'09_Tables/bang_chinh.xlsx')
for a in('cau_hinh.txt','nhat_ky.log'): shutil.copy2(VAO/a,G/'00_Protocol'/a)
F=G/'11_Final_Report'
for h in('H02_CER_theo_nhom_trung_lap','H03_so_sanh_mo_hinh','H10_ablation_chinh_ta','H12_P0_P3','H16_le_cat_dong','H18_tu_sua_theo_do_nhieu','H20_vi_du_loi_dong'): shutil.copy2(G/'08_Figures'/f'{h}.png',F/f'{h}.png')
shutil.copy2(G/'09_Tables/bang_chinh.xlsx',F/'bang_chinh.xlsx')
print('ok',len(B))
