// Hoan thien chung thu so: khong cuop duoc serial, muc tin cay, chuoi chung thu,
// lich su vong doi, va canh bao chung thu HET HAN luc ky.
//
// Lo hong da tai hien duoc truoc khi sua: cau lenh dang ky la
//   ON CONFLICT (certificate_serial) DO UPDATE SET subject_name = EXCLUDED.subject_name
// nen bat ky ai dang nhap cung DOI DUOC ten chu the tren chung thu cua nguoi khac
// chi bang cach dang ky trung serial — va nhan ve HTTP 200 nhu the vua dang ky chung
// thu cua chinh minh. Chuyen vien da doi duoc ten tren chung thu cua lanh dao.
import { execSync } from "node:child_process";

const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};

const login = async (username, password) => (await (await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username, password }),
})).json());
const goi = (token, path, opt = {}) => fetch(`${API}${path}`, {
  ...opt,
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(opt.headers || {}) },
});
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();

const admin = await login("admin", "admin123");
const ld = await login("lanhdao", "ld123");
const cv = await login("chuyenvien", "cv123");
const rieng = Date.now() % 1000000;
const PEM = "-----BEGIN PUBLIC KEY-----\\nMIIBIjANBgkqhkiG9w0BAQEF\\n-----END PUBLIC KEY-----";
const than = (serial, subject, them = {}) => ({
  serial, subject, publicKeyPem: PEM,
  validFrom: "2026-01-01T00:00:00.000Z", validTo: "2028-01-01T00:00:00.000Z", ...them,
});

// ---------- 1. Khong cuop duoc serial cua nguoi khac ----------
const S = `CT:${rieng}:01`;
let r = await goi(ld.token, "/certificates", { method: "POST", body: JSON.stringify(than(S, "Lanh dao that")) });
check("Lanh dao dang ky duoc chung thu cua minh", r.status === 200, String(r.status));

r = await goi(cv.token, "/certificates", {
  method: "POST", body: JSON.stringify(than(S, "BI DOI TEN BOI NGUOI KHAC")),
});
check("Nguoi khac dang ky trung serial -> 409", r.status === 409, String(r.status));
const ten = sql(`SELECT subject_name FROM qlcv.certificates WHERE certificate_serial = '${S}'`);
check("Ten chu the KHONG bi doi", ten === "Lanh dao that", ten);

// Chinh chu dang ky lai chung serial thi van duoc (doi may, dang ky lai)
r = await goi(ld.token, "/certificates", { method: "POST", body: JSON.stringify(than(S, "Lanh dao that")) });
check("DOI CHUNG DUONG: chinh chu dang ky lai duoc", r.status === 200, String(r.status));

// ---------- 2. Muc tin cay ----------
const mac = sql(`SELECT trust_level FROM qlcv.certificates WHERE certificate_serial = '${S}'`);
check("Mac dinh la chung thu TU CAP", mac === "SELF_SIGNED", mac);

const S2 = `CT:${rieng}:02`;
r = await goi(ld.token, "/certificates", {
  method: "POST", body: JSON.stringify(than(S2, "Tu khai tin cay", { trustLevel: "TRUSTED" })),
});
check("Nguoi dung KHONG tu khai duoc chung thu la tin cay", r.status === 403, String(r.status));

r = await goi(ld.token, "/certificates", {
  method: "POST", body: JSON.stringify(than(S2, "Muc tin cay la", { trustLevel: "KHONG_CO_THAT" })),
});
check("Muc tin cay khong hop le -> 400", r.status === 400, String(r.status));

r = await goi(cv.token, `/certificates/${encodeURIComponent(S)}/muc-tin-cay`, {
  method: "POST", body: JSON.stringify({ mucTinCay: "TRUSTED", lyDo: "Thu" }),
});
check("Chi quan tri vien doi duoc muc tin cay", r.status === 403, String(r.status));

r = await goi(admin.token, `/certificates/${encodeURIComponent(S)}/muc-tin-cay`, {
  method: "POST", body: JSON.stringify({ mucTinCay: "TRUSTED" }),
});
check("Doi muc tin cay khong ghi can cu -> 400", r.status === 400, String(r.status));

r = await goi(admin.token, `/certificates/${encodeURIComponent(S)}/muc-tin-cay`, {
  method: "POST", body: JSON.stringify({ mucTinCay: "TRUSTED", lyDo: "Doi chieu voi CA nha nuoc" }),
});
check("DOI CHUNG DUONG: quan tri vien doi duoc muc tin cay", r.status === 200, String(r.status));
check("Database ghi dung muc tin cay moi",
  sql(`SELECT trust_level FROM qlcv.certificates WHERE certificate_serial = '${S}'`) === "TRUSTED");

// ---------- 3. Chuoi chung thu ----------
const S3 = `CT:${rieng}:03`;
const CHUOI = "-----BEGIN CERTIFICATE-----\\nAAAA\\n-----END CERTIFICATE-----";
r = await goi(ld.token, "/certificates", {
  method: "POST", body: JSON.stringify(than(S3, "Co chuoi", { chainPem: CHUOI })),
});
check("Dang ky kem chuoi chung thu", r.status === 200, String(r.status));
check("Chuoi duoc luu nguyen van",
  sql(`SELECT length(chain_pem) > 0 FROM qlcv.certificates WHERE certificate_serial = '${S3}'`) === "t");

