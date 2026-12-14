// Đánh giá + tinh chỉnh bộ soát chính tả OCR trên CHÍNH mã chạy trong trình duyệt.
//
//   python training/chinh_ta/huan_luyen_chinh_ta.py   # học mô hình, sinh val/test có nhãn
//   node scripts/danh-gia-chinh-ta.mjs                 # chọn γ, θ trên val; đo trên test
//
// - Quét lưới γ (trọng số mô hình lỗi) × θ (ngưỡng báo "sai ngữ cảnh") trên VAL, chọn
//   cặp cho F1 cao nhất, GHI ĐÈ vào public/models/chinh-ta-vi.json.
// - Đo trên TEST (văn bản chưa từng thấy lúc học lẫn lúc chọn tham số): precision,
//   recall, F1 phát hiện; độ đúng gợi ý top-1/top-3; số báo nhầm trên 1.000 từ.
// - So sánh ba cấu hình (ablation) để thấy công của từng tầng.
// - Chạy thử trên 7 công văn OCR thật trong services/ocr-service/tests/fixtures.
import { build } from "esbuild";
import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";

const OUT = "tests/.build";
await mkdir(OUT, { recursive: true });
for (const ten of ["kiemTraChinhTa", "moHinhChinhTa", "amTietTiengViet"]) {
  await build({ entryPoints: [`src/app/services/${ten}.ts`], outfile: `${OUT}/${ten}.mjs`,
    bundle: true, format: "esm", platform: "neutral", logLevel: "warning" });
}
const { kiemTraVanBan } = await import(`../${OUT}/kiemTraChinhTa.mjs`);
const { MoHinhChinhTa } = await import(`../${OUT}/moHinhChinhTa.mjs`);
const { khoaAmTiet } = await import(`../${OUT}/amTietTiengViet.mjs`);

const DUONG_MO_HINH = "public/models/chinh-ta-vi.json";
const DU_LIEU = "training/chinh_ta/du_lieu";
const tho = JSON.parse(await readFile(DUONG_MO_HINH, "utf8"));
const docJsonl = async p => (await readFile(p, "utf8")).split("\n").filter(Boolean).map(l => JSON.parse(l));
const val = await docJsonl(`${DU_LIEU}/val_loi_ocr.jsonl`);
const test = await docJsonl(`${DU_LIEU}/test_loi_ocr.jsonl`);

const giao = (a, b) => a.batDau < b[1] && b[0] < a.ketThuc;

function danhGia(tap, mh, tuyChon = {}, chiNguCanh = false) {
  let soDu = 0, duDung = 0, soVang = 0, vangBat = 0, top1 = 0, top3 = 0, soTu = 0;
  const theoLoai = {}, theoMuc = { loi: [0, 0], nghi: [0, 0] };
  for (const mau of tap) {
    soTu += (mau.nhieu.match(/[\p{L}\p{M}]+/gu) || []).length;
    let du = kiemTraVanBan(mau.nhieu, mh, tuyChon);
    if (chiNguCanh) du = du.filter(d => d.loai === "ngu_canh");
    soDu += du.length;
    for (const d of du) {
      const dung = mau.loi.some(g => giao(d, g));
      duDung += dung;
      theoMuc[d.mucDo][0]++; theoMuc[d.mucDo][1] += dung;
    }
    for (const g of mau.loi) {
      if (chiNguCanh && !g[4]) continue;
      soVang++;
      const k = `${g[3]}${g[4] ? "+tuThat" : ""}`;
      theoLoai[k] ??= [0, 0];
      theoLoai[k][0]++;
      const d = du.find(x => giao(x, g));
      if (!d) continue;
      vangBat++; theoLoai[k][1]++;
      const dich = khoaAmTiet(g[2]);
      if (d.goiY[0] && khoaAmTiet(d.goiY[0]) === dich) top1++;
      if (d.goiY.some(s => khoaAmTiet(s) === dich)) top3++;
    }
  }
  const P = soDu ? duDung / soDu : 0, R = soVang ? vangBat / soVang : 0;
  return {
    precision: +P.toFixed(4), recall: +R.toFixed(4), f1: +(P + R ? 2 * P * R / (P + R) : 0).toFixed(4),
    soLoiThat: soVang, soBao: soDu, baoNhamTren1000Tu: +((soDu - duDung) / soTu * 1000).toFixed(2),
    goiYTop1: +(vangBat ? top1 / vangBat : 0).toFixed(4), goiYTop3: +(vangBat ? top3 / vangBat : 0).toFixed(4),
    recallTheoLoai: Object.fromEntries(Object.entries(theoLoai).map(([k, [n, b]]) => [k, `${b}/${n} = ${(b / n * 100).toFixed(1)}%`])),
    precisionTheoMuc: Object.fromEntries(Object.entries(theoMuc).map(([k, [n, d]]) => [k, `${d}/${n} = ${n ? (d / n * 100).toFixed(1) : "–"}%`])),
  };
}

const mh = new MoHinhChinhTa(tho);
console.log(`Mô hình: ${mh.soTu} âm tiết · λ=${mh.ts.lambda}`);

