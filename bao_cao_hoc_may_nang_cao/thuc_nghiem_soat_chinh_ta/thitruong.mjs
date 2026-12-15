import { readFile } from "node:fs/promises"; const R="file:///D:/NCKH/Project2(OCR+CKS)/he_thong_quan_ly_cong_van_di_va_den-main/";
const { kiemTraVanBan } = await import(R+"tests/.build/kiemTraChinhTa.mjs"); const { MoHinhChinhTa } = await import(R+"tests/.build/moHinhChinhTa.mjs");
const mh=new MoHinhChinhTa(JSON.parse(await readFile("mo_hinh_sach.json","utf8")));
const d=JSON.parse(await readFile("../hoso/ho-so-thuc-nghiem-lan-2/08-ocr-chi-tiet-tung-dong/dev_lan2.json","utf8")).dong;
let n=0,b=0,top=0; for(const r of d){ const a=(r.nhan.match(/trường/g)||[]).length, c=[...r.doc.matchAll(/trưởng/g)]; if(!a) continue; const ds=kiemTraVanBan(r.doc,mh); for(const m of c){ n++; const x=ds.find(x=>x.batDau<=m.index&&m.index<x.ketThuc); if(x){b++; if(x.goiY[0]==="trường")top++;} } }
console.log(n,b,top, kiemTraVanBan("Loại thông dụng trên thị trưởng",mh));