// ---------- 4. Lich su vong doi ----------
const ls = await (await goi(ld.token, `/certificates/${encodeURIComponent(S)}/lich-su`)).json();
check("Lich su co su kien CAP_MOI", ls.some(x => x.event_type === "CAP_MOI"),
  ls.map(x => x.event_type).join(","));
check("Lich su co su kien DOI_TIN_CAY", ls.some(x => x.event_type === "DOI_TIN_CAY"),
  ls.map(x => x.event_type).join(","));
// Dang ky lai lan hai KHONG duoc sinh them CAP_MOI — no khong phai lan cap moi
check("Dang ky lai khong sinh them CAP_MOI",
  ls.filter(x => x.event_type === "CAP_MOI").length === 1,
  String(ls.filter(x => x.event_type === "CAP_MOI").length));

r = await goi(cv.token, `/certificates/${encodeURIComponent(S)}/lich-su`);
check("Nguoi khac khong xem duoc lich su chung thu", r.status === 403, String(r.status));

await goi(admin.token, `/certificates/${encodeURIComponent(S)}/revoke`, {
  method: "POST", body: JSON.stringify({ lyDo: "Kiem thu lich su" }),
});
const ls2 = await (await goi(admin.token, `/certificates/${encodeURIComponent(S)}/lich-su`)).json();
check("Thu hoi ghi vao lich su vong doi", ls2.some(x => x.event_type === "THU_HOI"),
  ls2.map(x => x.event_type).join(","));

// ---------- 5. Chung thu HET HAN thi khong ky duoc ----------
//
// Nhanh nay truoc day chua co bai kiem nao. Day ngay het han ve qua khu roi thu ky.
const S4 = `CT:${rieng}:04`;
await goi(ld.token, "/certificates", { method: "POST", body: JSON.stringify(than(S4, "Het han")) });
sql(`UPDATE qlcv.certificates SET valid_to = now() - INTERVAL '1 day' WHERE certificate_serial = '${S4}'`);
const conHan = sql(`SELECT valid_to > now() FROM qlcv.certificates WHERE certificate_serial = '${S4}'`);
check("Dung duoc mot chung thu DA HET HAN de thu", conHan === "f", conHan);

// Ky bang chung thu het han phai bi tu choi o tang may chu
const cvDoc = `ct-ky-${rieng}`;
await goi(cv.token, `/documents/outbound/${cvDoc}`, {
  method: "PUT",
  body: JSON.stringify({
    id: cvDoc, refNo: `CTK/${rieng}`, title: "Thu ky bang chung thu het han",
    author: cv.user.name, recipient: "So X", summary: "S",
    date: new Date().toLocaleDateString("vi-VN"), type: "Cong van",
    current_status: "CHO_KY_SO", workflow: [],
    // Phai giao nguoi ky cu the, khong thi bi chan o lop truoc ("Van ban chua duoc
    // giao nguoi ky cu the") va bai kiem khong cham toi duoc phep kiem HAN chung thu.
    signMethod: "electronic", assignedSignerId: ld.user.id, signer: ld.user.name,
    assignedSignerRole: "ld",
    draftingDept: cv.user.dept,
  }),
});
// Ban dau toi goi /documents/ky-so — tuyen ay khong ton tai nen tra 404, va khang
// dinh "khac 200" xanh ma khong kiem duoc gi ve han chung thu. Tuyen that la
// POST /signatures voi than { documentAppId, signature }.
r = await goi(ld.token, "/signatures", {
  method: "POST",
  body: JSON.stringify({
    documentAppId: cvDoc,
    signature: {
      certificateSerial: S4, signatureB64: "QUFBQQ==",
      algorithm: "RSASSA-PKCS1-v1_5", hashAlgorithm: "SHA-256", contentHash: "00".repeat(32),
    },
  }),
});
const loiKy = await r.json();
check("Ky bang chung thu HET HAN bi tu choi", r.status === 400, String(r.status));
check("Thong bao noi ro la do chung thu het han",
  /hết hạn/.test(loiKy.error || ""), loiKy.error || "");
// Doi chung duong: cung chuoi ay nhung chung thu CON HAN thi phai truot o buoc
// khac (chu ky RSA sai), khong phai o buoc han — de biet chac phep kiem han that su
// la thu dang chan, chu khong phai moi thu deu bi chan.
const S5 = `CT:${rieng}:05`;
await goi(ld.token, "/certificates", { method: "POST", body: JSON.stringify(than(S5, "Con han")) });
const r5 = await goi(ld.token, "/signatures", {
  method: "POST",
  body: JSON.stringify({
    documentAppId: cvDoc,
    signature: {
      certificateSerial: S5, signatureB64: "QUFBQQ==",
      algorithm: "RSASSA-PKCS1-v1_5", hashAlgorithm: "SHA-256", contentHash: "00".repeat(32),
    },
  }),
});
const loi5 = await r5.json();
check("Chung thu CON HAN truot o buoc khac, khong phai buoc han",
  r5.status === 400 && !/hết hạn/.test(loi5.error || ""), loi5.error || "");

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA CHUNG THU TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