// ---- 1. Quét lưới γ × θ trên val — chỉ tầng ngữ cảnh phụ thuộc hai tham số này
const t0 = performance.now();
const luoi = [];
const valNho = val.slice(0, 1500);
for (const gamma of [0.5, 1, 2, 3, 4]) {
  for (const theta of [0, 1, 2, 3, 4, 5, 6, 8]) {
    mh.ts.gamma = gamma; mh.ts.theta = theta;
    const kq = danhGia(valNho, mh, {}, true);
    luoi.push({ gamma, theta, ...kq });
  }
}
// Chọn theo F1 của tầng ngữ cảnh, nhưng buộc precision ≥ 0,5: báo "nghi" sai quá nửa
// thì văn thư sẽ thôi nhìn màu cam.
const hopLe = luoi.filter(x => x.precision >= 0.5);
const tot = (hopLe.length ? hopLe : luoi).reduce((a, b) => (b.f1 > a.f1 ? b : a));
console.log(`Quét lưới ${luoi.length} điểm trên ${valNho.length} câu val (${((performance.now() - t0) / 1000).toFixed(1)}s)`);
console.log("  γ    θ   P(ngữ cảnh)  R(từ thật)  F1");
for (const x of luoi.filter(x => x.gamma === tot.gamma || x.theta === tot.theta)) {
  console.log(`  ${String(x.gamma).padEnd(4)} ${String(x.theta).padEnd(3)} ${x.precision.toFixed(3).padStart(8)}  ${x.recall.toFixed(3).padStart(10)}  ${x.f1.toFixed(3)}`);
}
console.log(`→ Chọn γ=${tot.gamma}, θ=${tot.theta} (F1=${tot.f1}, P=${tot.precision}, R=${tot.recall})`);
mh.ts.gamma = tot.gamma; mh.ts.theta = tot.theta;
tho.sieuThamSo.gamma = tot.gamma; tho.sieuThamSo.theta = tot.theta;

// ---- 2. Đo trên test + ablation
const cauHinh = {
  "A. Chỉ từ điển + luật âm tiết": { nguCanh: false },
  "B. A + ngữ cảnh bigram (đầy đủ)": { nguCanh: true },
};
const ketQuaTest = {};
for (const [ten, tc] of Object.entries(cauHinh)) {
  ketQuaTest[ten] = danhGia(test, mh, tc);
  const k = ketQuaTest[ten];
  console.log(`\n[TEST] ${ten}\n  P=${k.precision} R=${k.recall} F1=${k.f1} · gợi ý đúng top-1 ${k.goiYTop1}, top-3 ${k.goiYTop3} · báo nhầm ${k.baoNhamTren1000Tu}/1000 từ`);
  console.log("  recall theo loại lỗi:", k.recallTheoLoai);
  console.log("  precision theo mức:", k.precisionTheoMuc);
}
// Câu sạch: bao nhiêu báo nhầm khi văn bản KHÔNG có lỗi nào
const sach = test.map(m => ({ nhieu: m.dung, loi: [] }));
const kqSach = danhGia(sach, mh, {});
console.log(`\n[TEST sạch] báo nhầm ${kqSach.baoNhamTren1000Tu}/1000 từ (${kqSach.soBao} chỗ trên ${sach.length} câu)`);

// ---- 3. OCR thật — không có nhãn từng từ, in ra để soi bằng mắt
const FIX = "services/ocr-service/tests/fixtures";
const ocrThat = [];
for (const tep of (await readdir(FIX)).filter(f => f.endsWith(".json"))) {
  const j = JSON.parse(await readFile(`${FIX}/${tep}`, "utf8"));
  const dong = (j.boxes || []).map(b => b.text);
  const loi = kiemTraVanBan(dong.join("\n"), mh);
  ocrThat.push({ tep, soDong: dong.length, loi: loi.map(l => ({ tu: l.tu, loai: l.loai, mucDo: l.mucDo, goiY: l.goiY })) });
  console.log(`\n[OCR thật] ${tep}: ${dong.length} dòng → ${loi.length} chỗ`);
  for (const l of loi.slice(0, 12)) console.log(`   ${l.mucDo === "loi" ? "ĐỎ " : "CAM"} ${l.tu.padEnd(14)} ${l.loai.padEnd(14)} → ${l.goiY.join(", ")}`);
}

tho.danhGia = { chonThamSoTrenVal: { gamma: tot.gamma, theta: tot.theta, luoi }, test: ketQuaTest, testSach: kqSach };
await writeFile(DUONG_MO_HINH, JSON.stringify(tho));
await writeFile("training/chinh_ta/ket_qua_danh_gia.json", JSON.stringify({
  sieuThamSo: tho.sieuThamSo, danhGiaHuanLuyen: tho.danhGiaHuanLuyen, ...tho.danhGia, ocrThat }, null, 2));
console.log(`\nĐã ghi γ, θ vào ${DUONG_MO_HINH} và kết quả vào training/chinh_ta/ket_qua_danh_gia.json`);
