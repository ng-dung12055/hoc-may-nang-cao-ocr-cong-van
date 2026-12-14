// Loi doc body tra bang cau tieng Viet, va moi phan hoi loi duoc ghi lai kem ly do.
//
// LOI THAT (19/10/2026): van thu ghi so nhan dung hai chu "Payload Too Large" (17
// lan/ngay). Express tra trang loi HTML mac dinh, giao dien khong doc ra JSON nen roi
// ve statusText. Cung luc do log API gan nhu trong: 22 lan 400 o tuyen luu cong van
// ma khong lan nao biet vi sao.
//
// Chay tren CHINH phanHoiLoi.js voi req/res gia (CI chi cai phu thuoc o thu muc goc,
// khong co express). Loi doc body dung dang body-parser phat ra: { type, length }.
// Do: (1) qua tran -> 413 JSON, cau tieng Viet neu kich thuoc va gioi han; (2) JSON
// hong, ket noi dut -> 400 JSON; (3) loi khac -> chuyen tiep, khong nuot; (4) loi
// nghiep vu -> log co ma, tuyen, ly do; (5) 200, 401, 404 tran -> khong ghi log.
import { EventEmitter } from "node:events";
import { ghiLogPhanHoiLoi, xuLyLoiDocBody } from "../../services/api/src/phanHoiLoi.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

/** res gia: status()/json() noi tiep nhu Express, phat "finish" khi tra loi. */
const taoRes = () => {
  const res = new EventEmitter();
  res.statusCode = 200;
  res.locals = {};
  res.status = ma => { res.statusCode = ma; return res; };
  res.json = body => { res.body = body; res.emit("finish"); return res; };
  return res;
};
const taoReq = (method, path, contentLength = 0) => ({ method, path, headers: { "content-length": String(contentLength) } });

const xuLy = xuLyLoiDocBody(50);
const chay = (loi) => {
  const res = taoRes();
  let tiep = null;
  xuLy(loi, taoReq("POST", "/documents/inbound/ib-1"), res, e => { tiep = e; });
  return { res, tiep };
};

// (1) Qua tran
let { res, tiep } = chay({ type: "entity.too.large", length: 63 * 1024 * 1024, limit: 50 * 1024 * 1024 });
check("Qua tran: 413 va tra JSON", res.statusCode === 413 && typeof res.body?.error === "string" && tiep === null);
check("Cau 413 tieng Viet, neu kich thuoc va gioi han",
  /^Dữ liệu gửi lên quá lớn \(63 MB, giới hạn 50 MB\) — thao tác chưa được lưu\./.test(res.body?.error || ""), res.body?.error);
check("Khong con cau 'Payload Too Large'", !/Payload Too Large/i.test(res.body?.error || ""));
({ res } = chay({ type: "entity.too.large", limit: 50 * 1024 * 1024 }));
check("Body chunked (khong co do dai): chi neu gioi han", /^Dữ liệu gửi lên quá lớn \(giới hạn 50 MB\)/.test(res.body?.error || ""), res.body?.error);
({ res } = chay({ type: "entity.too.large", length: 5000 }));
check("Body nho tinh bang KB, khong ra '0 MB'", /\(5 KB, giới hạn 50 MB\)/.test(res.body?.error || ""), res.body?.error);

// (2) JSON hong, ket noi dut
({ res } = chay({ type: "entity.parse.failed" }));
check("JSON hong: 400 tieng Viet", res.statusCode === 400 && /không đọc được/.test(res.body?.error || ""), res.body?.error);
({ res } = chay({ type: "request.aborted" }));
check("Ket noi dut: 400 tieng Viet", res.statusCode === 400 && /Kết nối bị ngắt/.test(res.body?.error || ""), res.body?.error);

// (3) Loi khac: chuyen tiep, khong nuot
const loiKhac = new Error("loi tuyen");
({ res, tiep } = chay(loiKhac));
check("Loi khong phai doc body: chuyen tiep nguyen ven", tiep === loiKhac && res.body === undefined);

// (4)(5) Ghi log
const log = [];
const ghiLog = ghiLogPhanHoiLoi(d => log.push(d));
const goi = (method, path, ma, body, contentLength = 0) => {
  const r = taoRes();
  ghiLog(taoReq(method, path, contentLength), r, () => {});
  r.status(ma).json(body);
};
goi("PUT", "/documents/inbound/ib-1", 400, { error: "Số sổ cấp 1 12 đã dùng cho công văn khác" });
check("Loi nghiep vu: log co ma, tuyen va ly do",
  log[0] === "[api] 400 PUT /documents/inbound/ib-1 · Số sổ cấp 1 12 đã dùng cho công văn khác", log.join(" | "));
log.length = 0;
goi("PUT", "/documents/inbound/ib-2", 413, { error: "Dữ liệu gửi lên quá lớn" }, 63 * 1024 * 1024);
check("Body lon: log kem kich thuoc", log[0] === "[api] 413 PUT /documents/inbound/ib-2 · body 63.0 MB · Dữ liệu gửi lên quá lớn", log.join(" | "));
log.length = 0;
goi("GET", "/documents", 200, { ok: true });
goi("GET", "/documents", 401, { error: "Phiên làm việc đã hết hạn" });
const r404 = taoRes();
ghiLog(taoReq("GET", "/.env"), r404, () => {});
r404.statusCode = 404; r404.emit("finish");
check("200, 401 va 404 tran (bot do /.env) khong ghi log", log.length === 0, log.join(" | "));

const hong = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - hong.length}/${results.length} PASS`);
process.exitCode = hong.length ? 1 : 0;
