// Chan vong xoay lam OCR cang lau cang tac.
//
// VONG XOAY DO DUOC TREN MAY CHU THAT:
//   thanh tien trinh dung yen o 20% -> nguoi dung tuong treo, bam lai -> them mot
//   viec vao hang doi (chi chay duoc MOT luot mot luc) -> hang dai them mot luot ->
//   cang giong treo -> lai bam lai -> hang vuot 600 giay -> nginx cat thanh 504 ->
//   nguoi dung thay that bai nen bam lai lan nua.
//
// Va yeu cau bi bo VAN CHAY TIEP: do duoc 0 ket noi ma CPU van 119%.
//
// Hai ban sua, kiem ca hai:
//   1. May chu tu choi som (503) khi hang doi da day, thay vi nhan roi de day
//   2. Giao dien dem GIAY DA CHAY, thay vi mot con so dung im
import { readFileSync } from "node:fs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

// ---------- 1. May chu: tran hang doi ----------
const py = readFileSync("services/ocr-service/main.py", "utf-8");

check("Co tran hang doi doc tu bien moi truong", /TRAN_HANG_DOI = int\(os\.getenv\("OCR_TRAN_HANG_DOI"/.test(py));
check("Tu choi bang 503 khi hang doi day", /status_code=503/.test(py));

// Bo dem PHAI giam trong `finally`, neu khong mot lan hong la mat vinh vien mot suat.
// Sau vai lan hong thi dich vu tu tu choi tat ca trong khi chang lam gi — kieu hong
// im lang, va cang chay lau cang te.
const khoi = py.slice(py.indexOf("global _dang_cho"), py.indexOf("def _ocr_dong_bo"));
check("Bo dem tang truoc khi xep hang", /_dang_cho \+= 1/.test(khoi));
check("Bo dem giam trong finally, khong ro ri suat", /finally:[\s\S]*_dang_cho -= 1/.test(khoi));
check("Doi chieu tran TRUOC khi tang bo dem",
  khoi.indexOf("if _dang_cho >= TRAN_HANG_DOI") < khoi.indexOf("_dang_cho += 1"));
check("Doc va sua bo dem deu trong khoa", (khoi.match(/with _khoa_dem:/g) || []).length >= 2,
  `${(khoi.match(/with _khoa_dem:/g) || []).length} lan`);

// Cau tu choi phai NOI DUOC cho nguoi dung, khong phai ma loi cho lap trinh vien.
check("Cau tu choi noi ro phai lam gi", /thử lại sau/.test(khoi) && /một đến hai phút/.test(khoi));

// ---------- 2. Giao dien: dem giay da chay ----------
const ts = readFileSync("src/app/services/serverOcrService.ts", "utf-8");

check("Co dong ho dem gio", /function batDauDemGio\(/.test(ts));
check("Nhan hien SO GIAY DA CHAY", /đã chạy \$\{giay\} giây/.test(ts));

// Tiem can: khong bao gio cham dich. Nhay toi 99% roi dung im thi lai giong treo y
// nhu cu — doi mot cach hieu lam nay lay mot cach hieu lam khac.
check("Phan tram bo tiem can, khong cham dich", /Math\.min\(den - 1,/.test(ts));
check("Dung ham mu de bo cham dan", /1 - Math\.exp\(-giay \/ 45\)/.test(ts));

// Quen dung dong ho thi no day tien trinh cua mot trang DA XONG — nguoi dung thay
// phan tram tu bo trong khi chang co gi chay.
check("Dong ho dung trong finally", /finally \{[\s\S]{0,80}dungDemGio\(\);/.test(ts));

// ---------- 3. Thong bao 503/504 phai hieu duoc ----------
check("503 dung cau giai thich cua may chu, khong nuot mat",
  /response\.status === 503/.test(ts) && /chiTiet\?\.detail/.test(ts));
check("504 chi duong sang Tesseract thay vi bao xem log container",
  /response\.status === 504/.test(ts) && /Tesseract/.test(ts.slice(ts.indexOf("response.status === 504"), ts.indexOf("response.status === 504") + 600)));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA HANG DOI OCR TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
