// Dựng ảnh trang PDF bằng pdfjs trong TRÌNH DUYỆT THẬT.
//
// Có bài này vì lỗi nó chặn là loại tệ nhất: hỏng IM LẶNG và trông y như OCR kém.
// Công văn quét nén CCITT G4 tải lên, hệ thống báo thành công, độ tin cậy 87%, mà
// toàn văn chỉ có đúng một dòng — dòng con dấu chữ ký số, thứ duy nhất trên trang
// được vẽ bằng vector. Ảnh quét không giải nén được nên trang dựng ra TRẮNG TRƠN,
// nhưng vẫn đủ kích thước, vẫn đúng số trang, và không một dòng lỗi nào.
//
// Nguyên nhân: từ phiên bản 6, pdfjs bỏ bộ giải mã viết bằng JavaScript của ba kiểu
// nén CCITTFax, JBIG2 và JPEG2000, chuyển hết sang WebAssembly nạp lúc chạy qua
// tham số `wasmUrl`. Không khai tham số đó thì ba kiểu ấy chết lặng. CCITT G4 là
// kiểu nén mặc định của máy quét văn phòng ở chế độ đen trắng, tức gần như mọi
// công văn giấy vào hệ thống.
//
// Bài kiểm thử khẳng định HAI chiều, và chiều thứ hai mới là chiều giữ cho nó thật:
//   1. CÓ khai wasmUrl  -> trang phải có mực.
//   2. KHÔNG khai       -> trang phải trắng.
// Thiếu (2) thì một tệp mẫu nén bằng JPEG vẫn qua bài, và bài kiểm thử canh một
// cái chốt đã long từ lúc nào không hay.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(path.join(GOC, "package.json"));
const CONG = 8907;

// Ưu tiên thư mục wasm của bản vừa đóng gói — như vậy bài này kiểm luôn cả việc
// vite.config.ts có thật sự phát tệp ra dist hay không, chứ không chỉ kiểm pdfjs.
const WASM_DIST = path.join(GOC, "dist", "pdfjs-wasm");
const WASM = fs.existsSync(WASM_DIST) ? WASM_DIST : path.join(GOC, "node_modules", "pdfjs-dist", "wasm");

const MAU = [
  // Trang 1 công văn 6696/VPCP-CN — CCITT G4 thật từ máy quét, chính tệp đã lộ lỗi
  { tep: "ccitt-g4.pdf", nen: "CCITTFaxDecode" },
  { tep: "jpeg2000.pdf", nen: "JPXDecode" },
];
const NGUONG_CO_MUC = 1.0; // phần trăm điểm ảnh tối
const NGUONG_TRANG = 0.5;

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`);
};

function timTrinhDuyet(chromium) {
  // CI cài chromium của playwright; máy lập trình viên thường chỉ có Chrome/Edge hệ thống
  try {
    if (fs.existsSync(chromium.executablePath())) return undefined;
  } catch {
    /* playwright chưa tải trình duyệt nào — thử trình duyệt hệ thống */
  }
  return [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(p => fs.existsSync(p));
}

const KIEU = { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".pdf": "application/pdf", ".html": "text/html" };

const TRANG_KIEM = `<!doctype html><meta charset="utf-8">
<script type="module">
import * as pdfjsLib from "/pdf.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
window.doMuc = async function (ten, khaiWasm) {
  const data = await (await fetch("/mau/" + ten)).arrayBuffer();
  const tuyChon = { data };
  if (khaiWasm) tuyChon.wasmUrl = new URL("pdfjs-wasm/", document.baseURI).href;
  const pdf = await pdfjsLib.getDocument(tuyChon).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let toi = 0;
  for (let p = 0; p < d.length; p += 4) if (d[p + 3] !== 0 && d[p] < 128) toi++;
  return +(toi / (d.length / 4) * 100).toFixed(2);
};
window.sanSang = true;
</script>`;

const may = createServer((req, res) => {
  const duongDan = (req.url || "/").split("?")[0];
  if (duongDan === "/") {
    res.setHeader("Content-Type", "text/html");
    return res.end(TRANG_KIEM);
  }
  let tep;
  if (duongDan.startsWith("/mau/")) tep = path.join(GOC, "tests", "fixtures", "pdf", path.basename(duongDan));
  else if (duongDan.startsWith("/pdfjs-wasm/")) tep = path.join(WASM, path.basename(duongDan));
  else tep = path.join(GOC, "node_modules", "pdfjs-dist", "build", path.basename(duongDan));
  if (!fs.existsSync(tep)) {
    res.statusCode = 404;
    return res.end("khong co");
  }
  res.setHeader("Content-Type", KIEU[path.extname(tep)] || "application/octet-stream");
  fs.createReadStream(tep).pipe(res);
});

await new Promise(ok => may.listen(CONG, "127.0.0.1", ok));

const { chromium } = require("playwright-core");
const duongDanTrinhDuyet = timTrinhDuyet(chromium);
let browser;
try {
  browser = await chromium.launch(duongDanTrinhDuyet ? { executablePath: duongDanTrinhDuyet } : {});
} catch (e) {
  may.close();
  // Trên CI thì thiếu trình duyệt là lỗi thật: quy trình có bước cài chromium, hụt
  // bước đó mà lặng lẽ bỏ qua thì bài kiểm thử coi như không tồn tại.
  const loi = `Không mở được trình duyệt: ${e.message}`;
  if (process.env.CI) {
    console.error(`FAIL: ${loi}`);
    process.exit(1);
  }
  console.log(`BỎ QUA (máy này chưa có trình duyệt): ${loi}`);
  console.log("      Cài bằng: npx playwright-core install chromium");
  process.exit(0);
}

console.log(`Thư mục wasm dùng để kiểm: ${path.relative(GOC, WASM)}`);
const trang = await browser.newPage();
await trang.goto(`http://127.0.0.1:${CONG}/`);
await trang.waitForFunction(() => window.sanSang);

