// Luong ky PAdES chay TRON qua HTTP, dung nhu trinh duyet se lam.
//
// Bai nay dong vai NGUOI KY: tu sinh cap khoa, va khoa rieng KHONG BAO GIO gui len
// may chu. Moi lan ky deu la: may chu tra ra chuoi byte can ky -> ben nay ky -> gui
// lai chu ky. Neu tuyen nao doi khoa rieng thi bai kiem nay khong chay noi — do la
// chu y, vi de khoa tren may chu la mat toan bo gia tri chong choi bo.
//
// Hai chang, va chang thu hai moi la cai chua tung chay truoc day:
//   1. Ghi danh chung thu X.509 that cho khoa (truoc day chi la mo ta, khong phai
//      X.509, nen khong lap vao CMS duoc)
//   2. Ky cong van -> PDF PAdES, luu vao kho ho so
//
// Va phep do cuoi cung khong phai "may chu tra 200": TAI TEP VE roi cho chinh bo
// xac minh PAdES doc lai. May chu bao thanh cong ma tep khong xac minh duoc thi
// van la hong — chi khac la hong im lang.
import { execSync } from "node:child_process";
import { createSign, generateKeyPairSync, X509Certificate } from "node:crypto";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { xacMinhPades } from "../../services/api/src/pades.js";

const API = process.env.VITE_API_URL || "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();

const dangNhap = async (u, p) => (await (await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: u, password: p }),
})).json()).token;

