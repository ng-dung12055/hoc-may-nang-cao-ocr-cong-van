// Toan van va bo cuc OCR co tran; vuot tran thi CAT CO BAO, khong de chan viec ghi so.
//
// LOI THAT (19/10/2026): "Payload Too Large" 17 lan khi ghi so cap 1 va 6 lan khi luu
// luot OCR. Toan van lay thang tu tep (Word, lop chu PDF) di nguyen khoi trong JSON;
// mot tep mau "9 MB" toan chu nở ra hang chuc MB van ban, vuot tran 50 MB cua API.
//
// Do: (1) toan van trong tran giu nguyen; (2) vuot tran -> giu phan dau + dong bao,
// khong vuot tran nua; (3) bo cuc nho giu, bo cuc qua lon bo; (4) cau bao cho van thu;
// (5) apiClient CHAN body qua 50 MB truoc khi gui — khong goi fetch.
import {
  BO_CUC_TOI_DA,
  TOAN_VAN_TOI_DA,
  boCucGuiDuoc,
  catToanVan,
  moTaGioiHan,
} from "./../.build/gioiHanDuLieuGui.mjs";
import { api } from "./../.build/apiClient.mjs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

// (1) Trong tran: giu nguyen tung ky tu
const binhThuong = "Kính gửi: Các sở, ban, ngành.\n".repeat(3000);
let k = catToanVan(binhThuong);
check("Toan van trong tran: giu nguyen", k.text === binhThuong && !k.daCat);
check("Toan van rong: khong sinh gi", catToanVan(undefined).text === undefined && !catToanVan("").daCat);

// (2) Vuot tran
const daiQua = "lorem ipsum ".repeat(Math.ceil((TOAN_VAN_TOI_DA * 3) / 12));
k = catToanVan(daiQua);
check("Vuot tran: danh dau da cat va nho do dai goc", k.daCat && k.doDaiGoc === daiQua.length);
check("Vuot tran: giu dung phan dau", k.text.startsWith(daiQua.slice(0, TOAN_VAN_TOI_DA)));
check("Vuot tran: co dong bao da cat, chi ro ban day du la tep goc",
  /\[đã cắt: toàn văn dài .* ký tự, chỉ lưu .* ký tự đầu — bản đầy đủ là tệp gốc đính kèm\]$/.test(k.text));
check("Vuot tran: ket qua khong vuot tran qua phan dong bao", k.text.length < TOAN_VAN_TOI_DA + 300, String(k.text.length));

// (3) Bo cuc
const khoi = i => ({ role: "noiDung", column: "toanTrang", bbox: [0, i, 100, i + 10], conf: 0.9,
  text: `dòng ${i}`, lines: [{ text: `dòng ${i}`, conf: 0.9, bbox: [0, i, 100, i + 10] }] });
const boCucNho = { schema: 1, pageWidth: 1000, pageHeight: 1400, lineHeight: 20, skewDegrees: 0, complete: true, reason: "", blocks: [khoi(1)] };
check("Bo cuc nho: giu", boCucGuiDuoc(boCucNho).layout === boCucNho && !boCucGuiDuoc(boCucNho).daBo);
const soKhoi = Math.ceil(BO_CUC_TOI_DA / JSON.stringify(khoi(1)).length) + 10;
const boCucLon = { ...boCucNho, blocks: Array.from({ length: soKhoi }, (_, i) => khoi(i)) };
const kqLon = boCucGuiDuoc(boCucLon);
check("Bo cuc qua lon: bo, bao da bo", kqLon.layout === undefined && kqLon.daBo);

// (4) Cau bao
check("Khong cat gi: khong co cau bao", moTaGioiHan(catToanVan(binhThuong), false) === null);
const cau = moTaGioiHan(catToanVan(daiQua), true);
check("Co cat: cau bao noi ca toan van va bo cuc, va tep goc van du",
  /toàn văn dài .* ký tự/.test(cau || "") && /bố cục/.test(cau || "") && /Tệp gốc vẫn được lưu đầy đủ/.test(cau || ""), cau);

// (5) apiClient chan body qua tran truoc khi gui
const kho = () => { const m = new Map(); return { getItem: x => m.get(x) ?? null, setItem: (x, v) => m.set(x, String(v)), removeItem: x => m.delete(x) }; };
globalThis.window = { sessionStorage: kho(), localStorage: kho(), addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
let soLanFetch = 0;
globalThis.fetch = async () => { soLanFetch += 1; return new Response("{}", { status: 200 }); };
let loi = null;
try {
  await api.saveDocument("inbound", "ib-1", { id: "ib-1", contentText: "x".repeat(49 * 1024 * 1024) });
} catch (e) { loi = e; }
check("Body qua tran 48 MB: bao loi ro, KHONG goi fetch",
  loi instanceof Error && /Dữ liệu cần gửi quá lớn \(49 MB, giới hạn 48 MB\)/.test(loi.message) && soLanFetch === 0,
  loi?.message);
loi = null;
try { await api.saveDocument("inbound", "ib-2", { id: "ib-2", contentText: binhThuong }); } catch (e) { loi = e; }
check("Body binh thuong: van gui", loi === null && soLanFetch === 1, loi?.message);

const hong = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - hong.length}/${results.length} PASS`);
process.exitCode = hong.length ? 1 : 0;
