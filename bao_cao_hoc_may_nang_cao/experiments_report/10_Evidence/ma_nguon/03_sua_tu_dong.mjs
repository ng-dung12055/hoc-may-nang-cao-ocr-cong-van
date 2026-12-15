// 4.6 - Ap dung bo soat chinh ta CUA HE THONG (bundle esbuild tu src/app/services/kiemTraChinhTa.ts) len dau ra OCR.
// Khong doc nhan: chi ghi chuoi sau khi sua theo hai chinh sach co dinh truoc. Chay: node 03_sua_tu_dong.mjs
import {readFile,writeFile} from "node:fs/promises"; import {fileURLToPath} from "node:url"; import path from "node:path";
const M=path.dirname(fileURLToPath(import.meta.url)), V=path.join(M,"../dau_vao"), B=n=>import("./bundle_tu_ma_TypeScript/"+n);
const {kiemTraVanBan,apDungSua}=await B("kiemTraChinhTa.mjs"), {MoHinhChinhTa}=await B("moHinhChinhTa.mjs");
const doc=async f=>JSON.parse(await readFile(path.join(V,f),"utf8")); const ra={};
const bo=process.argv[2]?JSON.parse(await readFile(process.argv[2],"utf8")):null;   // {ten:[{anh,doc}]}
const nguon=bo??Object.fromEntries(await Promise.all(["doc_lap","dev"].flatMap(t=>["nen","lan1","lan2"].map(async o=>[`${t}|${o}`,(await doc(`${t}_${o}.json`)).dong]))));
for(const [tenMH,f] of [["sach","chinh_ta_sach.json"],["trienKhai","chinh_ta_trien_khai.json"]]){
  const t0=performance.now(); const mh=new MoHinhChinhTa(await doc(f)); const nap=performance.now()-t0;
  for(const [k,dong] of Object.entries(nguon)){
    for(const r of dong.slice(0,200)) kiemTraVanBan(r.doc.normalize("NFC"),mh,{});      // lam nong JIT
    const t1=performance.now(); const L=dong.map(r=>kiemTraVanBan(r.doc.normalize("NFC"),mh,{})); const ms=performance.now()-t1;
    const sua=(s,ds,f)=>{for(const d of [...ds].sort((a,b)=>b.batDau-a.batDau)) if(f(d)&&d.goiY[0]) s=apDungSua(s,d,d.goiY[0]); return s;};
    ra[`${k}|${tenMH}`]={msMoiDong:ms/dong.length,msNap:nap,dong:dong.map((r,i)=>{const s=r.doc.normalize("NFC");return {anh:r.anh,do:sua(s,L[i],d=>d.mucDo==="loi"),moi:sua(s,L[i],()=>true),canhBao:L[i].map(d=>[d.batDau,d.ketThuc,d.tu,d.loai,d.mucDo,...d.goiY])};})};
    console.log(k,tenMH,"ms/dong",(ms/dong.length).toFixed(3),"canh bao",L.flat().length);
  }}
await writeFile(process.argv[3]??path.join(M,"../../05_End_to_End/van_ban_sau_sua.json"),JSON.stringify(ra));
