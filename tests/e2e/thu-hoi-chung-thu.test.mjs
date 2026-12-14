// Thu hoi chung thu so, va gia han phai cong ca vao bang phan cong.
//
// Phep kiem luc ky DA chan chung thu bi thu hoi tu truoc (chuKySo.js), nhung khong
// co tuyen nao dat duoc `is_revoked`: nut "Thu hoi" tren man Quan ly chung thu goi
// POST /certificates/:serial/revoke, ma tuyen ay CHUA TUNG ton tai — moi lan bam
// deu roi vao 404. Mot co che nua voi nhu the con nguy hon khong co: nguoi van hanh
// tuong khoa lo thi vo hieu hoa duoc, den luc can moi biet la khong.
//
// Diem dang kiem nhat: thu hoi KHONG duoc lam mat hieu luc cac chu ky da ky TRUOC
// do — do dung la cach PKI hoat dong, va cung la dieu kien de chong choi bo con y
// nghia. Thu hoi chi chan lan ky TIEP THEO.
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
const vtdv = await login("vtdv", "vtdv123");
const cv = await login("chuyenvien", "cv123");
const tp = await login("truongphong", "tp123");
const rieng = Date.now() % 1000000;
const today = new Date().toLocaleDateString("vi-VN");

// ---------- 1. Thu hoi chung thu ----------
// Dang ky mot chung thu that qua API de co doi tuong thu hoi
// Serial phai RIENG cho tung lan chay. Ban dau chi lay HAI chu so cuoi cua mốc thoi
// gian, nen hai lan chay cach nhau dung mot boi so cua 100ms la trung serial — ma
// chung thu lan truoc DA BI THU HOI, nen may chu tra 409 "da bi thu hoi truoc do" va
// bai kiem truot voi mot ly do chang lien quan gi den thu dang kiem. Mot bai kiem
// thinh thoang do vi ly do gia lam nguoi ta quen nhin no, va den luc no do that thi
// khong ai tin nua.
const SERIAL = `AA:BB:CC:${String(rieng).padStart(6, "0").replace(/(..)(..)(..)/, "$1:$2:$3")}:01`;
const PEM = "-----BEGIN PUBLIC KEY-----\\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\\n-----END PUBLIC KEY-----";
let r = await goi(ld.token, "/certificates", {
  method: "POST",
  body: JSON.stringify({
    serial: SERIAL, publicKeyPem: PEM, subject: "Kiem thu thu hoi",
    validFrom: "2026-01-01T00:00:00.000Z", validTo: "2028-01-01T00:00:00.000Z",
  }),
});
check("Dang ky duoc chung thu de thu nghiem", r.status === 200, String(r.status));

// Thieu thoi han hieu luc phai ra 400 co nghia, khong phai 500 kem nguyen van loi
// Postgres — mot chung thu khong co thoi han thi cung khong kiem duoc "con han khong".
const thieuHan = await goi(ld.token, "/certificates", {
  method: "POST",
  body: JSON.stringify({ serial: `${SERIAL}:X`, publicKeyPem: PEM, subject: "Thieu han" }),
});
check("Chung thu thieu thoi han hieu luc -> 400 co nghia", thieuHan.status === 400, String(thieuHan.status));

r = await goi(ld.token, `/certificates/${encodeURIComponent(SERIAL)}/revoke`, {
  method: "POST", body: JSON.stringify({ lyDo: "Thu" }),
});
check("Chi quan tri vien duoc thu hoi", r.status === 403, String(r.status));

r = await goi(admin.token, `/certificates/${encodeURIComponent(SERIAL)}/revoke`, {
  method: "POST", body: JSON.stringify({}),
});
check("Thu hoi khong ghi ly do -> tu choi", r.status === 400, String(r.status));

r = await goi(admin.token, `/certificates/${encodeURIComponent(SERIAL)}/revoke`, {
  method: "POST", body: JSON.stringify({ lyDo: "Khoa bi mat bi lo" }),
});
check("DOI CHUNG DUONG: quan tri vien thu hoi duoc", r.status === 200, String(r.status));

const hang = sql(
  `SELECT is_revoked || '|' || COALESCE(revoke_reason,'') FROM qlcv.certificates WHERE certificate_serial = '${SERIAL}'`);
check("Database ghi dung da thu hoi", hang.startsWith("true|"), hang);
check("Database luu ly do thu hoi", hang.includes("Khoa bi mat bi lo"), hang);

r = await goi(admin.token, `/certificates/${encodeURIComponent(SERIAL)}/revoke`, {
  method: "POST", body: JSON.stringify({ lyDo: "Lan hai" }),
});
check("Khong thu hoi lai duoc lan hai", r.status === 409, String(r.status));

