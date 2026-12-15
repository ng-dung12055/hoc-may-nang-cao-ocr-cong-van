"""4.7 - Vi du dien hinh: anh, nhan, du doan, sau sua lay tu du lieu; nguyen nhan do nguoi soi anh ghi."""
from chung import *
X=json.load(open(G/'05_End_to_End/van_ban_sau_sua.json',encoding='utf-8'));R={t:{r['anh']:r for r in nap_gop(t)} for t in TAP};Z={t:{z['anh']:z for z in X[f'{t}|lan2|sach']['dong']} for t in TAP}
C={x['anh']:x['doc'] for x in json.load(open(VAO.parent/'chay_lai/kq/cat_doan_lan2.json',encoding='utf-8'))['dong']}
V=[('V1','Ngoài bảng ký tự','Nhận dạng (bảng ký tự)','doc_lap','A01_0001_010','Dấu ” không có trong 229 ký tự của mô hình','Thêm “ ” – vào bảng ký tự rồi huấn luyện lại lớp ra'),
('V2','Sai dấu thanh, chính tả sửa được','Nhận dạng','doc_lap','A02_0001_025','Dấu hỏi nhỏ, sau khi co ảnh về cao 32 còn vài điểm ảnh','Tăng chiều cao ảnh vào; giữ bộ soát chính tả'),
('V3','Sinh thừa ở cuối dòng','Nhận dạng (bộ giải mã tự hồi quy)','doc_lap','A03_0002_027','Bộ giải mã viết tiếp theo thói quen câu chữ, không có nét mực tương ứng','Phạt độ dài, kiểm vùng chú ý cuối dòng'),
('V4','Vết bẩn đọc thành dấu','Ảnh đầu vào','doc_lap','A02_0005_008','Hạt bẩn nằm giữa hai từ được đọc thành dấu gạch','Lọc hạt nhỏ trước khi nhận dạng; thêm hạt bẩn vào tăng cường dữ liệu'),
('V5','Nhãn sai, mô hình đọc đúng','Nhãn chuẩn','doc_lap','A04_0005_000','Thuật toán gán nhãn cắt mất "g)" ở đầu dòng','Người thứ hai soát lại các dòng lệch'),
('V6','Mã hiệu lạ','Domain shift','doc_lap','A07_0003_019','Chuỗi ngoặc vuông và mã viết tắt hiếm gặp trong huấn luyện','Sinh thêm ảnh tổng hợp chứa mã hiệu'),
('V7','Sửa nhầm thuật ngữ (OCR đọc đúng)','Mô hình ngôn ngữ / overcorrection','doc_lap','A01_0001_031','"Amôni" không phải âm tiết tiếng Việt nên bị báo đỏ và thay bằng "Môi"','Danh sách thuật ngữ; không tự sửa, để người duyệt'),
('V8','Sửa sai từ này thành từ sai khác','Mô hình ngôn ngữ','doc_lap','A05_0004_029','"cố phần" bị sửa thành "có phần": mô hình chấm điểm "có" cao hơn "cổ" ở vị trí này','Dùng bigram hai phía hoặc mô hình ngữ cảnh dài hơn'),
('V9','Cắt dòng dài thành mảnh','Segmentation','cat','A04_0004_009','Mảnh cuối ngắn làm bộ giải mã viết thêm một từ','Không cắt với mô hình tinh chỉnh, hoặc huấn luyện thêm mảnh ngắn'),
('V10','Ô bảng ngắn, bản quét nhiễu','Domain shift','dev','9-2023-TTBLDTBXH_0008_020','Ảnh rất ngắn, ít ngữ cảnh; tập huấn luyện ít ô bảng','Thêm ảnh ô bảng vào huấn luyện'),
('V11','Từ có thật nhưng sai nghĩa, chính tả sửa được','Nhận dạng','dev','9-2023-TTBLDTBXH_0007_014','Dấu huyền đọc thành dấu hỏi trên bản quét nhiễu; lần 2 lặp lỗi này nhiều hơn mô hình nền (75 so với 31 lần)','Bổ sung bản quét nhiễu vào huấn luyện'),
('V12','Sai mà bộ soát không báo','Mô hình ngôn ngữ (OOV, số)','dev','9-2023-TTBLDTBXH_0008_061','"117" là số hợp lệ nên không có căn cứ để báo','Đối chiếu thứ tự mục; để người kiểm')]
L=[]
for ma,loai,tang,t,a,nn,kp in V:
    a+='.jpg'; r=R['doc_lap' if t=='cat' else t][a]; d=nfc(C[a]) if t=='cat' else r['lan2']; s='(chưa chạy bộ soát trên đầu ra này)' if t=='cat' else nfc(Z[t][a]['moi'])
    L.append(dict(ma=ma,loai=loai,tang_gay_loi=tang,anh=a,hinh=a if (VAO.parent/'chay_lai/anh_vi_du'/a).exists() else '',nhan=r['nhan'],du_doan_nen=r['nen'],du_doan=d,sau_sua=s,loi_truoc=kc(r['nhan'],d),loi_sau=None if t=='cat' else kc(r['nhan'],s),nguyen_nhan=nn,cach_khac_phuc=kp))
ghi('06_Error_Analysis/vi_du_dien_hinh',L)
for l in L: print(l['ma'],l['loai'],l['loi_truoc'],l['loi_sau'],'\n  N',l['nhan'],'\n  D',l['du_doan'],'\n  S',l['sau_sua'])
