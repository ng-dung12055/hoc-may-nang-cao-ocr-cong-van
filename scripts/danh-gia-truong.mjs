// Đo trích xuất trường metadata (số ký hiệu, ngày ban hành, cơ quan ban hành, trích
// yếu) trên tập kiểm tra độc lập: Precision, Recall, F1 từng trường, kèm khoảng tin cậy.
//
// Chạy ĐÚNG đường của hệ thống: kết quả OCR từng trang (dịch vụ PaddleOCR + VietOCR,
// trọng số lần 2, beam search, ảnh dựng ở 144 dpi như pdf.js scale 2) đưa vào
// gopKetQuaTrang() — cùng hàm serverOcrService.ts gọi — rồi so với nhãn IN TRÊN văn bản
// (training/tap_doc_lap/nhan_truong.json).
//
//     node scripts/build-test-bundles.mjs
//     node scripts/danh-gia-truong.mjs              # chỉ văn bản đã quét đủ mọi trang
//     node scripts/danh-gia-truong.mjs --so-bo      # tạm tính khi mới quét xong trang 1
//
// ĐỊNH NGHĨA, chốt trước khi chạy trên tập này (một văn bản, một trường):
//   có nhãn  — văn bản thật sự mang trường đó (C37 để trống ngày trên bản in: không có)
//   có đoán  — hệ thống điền giá trị khác rỗng
//   TP       — có đoán, có nhãn, khớp sau chuẩn hoá
//   FP       — có đoán nhưng sai, hoặc đoán khi văn bản không có trường đó
//   FN       — có nhãn nhưng hệ thống để trống hoặc điền sai
//   Precision = TP / (TP + FP)   — điền ra thì đúng bao nhiêu phần
//   Recall    = TP / (TP + FN)   — trong số trường có thật, lấy đúng bao nhiêu
// Điền SAI bị tính hai lần (FP lẫn FN), để trống chỉ mất Recall. Đúng ý thiết kế của
// ocrFieldExtractor.ts: "trống an toàn hơn sai" — Precision là con số của lời hứa đó.
//
// CHUẨN HOÁ khi so, áp NHƯ NHAU cho nhãn và dự đoán: NFC; chữ Kirin trông như Latin về
// Latin (cổng văn bản có "NĐ-СР" với С, Р Kirin); ngoặc kép, gạch nối về một dạng; gộp
// khoảng trắng; bỏ khoảng trắng quanh "-" và "/"; bỏ dấu câu cuối; không phân biệt
// hoa thường. Số ký hiệu bỏ mọi khoảng trắng. Ngày so theo (ngày, tháng, năm). Trích
// yếu bỏ tiền tố "V/v" hoặc "Về việc" — đó là dấu hiệu thể thức, ocrFieldExtractor cũng bỏ.
// Không nới hơn thế: một chữ số sai trong số ký hiệu là sai.
import { readFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gopKetQuaTrang } from "../tests/.build/gopKetQuaOcr.mjs";

const SO_BO = process.argv.includes("--so-bo");
const DANH_MUC = "training/tap_doc_lap/danh_muc.json";
const NHAN = "training/tap_doc_lap/nhan_truong.json";
const QUET = "data/OCR_doc_lap/quet_truong";
const RA = SO_BO ? "training/tap_doc_lap/ket_qua_truong_so_bo.json" : "training/tap_doc_lap/ket_qua_truong.json";
const LAN_BOOTSTRAP = 10000;

const KIRIN = { А: "A", В: "B", С: "C", Е: "E", Н: "H", К: "K", М: "M", О: "O", Р: "P", Т: "T", Х: "X",
  а: "a", с: "c", е: "e", о: "o", р: "p", х: "x", у: "y" };

function chung(s) {
  return (s || "")
    .normalize("NFC")
    .replace(/[АВСЕНКМОРТХасеорху]/g, (c) => KIRIN[c])
    .replace(/[“”„‟«»]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[‐‑–—−]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/\s*([-/])\s*/g, "$1")
    .trim()
    .replace(/[\s.,;:]+$/, "")
    .toLocaleLowerCase("vi");
}