// Kiểm năng lực trình duyệt TRƯỚC, vì thiếu là mọi khẳng định phía sau đều vô nghĩa.
//
// pdfjs 6 dùng bộ hàm Uint8Array <-> hex/base64 của chuẩn mới, có từ Chrome 140.
// Thiếu thì `getDocument` ném "hashOriginal.toHex is not a function" và KHÔNG MỞ
// NỔI PDF NÀO — không riêng gì ảnh nén JBIG2.
//
// Đã dính thật: playwright-core 1.49.1 tải về Chromium 131, nên bộ kiểm thử này
// từng chạy trên một trình duyệt không mở được PDF. Nó vẫn báo đỏ, nhưng báo sai
// nguyên nhân, và tệ hơn là khẳng định "thiếu wasmUrl thì trang trắng" vẫn PASS —
// trang trắng vì trình duyệt cũ chứ không phải vì thiếu wasm.
const thieu = await trang.evaluate(() =>
  ["toHex", "toBase64"].filter(m => typeof Uint8Array.prototype[m] !== "function")
    .concat(typeof Uint8Array.fromBase64 === "function" ? [] : ["fromBase64"]));
if (thieu.length) {
  console.error(`FAIL: trình duyệt thiếu ${thieu.join(", ")} của Uint8Array — pdfjs 6 cần Chrome 140 trở lên.`);
  console.error(`      Bản đang dùng: ${browser.version()}. Nâng playwright-core rồi chạy lại npx playwright-core install chromium.`);
  await browser.close();
  may.close();
  process.exit(1);
}

for (const { tep, nen } of MAU) {
  const thoTep = fs.readFileSync(path.join(GOC, "tests", "fixtures", "pdf", tep), "latin1");
  kiem(`${tep} đúng là ảnh nén ${nen}`, thoTep.includes(nen));

  const coWasm = await trang.evaluate(([t]) => window.doMuc(t, true).catch(e => `LỖI ${e.message}`), [tep]);
  kiem(`${tep}: khai wasmUrl thì trang có chữ`, typeof coWasm === "number" && coWasm > NGUONG_CO_MUC, `${coWasm}% mực`);

  const khongWasm = await trang.evaluate(([t]) => window.doMuc(t, false).catch(() => 0), [tep]);
  kiem(`${tep}: thiếu wasmUrl thì trang trắng (bài kiểm thử này canh đúng chốt)`,
    typeof khongWasm === "number" && khongWasm < NGUONG_TRANG, `${khongWasm}% mực`);
}

// Đủ cả ba bộ giải nén cần wasm: CCITTFax và JBIG2 dùng chung jbig2.wasm, JPEG2000
// dùng openjpeg.wasm. Thiếu tệp nào thì đúng nhóm công văn tương ứng chết lặng.
for (const ten of ["jbig2.wasm", "openjpeg.wasm"]) {
  kiem(`có ${ten} để phục vụ`, fs.existsSync(path.join(WASM, ten)));
}

// Phông chuẩn: cần khi tệp không nhúng phông. Đo trên data/OCR thì 42 trên 112
// phông ở trang đầu là loại không nhúng, nên đây không phải trường hợp hiếm.
if (fs.existsSync(WASM_DIST)) {
  for (const thu of ["pdfjs-fonts", "pdfjs-cmaps"]) {
    const d = path.join(GOC, "dist", thu);
    kiem(`bản đóng gói có thư mục ${thu}`, fs.existsSync(d) && fs.readdirSync(d).length > 0,
      fs.existsSync(d) ? `${fs.readdirSync(d).length} tệp` : "không có");
  }
}

await browser.close();
may.close();
console.log(hong === 0 ? "\nTẤT CẢ TEST DỰNG ẢNH PDF PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