const goi = async (tk, duong, than) => {
  const r = await fetch(`${API}${duong}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
    body: JSON.stringify(than),
  });
  return { ma: r.status, than: await r.json().catch(() => ({})) };
};

const token = await dangNhap("lanhdao", "ld123");
check("Dang nhap lanh dao", Boolean(token));

// ---------- Khoa cua NGUOI KY, khong bao gio roi ben nay ----------
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicKeyPem = publicKey.export({ type: "spki", format: "pem" });
/** Ky mot chuoi byte bang khoa rieng — dong vai WebCrypto trong trinh duyet. */
const kyBang = buf => {
  const s = createSign("RSA-SHA256");
  s.update(buf); s.end();
  return s.sign(privateKey).toString("base64");
};

// ---------- 1. Ghi danh chung thu X.509 ----------
const cb1 = await goi(token, "/chung-thu/chuan-bi", { publicKeyPem });
check("May chu dung duoc than chung thu", cb1.ma === 200 && Boolean(cb1.than.canKyB64),
  `HTTP ${cb1.ma} ${JSON.stringify(cb1.than).slice(0, 70)}`);

const ht1 = await goi(token, "/chung-thu/hoan-tat", {
  phienId: cb1.than.phienId,
  chuKyB64: kyBang(Buffer.from(cb1.than.canKyB64, "base64")),
});
check("Lap duoc chung thu X.509", ht1.ma === 200 && Boolean(ht1.than.chungThuDerB64),
  `HTTP ${ht1.ma} ${JSON.stringify(ht1.than).slice(0, 70)}`);

const certDer = Buffer.from(ht1.than.chungThuDerB64 || "", "base64");
let x;
try { x = new X509Certificate(certDer); } catch { /* de phep do duoi bao */ }
check("Chung thu doc duoc va mang dung ten nguoi ky", Boolean(x) && /Nguy/.test(x.subject),
  x ? x.subject.replace(/\n/g, ", ").slice(0, 60) : "khong doc duoc");
check("Chung thu duoc ghi vao so chung thu cua he thong",
  sql(`SELECT count(*) FROM qlcv.certificates WHERE certificate_serial = '${ht1.than.serial}'`) === "1");

// CHOT QUAN TRONG: chu ky sai thi phai bi TU CHOI ngay o buoc lap chung thu, chu
// khong de lot ra roi hong lúc gui cong van di.
const cbSai = await goi(token, "/chung-thu/chuan-bi", { publicKeyPem });
const { privateKey: khoaKhac } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const sSai = createSign("RSA-SHA256");
sSai.update(Buffer.from(cbSai.than.canKyB64, "base64")); sSai.end();
const htSai = await goi(token, "/chung-thu/hoan-tat", {
  phienId: cbSai.than.phienId, chuKyB64: sSai.sign(khoaKhac).toString("base64"),
});
check("Ky bang khoa KHAC -> bi tu choi", htSai.ma === 400, `HTTP ${htSai.ma}: ${htSai.than.error || ""}`);

// ---------- 2. Ky mot cong van di ----------
const appId = sql(
  "SELECT app_id FROM qlcv.documents WHERE document_direction = 'OUTBOUND' ORDER BY created_at DESC LIMIT 1");
// Khong co cong van di nao thi BO QUA, khong de CI do vi ly do du lieu — dung cai
// bay da lam CI do o moi commit truoc day.
if (!appId) {
  console.log("BO QUA phan ky cong van: chua co cong van di nao trong database");
  const truotSom = results.filter(([, v]) => !v);
  console.log(truotSom.length === 0
    ? "\nTAT CA TUYEN KY PADES TEST PASS (phan ky bo qua)"
    : `\n${truotSom.length} TEST THAT BAI`);
  process.exit(truotSom.length === 0 ? 0 : 1);
}
check("Tim duoc cong van di de ky", Boolean(appId), appId);

const cb2 = await goi(token, "/pades/chuan-bi", { documentAppId: appId, lyDo: "Kiem thu ky PAdES" });
check("May chu tra ra chuoi byte can ky", cb2.ma === 200 && Boolean(cb2.than.duLieuCanKyB64),
  `HTTP ${cb2.ma} ${JSON.stringify(cb2.than).slice(0, 70)}`);

const ht2 = await goi(token, "/pades/hoan-tat", {
  phienId: cb2.than.phienId,
  chuKyB64: kyBang(Buffer.from(cb2.than.duLieuCanKyB64, "base64")),
  chungThuDerB64: ht1.than.chungThuDerB64,
});
check("May chu lap va luu duoc PDF da ky", ht2.ma === 200 && Boolean(ht2.than.fileId),
  `HTTP ${ht2.ma} ${JSON.stringify(ht2.than).slice(0, 90)}`);

// Phien dung MOT LAN: dung lai ma phien cu phai bi tu choi, neu khong thi ai chan
// duoc mot yeu cau la ky lai duoc bao nhieu ban tuy thich.
const ht2Lai = await goi(token, "/pades/hoan-tat", {
  phienId: cb2.than.phienId,
  chuKyB64: kyBang(Buffer.from(cb2.than.duLieuCanKyB64, "base64")),
  chungThuDerB64: ht1.than.chungThuDerB64,
});
check("Phien ky dung MOT lan, dung lai bi tu choi", ht2Lai.ma === 400, `HTTP ${ht2Lai.ma}`);

// ---------- 3. PHEP DO QUYET DINH: tai tep ve va xac minh lai ----------
const tep = await fetch(`${API}/files/${ht2.than.fileId}`, { headers: { Authorization: `Bearer ${token}` } });
check("Tai duoc tep da ky ve", tep.ok, `HTTP ${tep.status}`);
const pdf = Buffer.from(await tep.arrayBuffer());
check("Tep tra ve dung dinh dang PDF", pdf.subarray(0, 5).toString() === "%PDF-", pdf.subarray(0, 8).toString());

const bao = xacMinhPades(pdf);
check("Bo xac minh TIM THAY chu ky trong tep", bao.length === 1, `${bao.length} chu ky`);
const b = bao[0];
check("Ket luan NGUYEN_VEN (chung thu tu cap nen chua len TIN_CAY)",
  b?.ketLuan === "NGUYEN_VEN", `${b?.ketLuan}: ${(b?.lyDo || "").slice(0, 70)}`);
check("Doc dung nguoi ky tu trong tep", /Nguy/.test(b?.nguoiKy || ""), b?.nguoiKy);
check("Chu ky phu TOAN BO tep", b?.phuToanBoTep === true);

// Doi mot byte -> phai bat duoc. Thieu ve nay thi moi phep do tren chi chung minh
// "bo xac minh chiu nhan", chua chung minh no phan biet duoc that gia.
const hong = Buffer.from(pdf);
hong[Math.floor(pdf.length / 3)] ^= 0xff;
check("Sua mot byte -> bat duoc la DA SUA", xacMinhPades(hong)[0]?.ketLuan === "DA_SUA");

// ---------- 4. OPENSSL doc lap ----------
const SP = mkdtempSync(join(tmpdir(), "qlcv-tuyen-"));
const s16 = pdf.toString("latin1");
const m = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/.exec(s16);
if (m) {
  const [va, vc, vd, ve] = [+m[1], +m[2], +m[3], +m[4]];
  writeFileSync(`${SP}/noidung.bin`, Buffer.concat([pdf.subarray(va, va + vc), pdf.subarray(vd, vd + ve)]));
  const tho = Buffer.from(s16.slice(va + vc + 1, vd - 1), "hex");
  let L = tho[1]; let k = 2;
  if (L & 0x80) { const n = L & 0x7f; L = 0; for (let i = 0; i < n; i++) L = L * 256 + tho[k++]; }
  writeFileSync(`${SP}/cms.der`, tho.subarray(0, k + L));
  let dat = false; let ra = "";
  try {
    execSync(`openssl cms -verify -inform DER -in "${SP}/cms.der" -content "${SP}/noidung.bin" `
      + `-binary -noverify -out ${process.platform === "win32" ? "NUL" : "/dev/null"}`, { stdio: "pipe" });
    dat = true;
  } catch (e) { ra = String(e.stderr || e.message).split("\n")[0]; }
  check("OPENSSL (ban cai dat doc lap) xac minh duoc chu ky", dat, ra.slice(0, 70));
}
rmSync(SP, { recursive: true, force: true });

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA TUYEN KY PADES TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
