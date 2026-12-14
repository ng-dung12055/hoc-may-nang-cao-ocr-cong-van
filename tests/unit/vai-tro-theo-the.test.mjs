// Vai tro hien thi PHAI lay tu the, khong lay tu kho phien.
//
// LOI THAT, do duoc tren he thong dang chay: man hinh hien "Van thu don vi" va mo du
// menu cua vai tro do, nhung the JWT lai mang vai tro cv. Van thu tai anh, cho OCR
// gan hai phut, nhap xong metadata, roi toi buoc ghi so moi nhan 403 "Vai tro cv
// khong duoc tao cong van den". Mat trang cong suc vi mot chuyen le ra biet ngay tu
// luc mo man hinh.
//
// Goc re: vai tro hien thi va vai tro may chu xet la HAI GIA TRI ROI NHAU, ghi o hai
// cho, va doc theo hai duong khac nhau — the tra sessionStorage roi moi toi
// localStorage, con vai tro tra dung mot kho theo co "nho dang nhap". Lech duoc, va
// khong co gi doi chieu nen khi lech thi khong ai biet.
//
// Bai kiem nay dung thang cai bay do: dat the mot vai, kho phien mot vai khac.
import { readFileSync } from "node:fs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

// ---- Gia lap kho cua trinh duyet ----
const taoKho = () => {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
};
globalThis.window = { sessionStorage: taoKho(), localStorage: taoKho() };
globalThis.atob = s => Buffer.from(s, "base64").toString("binary");

const TOKEN_KEY = "eoffice.api-token.v1";

/** Dung mot the JWT that ve hinh dang: ba phan, phan giua la payload base64url. */
const theVoiVaiTro = (role, ten = "Tran Thi B") => {
  const b64 = o => Buffer.from(JSON.stringify(o), "utf-8").toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return [
    b64({ alg: "HS256", typ: "JWT" }),
    b64({ sub: "u1", username: "vtdv", role, name: ten, dept: "VP", iat: 1, exp: 9e9 }),
    "chu-ky-gia-khong-can-dung",
  ].join(".");
};

// ---- Nap ham that tu ma nguon ----
//
// Doc thang tu tep thay vi import: apiClient.ts keo theo ca cay phu thuoc cua ung
// dung. Chi can DUNG MOT ham, va doc no ra tu chinh tep dang chay thi khong the
// kiem nham mot ban sao da cu.
const nguon = readFileSync("src/app/services/apiClient.ts", "utf-8");
// TRICH CA HAI HAM, vi vaiTroTuThe goi docPayloadThe.
//
// Ban dau chi trich mot ham. Khi ba ban giai ma the duoc gop ve mot ham chung thi
// doan trich thieu mat ham do, va bai kiem CHET voi ReferenceError chu khong phai
// truot mot phep do. Toi khong thay ngay vi kiem bang grep dem dong "FAIL" — mot
// tien trinh chet thi khong in dong FAIL nao. Bai hoc: doc MA THOAT, dung dem dong.
const layHam = (ten) => {
  const moc = nguon.indexOf(`function ${ten}(`);
  if (moc < 0) return null;
  const ket = nguon.indexOf(`${String.fromCharCode(10)}}`, moc);
  return ket < 0 ? null : nguon.slice(moc, ket + 2);
};
// docPayload: phan giai ma the dung chung, tach ra khi tab phai so tai khoan cua the
// trong kho voi tai khoan cua chinh no (tab-doi-tai-khoan.test.mjs).
const hamGiaiMa = layHam("docPayload");
const hamPayload = layHam("docPayloadThe");
const hamVaiTro = layHam("vaiTroTuThe");
check("Tim thay docPayload, docPayloadThe va vaiTroTuThe trong ma nguon",
  Boolean(hamGiaiMa) && Boolean(hamPayload) && Boolean(hamVaiTro),
  `${hamGiaiMa ? "" : "thieu docPayload "}${hamPayload ? "" : "thieu docPayloadThe "}${hamVaiTro ? "" : "thieu vaiTroTuThe"}`);