r = await goi(admin.token, "/certificates/KHONG:CO:THAT/revoke", {
  method: "POST", body: JSON.stringify({ lyDo: "X" }),
});
check("Chung thu khong ton tai -> 404", r.status === 404, String(r.status));

// ---------- Thu hoi KHONG duoc lam mat hieu luc chu ky da ky TRUOC do ----------
//
// Ban dau toi viet khang dinh nay la `>= 0` — khong bao gio fail duoc, tuc khong kiem
// gi ca. Phai thu hoi mot chung thu DA TUNG KY that, roi dem lai chinh cac chu ky do.
const ctCoChuKy = sql(
  "SELECT c.certificate_serial FROM qlcv.certificates c "
  + "JOIN qlcv.digital_signatures s ON s.certificate_id = c.id "
  + "WHERE c.is_revoked = false AND s.signature_status = 'SUCCESS' "
  + "GROUP BY c.certificate_serial ORDER BY count(*) DESC LIMIT 1");
check("Tim duoc chung thu DA TUNG KY de thu nghiem", Boolean(ctCoChuKy), ctCoChuKy || "(khong co)");
if (ctCoChuKy) {
  // XAC MINH LAI tung chu ky, KHONG dem so dong.
  //
  // Ban dau cua bai kiem nay dem `digital_signatures WHERE signature_status='SUCCESS'`
  // truoc va sau khi thu hoi. Thu hoi khong xoa dong nao nen con so ay KHONG BAO GIO
  // doi — phep kiem luon xanh ma chua tung xac minh lai lay mot chu ky. No da bo lot
  // dung loi ma no sinh ra de canh: thu hoi lam moi chu ky cu chuyen VALID -> INVALID.
  const cacVanBan = sql(
    "SELECT DISTINCT dc.app_id FROM qlcv.digital_signatures d "
    + "JOIN qlcv.certificates c ON c.id = d.certificate_id "
    + "JOIN qlcv.documents dc ON dc.id = d.document_id "
    + `WHERE c.certificate_serial = '${ctCoChuKy}'`).split("\n").filter(Boolean);

  const xacMinh = async appId => {
    const rv = await goi(admin.token, "/signature-verifications", {
      method: "POST", body: JSON.stringify({ documentAppId: appId }),
    });
    return (await rv.json().catch(() => ({}))).ketLuan || "(khong doc duoc)";
  };

  const truocThuHoi = [];
  for (const v of cacVanBan) truocThuHoi.push(await xacMinh(v));
  // Buoc dung du lieu: chua co chu ky nao VALID thi khang dinh "van VALID sau khi thu
  // hoi" chang chung minh duoc gi.
  check("Truoc thu hoi: co chu ky VALID de thu nghiem",
    truocThuHoi.length > 0 && truocThuHoi.every(x => x === "VALID"), truocThuHoi.join(", "));

  const rr = await goi(admin.token, `/certificates/${encodeURIComponent(ctCoChuKy)}/revoke`, {
    method: "POST", body: JSON.stringify({ lyDo: "Kiem thu: chu ky cu phai con hieu luc" }),
  });
  check("Thu hoi chung thu da tung ky", rr.status === 200, String(rr.status));

  const sauThuHoi = [];
  for (const v of cacVanBan) sauThuHoi.push(await xacMinh(v));
  check("Chu ky da ky TRUOC khi thu hoi VAN XAC MINH RA VALID",
    sauThuHoi.every(x => x === "VALID"), `${truocThuHoi.join(",")} -> ${sauThuHoi.join(",")}`);

  // Doi chung: thu hoi phai chan duoc lan ky MOI, khong thi no chang chan gi ca.
  //
  // Ky len mot van ban MOI dang cho ky. Ban dau bai kiem ky lai len cacVanBan[0] —
  // van ban DA co chu ky — va tu List bug P2 #26 may chu tu choi ky lai (409) TRUOC
  // khi xet chung thu, nen khang dinh "bi chan vi thu hoi" khong con cham toi phep
  // kiem thu hoi nua.
  const docMoi = `th-ky-${rieng}`;
  await goi(cv.token, `/documents/outbound/${docMoi}`, {
    method: "PUT",
    body: JSON.stringify({
      id: docMoi, refNo: `THK/${rieng}`, title: "Thu ky bang chung thu da thu hoi",
      author: cv.user.name, recipient: "So X", summary: "S", date: today, type: "Cong van",
      current_status: "CHO_KY_SO", workflow: [],
      signMethod: "electronic", assignedSignerId: ld.user.id, signer: ld.user.name,
      assignedSignerRole: "ld", draftingDept: cv.user.dept,
    }),
  });
  const kyMoi = await goi(ld.token, "/signatures", {
    method: "POST",
    body: JSON.stringify({
      documentAppId: docMoi,
      signature: {
        certificateSerial: ctCoChuKy, signatureB64: "QUFB",
        algorithm: "RSASSA-PKCS1-v1_5", hashAlgorithm: "SHA-256",
      },
    }),
  });
  const loiKyMoi = (await kyMoi.json()).error || "";
  check("Nhung ky MOI bang chung thu da thu hoi thi bi chan",
    kyMoi.status === 400 && /thu hồi/.test(loiKyMoi), `${kyMoi.status} ${loiKyMoi.slice(0, 60)}`);

  // #26: van ban da ky thi khong ky lai duoc, du chung thu con hay khong — hai chu ky
  // tren mot van ban la khong con noi duoc ban ghi nao la chu ky that.
  const kyLai = await goi(ld.token, "/signatures", {
    method: "POST",
    body: JSON.stringify({
      documentAppId: cacVanBan[0],
      signature: {
        certificateSerial: ctCoChuKy, signatureB64: "QUFB",
        algorithm: "RSASSA-PKCS1-v1_5", hashAlgorithm: "SHA-256",
      },
    }),
  });
  const loiKyLai = (await kyLai.json()).error || "";
  check("Ky LAI len van ban da ky bi tu choi 409, noi ro la da ky",
    kyLai.status === 409 && /đã được ký số/.test(loiKyLai), `${kyLai.status} ${loiKyLai.slice(0, 60)}`);

  sql("UPDATE qlcv.certificates SET is_revoked = false, revoked_at = NULL, revoke_reason = NULL "
    + `WHERE certificate_serial = '${ctCoChuKy}'`);
  const traLai = sql(`SELECT is_revoked FROM qlcv.certificates WHERE certificate_serial = '${ctCoChuKy}'`);
  check("Da tra chung thu that ve nguyen trang", traLai === "f" || traLai === "false", traLai);
}