const CHUAN = {
  soKyHieu: (s) => chung(s).replace(/^s[ốô]\s*[:.]?\s*/, "").replace(/\s+/g, ""),
  ngayBanHanh: (s) => {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || "");
    return m ? `${+m[1]}/${+m[2]}/${m[3]}` : "";
  },
  coQuanBanHanh: chung,
  trichYeu: (s) => chung(s).replace(/^(v\/v|về việc)[:.\s]*/, ""),
  loaiVanBan: chung,
};

// Trường của hệ thống (OcrExtractedFields) ứng với trường nhãn
const TRUONG = [
  ["soKyHieu", "docNo"],
  ["ngayBanHanh", "issueDate"],
  ["coQuanBanHanh", "from"],
  ["trichYeu", "subject"],
  ["loaiVanBan", "type"], // phụ: người phản biện không hỏi, nhưng hệ thống có bóc
];

function levenshtein(a, b) {
  let truoc = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nay = [i];
    for (let j = 1; j <= b.length; j++) {
      nay.push(Math.min(truoc[j] + 1, nay[j - 1] + 1, truoc[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)));
    }
    truoc = nay;
  }
  return truoc[b.length];
}

/** Khoảng Wilson 95% cho tỉ lệ k/n — đúng hơn khoảng chuẩn khi n nhỏ hoặc tỉ lệ gần 0, 1. */
function wilson(k, n) {
  if (!n) return null;
  const z = 1.96, p = k / n, m = 1 + (z * z) / n;
  const tam = (p + (z * z) / (2 * n)) / m;
  const bien = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / m;
  return [+(Math.max(0, tam - bien)).toFixed(4), +(Math.min(1, tam + bien)).toFixed(4)];
}

function f1Tu(tp, fp, fn) {
  const p = tp + fp ? tp / (tp + fp) : 0;
  const r = tp + fn ? tp / (tp + fn) : 0;
  return p + r ? (2 * p * r) / (p + r) : 0;
}