if (!hamGiaiMa || !hamPayload || !hamVaiTro) process.exit(1);

const js = [hamGiaiMa, hamPayload, hamVaiTro].join(String.fromCharCode(10))
  .replace(/: Record<string, unknown> \| null/g, "")
  .replace(/: string \| null/g, "");
const getToken = () =>
  window.sessionStorage.getItem(TOKEN_KEY) ?? window.localStorage.getItem(TOKEN_KEY);
const vaiTroTuThe = new Function("getToken", "atob", `${js}; return vaiTroTuThe;`)(getToken, globalThis.atob);

// ---- Cac phep do ----
window.sessionStorage.setItem(TOKEN_KEY, theVoiVaiTro("vtdv"));
check("Doc dung vai tro tu the", vaiTroTuThe() === "vtdv", String(vaiTroTuThe()));

// DUNG CAI BAY: the mang vai tro cv, dung kich ban da xay ra that.
window.sessionStorage.setItem(TOKEN_KEY, theVoiVaiTro("cv"));
check("The mang cv thi doc ra cv, KHONG theo kho phien",
  vaiTroTuThe() === "cv", String(vaiTroTuThe()));

// The o localStorage cung phai doc duoc — day la duong doc thu hai da gay lech.
window.sessionStorage.removeItem(TOKEN_KEY);
window.localStorage.setItem(TOKEN_KEY, theVoiVaiTro("tp"));
check("Doc duoc the nam o localStorage", vaiTroTuThe() === "tp", String(vaiTroTuThe()));

// Khong co the thi tra null — KHONG doan. Doan sai chinh la dung lai loi nay.
window.localStorage.removeItem(TOKEN_KEY);
check("Khong co the thi tra null", vaiTroTuThe() === null, String(vaiTroTuThe()));

// The rac khong duoc lam do ung dung, cung khong duoc doan bua.
for (const [ten, the] of [
  ["chuoi vo nghia", "khong-phai-jwt"],
  ["thieu phan", "a.b"],
  ["payload khong phai base64", "a.@@@@.c"],
  ["payload khong co truong role", (() => {
    const b64 = o => Buffer.from(JSON.stringify(o), "utf-8").toString("base64").replace(/=+$/, "");
    return ["e30", b64({ sub: "u1" }), "x"].join(".");
  })()],
]) {
  window.sessionStorage.setItem(TOKEN_KEY, the);
  let ra, no = false;
  try { ra = vaiTroTuThe(); } catch { no = true; }
  check(`The hong (${ten}) tra null va khong nem loi`, !no && ra === null, no ? "NEM LOI" : String(ra));
}

// Dau tieng Viet trong ten phai giai ma dung — atob tra chuoi byte, khong phai UTF-8.
window.sessionStorage.setItem(TOKEN_KEY, theVoiVaiTro("ld", "Nguyễn Văn Ánh"));
check("Ten co dau khong lam hong viec doc vai tro", vaiTroTuThe() === "ld", String(vaiTroTuThe()));

// ---- Chot lai o RoleContext: the phai THANG kho phien ----
const ctx = readFileSync("src/app/context/RoleContext.tsx", "utf-8");
check("RoleContext uu tien vai tro tu the",
  /const tuThe = vaiTroTuThe\(\)/.test(ctx) && /tuThe && tuThe in ROLE_LABELS \? tuThe : luuTru/.test(ctx));
check("Lech thi ghi de kho phien cho khop",
  /tuThe !== luuTru/.test(ctx) && /setItem\(SESSION_STORAGE_KEY, tuThe\)/.test(ctx));

// ---- Va o LoginPage: dang nhap hong thi KHONG duoc vao ----
const lp = readFileSync("src/app/components/auth/LoginPage.tsx", "utf-8");
const dn = lp.match(/const handleDemoLogin[\s\S]*?\n  \};/);
check("handleDemoLogin dung han khi may chu tu choi",
  Boolean(dn) && /catch \(loi\)[\s\S]*?return;/.test(dn[0]) && !/catch \{\s*\/\/ Mật khẩu demo/.test(dn[0]));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA VAI TRO THEO THE TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