// ---------- 2. Gia han phai cong ca vao assignments.due_date ----------
const DEN = `gh-as-${rieng}`;
await goi(vtdv.token, `/documents/inbound/${DEN}`, {
  method: "PUT",
  body: JSON.stringify({
    id: DEN, refNo: `GHAS/${rieng}`, title: "Cong van kiem han phan cong", from: "So X",
    summary: "S", date: today, receivedDate: today, type: "Cong van",
    current_status: "DANG_XU_LY", bookEntryNo: `VT/GHAS/${rieng}`,
    assignedDept: "Phòng Công nghệ thông tin", assignedStaff: cv.user.name,
    deadline: "20/08/2026", workflow: [],
  }),
});
const truoc = sql(
  `SELECT COALESCE(a.due_date::text,'(trong)') FROM qlcv.assignments a `
  + `JOIN qlcv.documents d ON d.id = a.document_id WHERE d.app_id = '${DEN}' LIMIT 1`);
check("Phan cong co han ban dau", truoc === "2026-08-20", truoc);

await goi(cv.token, `/documents/${DEN}/gia-han`, {
  method: "POST", body: JSON.stringify({ soNgay: 7, lyDo: "Cho so lieu" }),
});
r = await goi(tp.token, `/documents/${DEN}/gia-han/duyet`, { method: "POST", body: JSON.stringify({ dongY: true }) });
const kq = await r.json();
check("Truong phong duyet gia han", r.status === 200, String(r.status));
check("Han tren ho so cong dung 7 ngay", kq.hanMoi === "27/08/2026", kq.hanMoi || "");

const sau = sql(
  `SELECT COALESCE(a.due_date::text,'(trong)') FROM qlcv.assignments a `
  + `JOIN qlcv.documents d ON d.id = a.document_id WHERE d.app_id = '${DEN}' LIMIT 1`);
// Day la lo hong that: truoc ban sua, documents.deadline_text duoc cong con
// assignments.due_date giu nguyen — hai cho noi hai han khac nhau cho cung mot viec.
check("Han trong BANG PHAN CONG cung duoc cong theo", sau === "2026-08-27", `${truoc} -> ${sau}`);

// ---------- 3. Bon bang chet da bi bo ----------
const conLai = sql(
  "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'qlcv' "
  + "AND table_name IN ('workflow_instances','workflow_steps','outbox_events','processed_messages')");
check("Bon bang chua bao gio dung da duoc bo", conLai === "0", `${conLai} bang con lai`);
// Hai bang dang song phai con nguyen du lieu sau khi bo cot chet
const conSong = sql("SELECT count(*) || '/' || (SELECT count(*) FROM qlcv.assignments) FROM qlcv.approvals");
check("approvals va assignments van con du lieu", !conSong.startsWith("0/"), `${conSong} hang`);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA THU HOI/GIA HAN TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
