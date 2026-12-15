// Đo bộ soát chính tả trên đầu ra OCR thật có nhãn mức dòng.
import { readFile, writeFile } from "node:fs/promises";
const [,, REPO, HOSO, THU] = process.argv;
const u = p => "file:///" + p;
const { kiemTraVanBan } = await import(u(`${REPO}/tests/.build/kiemTraChinhTa.mjs`));
const { MoHinhChinhTa } = await import(u(`${REPO}/tests/.build/moHinhChinhTa.mjs`));
const { khoaAmTiet } = await import(u(`${REPO}/tests/.build/amTietTiengViet.mjs`));
const doc = async p => JSON.parse(await readFile(p, "utf8"));
const MH = { sach: await doc(`${THU}/mo_hinh_sach.json`) };
const nfc = s => s.normalize("NFC");
function canChinh(a, b) { // a = đúng, b = OCR; trả map vị trí b -> a và khoảng cách
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, (_, i) => { const r = new Int32Array(m + 1); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  const toA = new Int32Array(m + 1); let i = n, j = m; toA[m] = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)) { i--; j--; toA[j] = i; }
    else if (i > 0 && d[i][j] === d[i-1][j] + 1) { i--; if (j < m) toA[j] = Math.min(toA[j], i); else toA[m] = Math.min(toA[m], n); }
    else { j--; toA[j] = i; }
  }
  return { kc: d[n][m], toA };
}
const CHU = /[\p{L}\p{M}]+/gu, laChu = c => c !== undefined && /[\p{L}\p{M}]/u.test(c);
function tuSai(a, b) { // các cụm chữ cái của b bị sai so với a (mở rộng hết từ của a)
  const { toA, kc } = canChinh(a, b), ra = []; let soTu = 0;
  for (const m of b.matchAll(CHU)) {
    soTu++;
    const t = m.index, e = t + m[0].length; let x = toA[t], y = e < b.length ? toA[e] : a.length;
    if (toA[e-1] + 1 < y && !laChu(a[toA[e-1]+1])) y = toA[e-1] + 1;
    while (x > 0 && laChu(a[x-1]) && laChu(a[x])) x--;
    while (y < a.length && laChu(a[y]) && laChu(a[y-1])) y++;
    const dung = a.slice(x, y).trim();
    if (dung === m[0]) continue;
    const loai = dung.toLowerCase() === m[0].toLowerCase() ? "hoaThuong" : khoaAmTiet(dung) && khoaAmTiet(dung) === khoaAmTiet(m[0]) ? "viTriDau"
      : !/^[\p{L}\p{M}]+$/u.test(dung) ? "ghepTachThua" : "chinhTa";
    ra.push({ t, e, ocr: m[0], dung, loai });
  }
  return { ra, soTu, kc };
}
const out = {};
for (const tap of ["doc_lap", "dev"]) for (const ocr of ["nen", "lan2"]) {
  const dong = (await doc(`${HOSO}/${tap}_${ocr}.json`)).dong;
  for (const [tenMH, tho] of Object.entries(MH)) for (const th of [3]) { const nguCanh = true;
    const mh = new MoHinhChinhTa(tho); mh.ts.theta = th;
    let bao = 0, baoDung = 0, sai = 0, bat = 0, top1 = 0, top3 = 0, soTu = 0, kc0 = 0, kcDo = 0, kcHet = 0, kcNguoi = 0, kt = 0;
    const loai = {}, muc = { loi: [0,0], nghi: [0,0] }, vd = { bat: [], sot: [], nham: {} }, dongE = [0,0];
    let batTong = 0, saiTong = 0, thatSai = 0, thatBat = 0;
    const VB = {};
    for (const r of dong) { const q = r.anh.split('_')[0]; const z = [sai, bat, bao, baoDung]; const zz = VB[q] ??= [0,0,0,0];
      const a = nfc(r.nhan), b = nfc(r.doc), g = tuSai(a, b), ds = kiemTraVanBan(b, mh, { nguCanh });
      soTu += g.soTu; kt += a.length; kc0 += g.kc; bao += ds.length;
      const cham = (d, w) => d.batDau < w.e && w.t < d.ketThuc;
      for (const d of ds) { const ok = g.ra.some(w => cham(d, w) && w.loai !== "hoaThuong"); baoDung += ok; muc[d.mucDo][0]++; muc[d.mucDo][1] += ok;
        if (!ok) { const k = d.tu + (d.mucDo === "loi" ? "*" : ""); vd.nham[k] = (vd.nham[k] || 0) + 1; } }
      for (const w of g.ra) {
        loai[w.loai] ??= [0,0]; loai[w.loai][0]++;
        const d = ds.find(x => cham(x, w)); if (d) loai[w.loai][1]++;
        if (w.loai !== "chinhTa") continue;
        sai++; const that = mh.tra(w.ocr) >= 0; if (that) thatSai++;
        if (!d) { vd.sot.push(`${w.dung}→${w.ocr}`); continue; }
        bat++; if (that) thatBat++; vd.bat.push(`${w.dung}→${w.ocr} (${d.goiY.join("/")})`);
        const k = khoaAmTiet(w.dung); if (d.goiY[0] && khoaAmTiet(d.goiY[0]) === k) top1++; if (d.goiY.some(s => khoaAmTiet(s) === k)) top3++;
      }
      const sua = (loc, dich) => { let s = b; for (const d of [...ds].sort((x, y) => y.batDau - x.batDau)) if (loc(d) && d.goiY[0]) s = s.slice(0, d.batDau) + d.goiY[0] + s.slice(d.ketThuc); return canChinh(a, s).kc; };
      kcDo += sua(d => d.mucDo === "loi"); kcHet += sua(() => true);
      { let s = b; for (const d of [...ds].sort((x, y) => y.batDau - x.batDau)) { const w = g.ra.find(w => cham(d, w) && w.loai === "chinhTa"); if (!w) continue; const q = d.goiY.find(s => khoaAmTiet(s) === khoaAmTiet(w.dung)); if (q) s = s.slice(0, d.batDau) + q + s.slice(d.ketThuc); } kcNguoi += canChinh(a, s).kc; }
      [sai, bat, bao, baoDung].forEach((x, i) => zz[i] += x - z[i]);
    }
    const P = baoDung / bao, R = bat / sai;
    out[`${tap}|${ocr}|${tenMH}|${th}`] = { soTu, soDong: dong.length, sai, bat, bao, baoDung, P, R, F1: 2*P*R/(P+R), nham1000: (bao-baoDung)/soTu*1000, top1: top1/bat, top3: top3/bat, muc, loai, thatSai, thatBat,
      cer0: kc0/kt*100, cerDo: kcDo/kt*100, cerHet: kcHet/kt*100, cerNguoi: kcNguoi/kt*100, kcNguoi, kc0, kcDo, kcHet,
      VB, vdBat: vd.bat.slice(0, 40), vdSot: vd.sot.slice(0, 60), vdNham: Object.entries(vd.nham).sort((x,y)=>y[1]-x[1]).slice(0, 40).map(x=>x.join(":")) };
  }
}
await writeFile(`${THU}/kq_vb.json`, JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) console.log(k, `tu=${v.soTu} sai=${v.sai} (that ${v.thatBat}/${v.thatSai}) bao=${v.bao} P=${v.P.toFixed(3)} R=${v.R.toFixed(3)} F1=${v.F1.toFixed(3)} nham/1000=${v.nham1000.toFixed(2)} top1=${v.top1.toFixed(3)} top3=${v.top3.toFixed(3)} do=${v.muc.loi} cam=${v.muc.nghi} CER ${v.cer0.toFixed(3)} do->${v.cerDo.toFixed(3)} het->${v.cerHet.toFixed(3)} nguoi->${v.cerNguoi.toFixed(3)}`, JSON.stringify(v.loai));