/** Bộ sinh số giả ngẫu nhiên có hạt giống, để khoảng tin cậy bootstrap tái lập được. */
function mulberry32(hat) {
  return () => {
    hat |= 0; hat = (hat + 0x6d2b79f5) | 0;
    let t = Math.imul(hat ^ (hat >>> 15), 1 | hat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tổng hợp một trường trên một tập văn bản. `dong` là kết quả từng văn bản của trường đó. */
function tongHop(dong) {
  const tp = dong.filter((d) => d.ketQua === "TP").length;
  const fp = dong.filter((d) => d.coDoan && d.ketQua !== "TP").length;
  const fn = dong.filter((d) => d.coNhan && d.ketQua !== "TP").length;
  const coNhan = dong.filter((d) => d.coNhan).length;
  const boTrong = dong.filter((d) => d.coNhan && !d.coDoan).length;
  // Bootstrap theo VĂN BẢN: lấy lại mẫu văn bản có hoàn lại, tính lại F1
  const ngauNhien = mulberry32(20260927);
  const mau = [];
  for (let l = 0; l < LAN_BOOTSTRAP && dong.length; l++) {
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < dong.length; i++) {
      const d = dong[Math.floor(ngauNhien() * dong.length)];
      if (d.ketQua === "TP") a++;
      if (d.coDoan && d.ketQua !== "TP") b++;
      if (d.coNhan && d.ketQua !== "TP") c++;
    }
    mau.push(f1Tu(a, b, c));
  }
  mau.sort((x, y) => x - y);
  const gan = dong.filter((d) => d.coNhan && d.coDoan && d.giongKyTu >= 0.9).length;
  return {
    soVanBan: dong.length, coNhan, coDoan: tp + fp, TP: tp, FP: fp, FN: fn,
    precision: tp + fp ? +(tp / (tp + fp)).toFixed(4) : null,
    recall: coNhan ? +(tp / (tp + fn)).toFixed(4) : null,
    f1: +f1Tu(tp, fp, fn).toFixed(4),
    ci95Precision: wilson(tp, tp + fp),
    ci95Recall: wilson(tp, tp + fn),
    ci95F1: mau.length ? [+mau[Math.floor(0.025 * mau.length)].toFixed(4), +mau[Math.floor(0.975 * mau.length)].toFixed(4)] : null,
    tiLeBoTrong: coNhan ? +(boTrong / coNhan).toFixed(4) : null,
    // Tham khảo: khớp gần đúng (lệch <= 10% ký tự) — cho thấy phần sai chỉ vài ký tự
    tiLeGanDung: coNhan ? +(gan / coNhan).toFixed(4) : null,
  };
}

function soKhop(tenNhan, giaTriNhan, giaTriDoan) {
  const a = giaTriNhan ? CHUAN[tenNhan](giaTriNhan) : "";
  const b = giaTriDoan ? CHUAN[tenNhan](giaTriDoan) : "";
  const khop = !!a && !!b && a === b;
  return {
    nhan: giaTriNhan, doan: giaTriDoan, coNhan: !!a, coDoan: !!b,
    ketQua: khop ? "TP" : b ? (a ? "SAI" : "THUA") : a ? "BO_TRONG" : "KHONG_CO",
    giongKyTu: a && b ? +(1 - levenshtein(a, b) / Math.max(a.length, 1)).toFixed(4) : 0,
  };
}

const danhMuc = JSON.parse(readFileSync(DANH_MUC, "utf-8"));
const nhan = new Map(JSON.parse(readFileSync(NHAN, "utf-8")).vanBan.map((v) => [v.ma, v]));

const chiTiet = [];
let chuaDu = 0;
for (const v of danhMuc.vanBan) {
  const thuMuc = join(QUET, v.ma);
  const tep = existsSync(thuMuc) ? readdirSync(thuMuc).filter((t) => /^trang_\d+\.json$/.test(t)).sort() : [];
  const du = tep.length === v.pdf.soTrang;
  if (!du && !(SO_BO && tep.includes("trang_0001.json"))) { chuaDu++; continue; }
  // Tạm tính: chỉ lấy dải trang liên tục từ trang 1 — ghép trang 1 với trang 5 là dựng
  // ra một văn bản không có thật.
  const lien = [];
  for (let i = 1; i <= v.pdf.soTrang && tep.includes(`trang_${String(i).padStart(4, "0")}.json`); i++) {
    lien.push(`trang_${String(i).padStart(4, "0")}.json`);
  }
  const trang = lien.map((t) => {
    const kq = JSON.parse(readFileSync(join(thuMuc, t), "utf-8"));
    return { text: kq.text ?? "", layout: kq.layout, confidence: kq.confidence ?? undefined };
  });
  const truong = gopKetQuaTrang(trang).fields;
  // Chẩn đoán, KHÔNG phải hành vi triển khai: nếu chỉ đưa trang 1 vào thì trường ra sao.
  // Cần vì gopKetQuaTrang lấy trường từ trang ĐẦU TIÊN có bố cục đủ — có khi là trang phụ
  // lục — và dò "V/v|Về việc" trên toàn văn, nên trang sau có thể ghi đè trang 1.
  const truongTrang1 = gopKetQuaTrang(trang.slice(0, 1)).fields;
  const gt = nhan.get(v.ma);
  const moiTruong = {};
  const moiTruongTrang1 = {};
  for (const [tenNhan, tenHeThong] of TRUONG) {
    const giaTriNhan = gt[tenNhan] ?? null;
    const doanTrang1 = (truongTrang1[tenHeThong] || "").trim() || null;
    moiTruongTrang1[tenNhan] = soKhop(tenNhan, giaTriNhan, doanTrang1);
    const giaTriDoan = (truong[tenHeThong] || "").trim() || null;
    moiTruong[tenNhan] = { ...soKhop(tenNhan, giaTriNhan, giaTriDoan), doanTrang1 };
  }
  chiTiet.push({ ma: v.ma, nhom: v.nhom, loaiVanBan: v.loaiVanBan, soTrangDung: trang.length,
                 soTrang: v.pdf.soTrang, dieuKien: gt.dieuKien, truong: moiTruong, truongTrang1: moiTruongTrang1 });
}

// ---- Nguyên nhân lỗi: CHỈ để giải thích, không đổi cách tính P/R/F1.
// Luật rút ra từ việc soi từng ca sai ở lượt tạm tính (chỉ trang 1), viết ra đây để đếm
// được trên toàn tập thay vì kể vài ví dụ. Xét theo thứ tự, ca nào khớp luật trước thì
// thuộc nhóm đó.
const TEM_KY_SO = /(ng[ưu][ờo]i\s*k[ýy]|th[ờo]i\s*gian\s*k[ýyửứ]|c[ơo]\s*quan\s*(ph[áa]t\s*h[àa]nh)?\s*:|email|chinhphu\.vn|k[ýy]\s*b[ởo]i)/i;
function nguyenNhan(ten, f, dieuKien) {
  if (f.ketQua === "TP" || f.ketQua === "KHONG_CO") return null;
  // Trang 1 cho giá trị khác (thường là đúng hoặc để trống), các trang sau ghi đè lên
  if ((f.doanTrang1 || null) !== (f.doan || null)) return "trangSauGhiDe";
  if (f.doan && TEM_KY_SO.test(f.doan)) return "temKySo";   // tem chữ ký số / dòng "Cơ quan phát hành" của cổng
  if (f.nhan && f.doan && CHUAN[ten](f.nhan).startsWith(CHUAN[ten](f.doan))) {
    return "catCut";                                         // đúng phần đầu, thiếu phần sau ("357/TB-")
  }
  if (ten === "trichYeu") {
    if (!f.doan) return /^(v\/v|về việc)/i.test(chung(f.nhan)) ? "boTrong" : "khongDangVv";
    if (f.giongKyTu >= 0.9) return "saiVaiKyTu";
  }
  if (ten === "soKyHieu" && dieuKien.includes("soVietTay")) return "vietTay";
  if (ten === "ngayBanHanh" && dieuKien.includes("ngayVietTay")) return "vietTay";
  if (f.ketQua === "THUA") return "doanKhiKhongCo";
  if (dieuKien.includes("dauDenDeChu")) return "dauDen";
  if (f.giongKyTu >= 0.9) return "saiVaiKyTu";
  return f.doan ? "khac" : "boTrong";
}

function bang(locVanBan, khoa = "truong") {
  const ra = {};
  for (const [ten] of TRUONG) ra[ten] = tongHop(chiTiet.filter(locVanBan).map((c) => c[khoa][ten]));
  // Gộp vi mô 4 trường chính người phản biện hỏi
  const bon = chiTiet.filter(locVanBan).flatMap((c) => TRUONG.slice(0, 4).map(([t]) => c[khoa][t]));
  ra.gop4Truong = tongHop(bon);
  return ra;
}

const nhomLoai = [...new Set(chiTiet.map((c) => c.loaiVanBan))];
const ketQua = {
  moTa: "Trích xuất trường trên tập kiểm tra độc lập — gopKetQuaTrang() trên kết quả OCR cấu hình triển khai",
  soBo: SO_BO,
  cauHinh: { dichVu: "PaddleOCR DB + VietOCR vgg_transformer, trọng số lần 2 (sha256 f5b445e4...), beam search",
             anh: "pdf dựng ở 144 dpi (tương đương pdf.js scale 2)", batDau: "mọi trang của văn bản" },
  soVanBanDaDo: chiTiet.length, soVanBanChuaQuetDu: chuaDu,
  chinh_A_B: bang((c) => c.nhom === "A" || c.nhom === "B"),
  tatCa: bang(() => true),
  chanDoan_chiTrang1: {
    ghiChu: "KHÔNG phải hành vi triển khai — chỉ để đo phần sai do các trang sau ghi đè",
    chinh_A_B: bang((c) => c.nhom === "A" || c.nhom === "B", "truongTrang1"),
    tatCa: bang(() => true, "truongTrang1"),
  },
  theoNhom: Object.fromEntries(["A", "B", "C"].map((n) => [n, bang((c) => c.nhom === n)])),
  theoLoai: Object.fromEntries(nhomLoai.map((l) => [l, bang((c) => c.loaiVanBan === l)])),
  nguyenNhanLoi: Object.fromEntries(TRUONG.slice(0, 4).map(([ten]) => {
    const dem = {};
    for (const c of chiTiet) {
      const n = nguyenNhan(ten, c.truong[ten], c.dieuKien);
      if (n) dem[n] = (dem[n] || 0) + 1;
    }
    return [ten, dem];
  })),
  theoDieuKien: {
    soKyHieu_vietTay: tongHop(chiTiet.filter((c) => c.dieuKien.includes("soVietTay")).map((c) => c.truong.soKyHieu)),
    soKyHieu_in: tongHop(chiTiet.filter((c) => !c.dieuKien.includes("soVietTay")).map((c) => c.truong.soKyHieu)),
    ngay_vietTay: tongHop(chiTiet.filter((c) => c.dieuKien.includes("ngayVietTay")).map((c) => c.truong.ngayBanHanh)),
    ngay_in: tongHop(chiTiet.filter((c) => !c.dieuKien.includes("ngayVietTay")).map((c) => c.truong.ngayBanHanh)),
  },
  chiTiet,
};
writeFileSync(RA, JSON.stringify(ketQua, null, 2));

// ---- In bảng
const pct = (x) => (x === null ? "   –  " : `${(x * 100).toFixed(1).padStart(5)}%`);
const ci = (c) => (c ? `[${(c[0] * 100).toFixed(0)}–${(c[1] * 100).toFixed(0)}]` : "");
function inBang(tieuDe, b) {
  console.log(`\n${tieuDe}`);
  console.log(`${"trường".padEnd(15)} ${"n".padStart(3)} ${"TP".padStart(3)} ${"FP".padStart(3)} ${"FN".padStart(3)}  ${"P".padStart(6)} ${"".padEnd(9)} ${"R".padStart(6)} ${"".padEnd(9)} ${"F1".padStart(6)} ${"".padEnd(9)} trống`);
  for (const [ten, t] of Object.entries(b)) {
    console.log(`${ten.padEnd(15)} ${String(t.soVanBan).padStart(3)} ${String(t.TP).padStart(3)} ${String(t.FP).padStart(3)} ${String(t.FN).padStart(3)}  ${pct(t.precision)} ${ci(t.ci95Precision).padEnd(9)} ${pct(t.recall)} ${ci(t.ci95Recall).padEnd(9)} ${pct(t.f1)} ${ci(t.ci95F1).padEnd(9)} ${pct(t.tiLeBoTrong)}`);
  }
}
console.log(`${SO_BO ? "TẠM TÍNH (có văn bản chưa quét đủ trang)" : "KẾT QUẢ"} — ${chiTiet.length} văn bản · chưa quét đủ: ${chuaDu}`);
inBang("TẬP ĐỘC LẬP CHÍNH (nhóm A + B)", ketQua.chinh_A_B);
inBang("MỌI VĂN BẢN (A + B + C)", ketQua.tatCa);
inBang("CHẨN ĐOÁN — nếu chỉ đưa TRANG 1 vào (không phải hành vi triển khai), mọi văn bản", ketQua.chanDoan_chiTrang1.tatCa);
for (const [l, b] of Object.entries(ketQua.theoLoai)) inBang(`Loại: ${l}`, b);
inBang("Theo điều kiện", ketQua.theoDieuKien);
console.log("\nNguyên nhân lỗi (mọi văn bản):");
for (const [ten, dem] of Object.entries(ketQua.nguyenNhanLoi)) {
  console.log(`  ${ten.padEnd(15)} ${Object.entries(dem).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
}
console.log(`\n-> ${RA}`);
