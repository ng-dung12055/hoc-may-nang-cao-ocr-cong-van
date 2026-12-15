// 4.5 TN3 - Phat hien/goi y theo KIEU LOI tren loi OCR that. Dung lai ham can chinh tuSai() cua ban danh gia cu.
import {readFile,writeFile} from "node:fs/promises"; import {fileURLToPath} from "node:url"; import path from "node:path";
const M=path.dirname(fileURLToPath(import.meta.url)), V=path.join(M,"../dau_vao");
const {kiemTraVanBan}=await import("./bundle_tu_ma_TypeScript/kiemTraChinhTa.mjs"),{MoHinhChinhTa}=await import("./bundle_tu_ma_TypeScript/moHinhChinhTa.mjs"),{khoaAmTiet}=await import("./bundle_tu_ma_TypeScript/amTietTiengViet.mjs");
const src=await readFile(path.join(M,"lich_su_danh_gia_that.mjs"),"utf8"); const than=src.slice(src.indexOf("function canChinh"),src.indexOf("const out = {}"));
const {tuSai}=new Function("khoaAmTiet",than+";return {tuSai}")(khoaAmTiet);
const doc=async f=>JSON.parse(await readFile(path.join(V,f),"utf8"));
const TH=/[̣̀́̃̉]/g, MU=/[̛̂̆]/g, n=s=>s.toLowerCase().normalize("NFD").replace(/đ/g,"d̵");
const boTh=s=>n(s).replace(TH,""), boHet=s=>boTh(s).replace(MU,"").replace(/̵/g,"");
function kieu(w){const a=w.dung,b=w.ocr; if(w.loai==="hoaThuong")return "hoa/thường"; if(w.loai==="viTriDau")return "vị trí dấu"; if(w.loai==="ghepTachThua")return "dính/tách/thừa từ";
  if(boTh(a)===boTh(b))return "dấu thanh"; if(boHet(a)===boHet(b))return "dấu mũ/móc (có thể kèm thanh)"; const x=boHet(a),y=boHet(b); return y.length>x.length?"thêm ký tự":y.length<x.length?"thiếu ký tự":"nhầm chữ cái";}
const hang=[],vd=[];
for(const [mh,f] of [["sach","chinh_ta_sach.json"],["trienKhai","chinh_ta_trien_khai.json"]]){const m=new MoHinhChinhTa(await doc(f));
 for(const tap of ["doc_lap","dev"]) for(const o of ["nen","lan2"]){const D=(await doc(`${tap}_${o}.json`)).dong,C={};
  const them=(nh,k,v)=>{const c=(C[nh+"|"+k]??={loi:0,bat:0,do:0,top1:0,top3:0}); for(const q in v)c[q]+=v[q];};
  for(const r of D){const a=r.nhan.normalize("NFC"),b=r.doc.normalize("NFC"); if(a===b)continue; const g=tuSai(a,b),ds=kiemTraVanBan(b,m,{});
   for(const w of g.ra){const d=ds.find(d=>d.batDau<w.e&&w.t<d.ketThuc),k=khoaAmTiet(w.dung); const v={loi:1,bat:+!!d,do:+(d?.mucDo==="loi"),top1:+!!(d&&k&&d.goiY[0]&&khoaAmTiet(d.goiY[0])===k),top3:+!!(d&&k&&d.goiY.some(s=>khoaAmTiet(s)===k))};
    them("kiểu lỗi",kieu(w),v); if(w.loai==="chinhTa"){ them("từ sau lỗi",m.tra(w.ocr)>=0?"có trong từ điển (lỗi từ thật)":"không có trong từ điển",v); if(m.tra(w.dung)<0)them("từ đúng","từ đúng nằm ngoài từ điển",v); const i=a.indexOf(w.dung); if(i>0&&/^\p{Lu}\p{Ll}/u.test(w.dung)&&!/[.:;]\s*$/.test(a.slice(0,i)))them("từ đúng","viết hoa giữa câu (tên riêng/cơ quan)",v);}
    if(mh==="sach")vd.push({tap,ocr:o,anh:r.anh,dung:w.dung,doc:w.ocr,kieu:kieu(w),canh_bao:d?d.loai+"/"+d.mucDo:"bỏ sót",goi_y:d?d.goiY.join(" / "):""});}}
  for(const [k,c] of Object.entries(C)){const [nh,ten]=k.split("|"); hang.push({chinh_ta:mh,tap,ocr:o,phan_nhom:nh,nhom:ten,so_loi:c.loi,phat_hien:c.bat,ti_le_phat_hien:100*c.bat/c.loi,bao_do:c.do,top1_dung:c.top1,top3_dung:c.top3});}}}
hang.sort((a,b)=>(a.chinh_ta+a.tap+a.ocr+a.phan_nhom).localeCompare(b.chinh_ta+b.tap+b.ocr+b.phan_nhom)||b.so_loi-a.so_loi);
await writeFile(path.join(M,"../../04_Spelling_Correction/theo_kieu_loi.json"),JSON.stringify(hang,null,1)); await writeFile(path.join(M,"../../04_Spelling_Correction/vi_du_loi_that.json"),JSON.stringify(vd,null,1));
for(const h of hang)if(h.chinh_ta==="sach")console.log(Object.values(h).map(x=>typeof x==="number"?+x.toFixed(1):x).join(" | "));
