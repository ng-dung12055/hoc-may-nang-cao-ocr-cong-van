// Đo lại trên tập mô phỏng: (1) tách câu test trùng train; (2) mở rộng lưới gamma; (3) quét theta trên OCR thật; (4) bootstrap theo câu.
import { readFile, writeFile } from "node:fs/promises";
const [,, REPO, THU] = process.argv; const u = p => "file:///" + p;
const { kiemTraVanBan } = await import(u(`${REPO}/tests/.build/kiemTraChinhTa.mjs`));
const { MoHinhChinhTa } = await import(u(`${REPO}/tests/.build/moHinhChinhTa.mjs`));
const doc = async p => JSON.parse(await readFile(p, "utf8"));
const jl = async p => (await readFile(p, "utf8")).split("\n").filter(Boolean).map(l => JSON.parse(l));
const test = await jl(`${REPO}/training/chinh_ta/du_lieu/test_loi_ocr.jsonl`), val = await jl(`${REPO}/training/chinh_ta/du_lieu/val_loi_ocr.jsonl`);
const trung = await doc(`${THU}/test_trung.json`);
const tk = await doc(`${REPO}/public/models/chinh-ta-vi.json`), sach = await doc(`${THU}/mo_hinh_sach.json`);
const giao = (a, b) => a.batDau < b[1] && b[0] < a.ketThuc;
function dg(tap, mh, tc = {}, chiNC = false) { let du=0,dd=0,v=0,b=0,tu=0, nt=0, nb=0;
  for (const m of tap) { tu += (m.nhieu.match(/[\p{L}\p{M}]+/gu)||[]).length; let ds = kiemTraVanBan(m.nhieu, mh, tc); if (chiNC) ds = ds.filter(x=>x.loai==="ngu_canh"); du+=ds.length; dd+=ds.filter(d=>m.loi.some(g=>giao(d,g))).length;
    for (const g of m.loi) { if (chiNC && !g[4]) continue; v++; const ok = ds.some(d=>giao(d,g)); b+=ok; if (g[4]) { nt++; nb+=ok; } } }
  const P=dd/du,R=b/v; return {cau:tap.length,loi:v,P:+P.toFixed(4),R:+R.toFixed(4),F1:+(2*P*R/(P+R)).toFixed(4),nham:+((du-dd)/tu*1000).toFixed(2),tuThat:`${nb}/${nt}`}; }
const kq = {};
for (const [t, m] of [["trienKhai", tk], ["sach", sach]]) for (const nc of [false, true]) { const mh = new MoHinhChinhTa(m);
  kq[`${t}|${nc?"B":"A"}|tat ca`] = dg(test, mh, {nguCanh:nc}); kq[`${t}|${nc?"B":"A"}|trung`] = dg(test.filter((_,i)=>trung[i]), mh, {nguCanh:nc}); kq[`${t}|${nc?"B":"A"}|khong trung`] = dg(test.filter((_,i)=>!trung[i]), mh, {nguCanh:nc}); }
const mh = new MoHinhChinhTa(tk); kq.luoi = [];
for (const g of [4,5,6,8]) for (const th of [1,2,3,4,5]) { mh.ts.gamma=g; mh.ts.theta=th; kq.luoi.push({g,th,...dg(val.slice(0,1500), mh, {}, true)}); }
for (const [k,v] of Object.entries(kq)) if (k!=="luoi") console.log(k, JSON.stringify(v)); for (const x of kq.luoi) console.log(JSON.stringify(x));
await writeFile(`${THU}/kq_mo_phong.json`, JSON.stringify(kq,null,1));
