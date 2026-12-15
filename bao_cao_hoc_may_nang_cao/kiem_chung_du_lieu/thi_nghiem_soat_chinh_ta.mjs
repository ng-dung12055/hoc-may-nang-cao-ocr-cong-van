import {readFile,writeFile} from "node:fs/promises";
const [,,S,R,CT]=process.argv; const u=p=>"file:///"+encodeURI(p);
const {kiemTraVanBan}=await import(u(S+"/b/kiemTraChinhTa.mjs")); const {MoHinhChinhTa}=await import(u(S+"/b/moHinhChinhTa.mjs")); const {khoaAmTiet}=await import(u(S+"/b/amTietTiengViet.mjs"));
const doc=async p=>JSON.parse(await readFile(p,"utf8")); const nfc=s=>s.normalize("NFC");
const src=await readFile(CT+"/danh_gia_that.mjs","utf8");
const body=src.slice(src.indexOf("function canChinh"),src.indexOf("const out = {}"));
const {canChinh,tuSai}=new Function("khoaAmTiet",body+";return {canChinh,tuSai}")(khoaAmTiet);
const sach=await doc(CT+"/mo_hinh_sach.json"), tk=await doc(R+"/public/models/chinh-ta-vi.json");
const U=await doc(S+"/units.json"); const jl=async f=>(await readFile(f,"utf8")).split("\n").filter(Boolean).map(l=>JSON.parse(l));
const val=await jl(R+"/training/chinh_ta/du_lieu/val_loi_ocr.jsonl"), test=await jl(R+"/training/chinh_ta/du_lieu/test_loi_ocr.jsonl");
function mk(tho,kind){const m=new MoHinhChinhTa(tho); if(kind==="uni"){m.ts.lambda=0; m.demBigram=()=>1;} if(kind==="unicost"){m.ts.chiPhiMu=1;m.ts.chiPhiNet=1;m.ts.chiPhiThanh=1;} return m;}
const giao=(a,b)=>a.batDau<b[1]&&b[0]<a.ketThuc;
function sim(tap,mh,opt,ctx=false,units=null){const C={};let s=[0,0,0,0,0];tap.forEach((m,i)=>{let d=kiemTraVanBan(m.nhieu,mh,opt); if(ctx)d=d.filter(x=>x.loai==="ngu_canh"); const g=ctx?m.loi.filter(x=>x[4]):m.loi; const z=[g.length,g.filter(x=>d.some(y=>giao(y,x))).length,d.length,d.filter(x=>m.loi.some(y=>giao(x,y))).length,(m.nhieu.match(/[\p{L}\p{M}]+/gu)||[]).length]; z.forEach((v,j)=>s[j]+=v); if(units){const k=units[i];(C[k]??=[0,0,0,0,0]);z.forEach((v,j)=>C[k][j]+=v);}});return {s,C};}
const prf=([g,b,a,t,n])=>{const P=a?t/a:0,Rr=g?b/g:0;return {P:+P.toFixed(4),R:+Rr.toFixed(4),F1:+(P+Rr?2*P*Rr/(P+Rr):0).toFixed(4),err:g,hit:b,alerts:a,tp:t,fp1000:+((a-t)/n*1000).toFixed(2)};};
const tune={}; const out={sim:{},real:{},tune};
for(const [mn,tho] of [["sach",sach],["trienKhai",tk]]) for(const kind of ["bi","uni","unicost"]){
  const m=mk(tho,kind); let best=null;
  for(const g of [.5,1,2,3,4,6,8]) for(const t of [0,1,2,3,4,5,6,8]){ if(kind==="bi"&&!(g===4&&t===3))continue; m.ts.gamma=g;m.ts.theta=t; const r=prf(sim(val.slice(0,1500),m,{},true).s); if((r.P>=.5||!best)&&(!best||r.F1>best.F1||best.P<.5)) best={g,t,...r}; }
  tune[mn+"|"+kind]=best; m.ts.gamma=best.g;m.ts.theta=best.t; console.log("tune",mn,kind,JSON.stringify(best));
  for(const [cf,opt] of [["A",{nguCanh:false}],["B",{}]]){ if(cf==="A"&&kind!=="bi")continue;
    const r=sim(test,m,opt,false,U.test); out.sim[`${mn}|${kind}|${cf}`]={...prf(r.s),C:r.C}; console.log("SIM",mn,kind,cf,JSON.stringify(prf(r.s)));
    for(const tap of ["doc_lap","dev"]) for(const ocr of ["nen","lan2"]){ const dong=(await doc(`${S}/h2/ho-so-thuc-nghiem-lan-2/08-ocr-chi-tiet-tung-dong/${tap}_${ocr}.json`)).dong;
      const C={};let s=[0,0,0,0,0],strict=0,kc0=0,kcR=0,kcAll=0,okTok=0,hurt=0,fix=0,hurtRed=0,fixRed=0; const types={};
      for(const r0 of dong){const a=nfc(r0.nhan),b=nfc(r0.doc),g=tuSai(a,b),ds=kiemTraVanBan(b,m,opt); const cham=(d,w)=>d.batDau<w.e&&w.t<d.ketThuc; const gg=g.ra.filter(w=>w.loai==="chinhTa");
        const z=[gg.length,gg.filter(w=>ds.some(d=>cham(d,w))).length,ds.length,ds.filter(d=>g.ra.some(w=>cham(d,w)&&w.loai!=="hoaThuong")).length,g.soTu]; z.forEach((v,j)=>s[j]+=v); strict+=ds.filter(d=>gg.some(w=>cham(d,w))).length;
        const k=r0.anh.split("_")[0];(C[k]??=[0,0,0,0,0]);z.forEach((v,j)=>C[k][j]+=v);
        gg.forEach(w=>{const q=w.dung.toLowerCase()+">"+w.ocr.toLowerCase();(types[q]??=[0,0]);types[q][0]++;types[q][1]+=ds.some(d=>cham(d,w));});
        kc0+=g.kc; const sua=f=>{let x=b;for(const d of [...ds].sort((p,q)=>q.batDau-p.batDau))if(f(d)&&d.goiY[0])x=x.slice(0,d.batDau)+d.goiY[0]+x.slice(d.ketThuc);return canChinh(a,x).kc;}; kcR+=sua(d=>d.mucDo==="loi");kcAll+=sua(()=>true);
        for(const d of ds){ if(!d.goiY[0])continue; const w=g.ra.find(w=>cham(d,w)); const red=d.mucDo==="loi"; if(!w){ if(d.goiY[0]!==d.tu){hurt++; if(red)hurtRed++;} } else if(khoaAmTiet(d.goiY[0])===khoaAmTiet(w.dung)){fix++; if(red)fixRed++;} }
      }
      out.real[`${tap}|${ocr}|${mn}|${kind}|${cf}`]={...prf(s),strictP:+(strict/s[2]).toFixed(4),tok:s[4],kc0,kcR,kcAll,hurt,fix,hurtRed,fixRed,types,C}; const {types:_,C:__,...show}=out.real[`${tap}|${ocr}|${mn}|${kind}|${cf}`]; console.log("REAL",tap,ocr,mn,kind,cf,JSON.stringify(show)," loaiLoi=",Object.keys(types).length); }
  }}
await writeFile(S+"/exp.json",JSON.stringify(out));
