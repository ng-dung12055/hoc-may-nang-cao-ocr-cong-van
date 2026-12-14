// Tab khac dang nhap tai khoan khac thi tab nay KHONG duoc gui loi goi nao nua.
//
// LOI THAT: the nam trong localStorage nen moi tab dung chung mot the. Tab A dang
// nhap Truong phong, tab B dang nhap Lanh dao — the cua B de len the cua A. Tab A van
// hien Truong phong, bam "Duyet & Trinh lanh dao" thi loi goi mang the Lanh dao, may
// chu tra "Vai tro ld khong duoc ghi 'Y kien truong phong' (chi tp)".
//
// Bai kiem chay tren CHINH apiClient.ts (dong goi bang esbuild), voi fetch gia. Do:
// (1) the doi sang tai khoan khac -> loi rieng, KHONG goi fetch; (2) taiKhoanLechVoiTab
// noi dung ai vua dang nhap; (3) cung tai khoan dang nhap lai o tab khac -> van chay;
// (4) tab khac dang xuat -> loi rieng; (5) chinh tab nay dang nhap -> nhan tai khoan
// moi; (6) the khong phai JWT (che do cu, bai kiem cu) -> khong chan gi.
//
// Them, cho mo hinh MOI TRINH DUYET MOT PHIEN: (7) phien theo tab cua ban cu duoc gom
// ve kho chung, kho chung da co phien thi phien chung thang; (8) khong tich "Nho dang
// nhap" thi dong han trinh duyet (mat cookie phien) la het phien.
import {
  LoiDoiTaiKhoan,
  api,
  getToken,
  gomPhienVeKhoChung,
  phienKhongNhoDaQuaLanDongTrinhDuyet,
  setRememberSession,
  setToken,
  taiKhoanLechVoiTab,
} from "./../.build/apiClient.mjs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const taoKho = () => {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
};
globalThis.window = {
  sessionStorage: taoKho(),
  localStorage: taoKho(),
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() { return true; },
};
const TOKEN_KEY = "eoffice.api-token.v1";

// Hu banh quy toi gian: ghi "k=v; ..." thi dat, kem max-age=0 thi xoa — du cho cookie phien.
const banhQuy = new Map();
globalThis.document = {
  get cookie() { return [...banhQuy].map(([k, v]) => `${k}=${v}`).join("; "); },
  set cookie(chuoi) {
    const [k, v = ""] = chuoi.split(";")[0].split("=");
    if (/max-age=0/.test(chuoi)) banhQuy.delete(k.trim());
    else banhQuy.set(k.trim(), v);
  },
};

/** JWT gia: chi phan payload la that (base64url), chu ky khong quan trong o trinh duyet. */
const jwt = payload => {
  const b64 = s => Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.chu-ky`;
};
const theTP = jwt({ sub: 3, role: "tp", name: "Lê Văn C", exp: 9999999999 });
const theTP2 = jwt({ sub: 3, role: "tp", name: "Lê Văn C", exp: 9999999999, iat: 2 });
const theLD = jwt({ sub: 1, role: "ld", name: "Nguyễn Văn A", exp: 9999999999 });

let soLanFetch = 0;
let theDaGui = null;
globalThis.fetch = async (_url, opts = {}) => {
  soLanFetch += 1;
  theDaGui = opts.headers?.Authorization || null;
  return new Response(JSON.stringify({ inbound: [], outbound: [] }), {
    status: 200, headers: { "Content-Type": "application/json" },
  });
};
const batLoi = async viec => {
  try { await viec(); return null; } catch (e) { return e; }
};

// Tab nay dang nhap Truong phong
setToken(theTP);
let loi = await batLoi(() => api.fetchDocuments());
check("Cung tai khoan: loi goi di binh thuong", loi === null && theDaGui === `Bearer ${theTP}`);
check("Chua lech thi khong bao gi", taiKhoanLechVoiTab() === null);

// (1)(2) Tab khac dang nhap Lanh dao: ghi thang vao kho chung, khong qua setToken
window.localStorage.setItem(TOKEN_KEY, theLD);
soLanFetch = 0;
loi = await batLoi(() => api.fetchDocuments());
check("The sang tai khoan khac: nem LoiDoiTaiKhoan", loi instanceof LoiDoiTaiKhoan, loi?.message);
check("The sang tai khoan khac: KHONG goi fetch", soLanFetch === 0);
const lech = taiKhoanLechVoiTab();
check("Bao dung ai vua dang nhap", lech?.ten === "Nguyễn Văn A" && lech?.vaiTro === "ld" && lech?.daDangXuat === false,
  JSON.stringify(lech));

// (3) Cung tai khoan Truong phong dang nhap lai o tab khac (the moi, cung nguoi)
window.localStorage.setItem(TOKEN_KEY, theTP2);
loi = await batLoi(() => api.fetchDocuments());
check("Cung nguoi dang nhap lai o tab khac: van chay", loi === null && theDaGui === `Bearer ${theTP2}`);

// (4) Tab khac dang xuat
window.localStorage.removeItem(TOKEN_KEY);
soLanFetch = 0;
loi = await batLoi(() => api.fetchDocuments());
check("Tab khac dang xuat: nem LoiDoiTaiKhoan, khong goi fetch", loi instanceof LoiDoiTaiKhoan && soLanFetch === 0);
check("Bao la da dang xuat", taiKhoanLechVoiTab()?.daDangXuat === true);

// (5) Chinh tab nay dang nhap Lanh dao: tab nhan tai khoan moi
setToken(theLD);
loi = await batLoi(() => api.fetchDocuments());
check("Chinh tab dang nhap: nhan tai khoan moi, loi goi di", loi === null && theDaGui === `Bearer ${theLD}`);
check("Sau khi tab tu dang nhap thi het lech", taiKhoanLechVoiTab() === null);

// (6) The khong phai JWT: khong chan (giu nguyen hanh vi ma bai kiem phien-het-han dua vao)
setToken("the-1");
window.localStorage.setItem(TOKEN_KEY, "the-2");
loi = await batLoi(() => api.fetchDocuments());
check("The khong doc duoc: khong chan", loi === null && theDaGui === "Bearer the-2");

// (7) Gom phien theo tab cua ban cu ve kho chung
setToken(null);
window.sessionStorage.setItem(TOKEN_KEY, theTP);
window.sessionStorage.setItem("eoffice.session.v1", "tp");
gomPhienVeKhoChung(["eoffice.session.v1"]);
check("Kho chung trong: phien theo tab chuyen sang kho chung",
  window.localStorage.getItem(TOKEN_KEY) === theTP && window.localStorage.getItem("eoffice.session.v1") === "tp");
check("Ban theo tab bi xoa sau khi gom",
  window.sessionStorage.getItem(TOKEN_KEY) === null && window.sessionStorage.getItem("eoffice.session.v1") === null);

window.sessionStorage.setItem(TOKEN_KEY, theLD);
window.sessionStorage.setItem("eoffice.session.v1", "ld");
gomPhienVeKhoChung(["eoffice.session.v1"]);
check("Kho chung da co phien: phien chung thang, ban theo tab bi bo",
  getToken() === theTP && window.localStorage.getItem("eoffice.session.v1") === "tp"
    && window.sessionStorage.getItem(TOKEN_KEY) === null);

// (8) Khong tich "Nho dang nhap": dong han trinh duyet thi het phien
setRememberSession(false);
setToken(theTP);
check("Khong nho: the nam o kho chung, co dau cookie phien",
  window.localStorage.getItem(TOKEN_KEY) === theTP && banhQuy.has("eoffice_phien_trinh_duyet"));
check("Khong nho, trinh duyet chua dong: phien con", phienKhongNhoDaQuaLanDongTrinhDuyet() === false);
banhQuy.clear();  // dong han trinh duyet: cookie phien mat, localStorage con
check("Khong nho, trinh duyet da dong: phai het phien", phienKhongNhoDaQuaLanDongTrinhDuyet() === true);

setRememberSession(true);
setToken(theTP);
banhQuy.clear();
check("Co nho: dong trinh duyet van giu phien", phienKhongNhoDaQuaLanDongTrinhDuyet() === false);
setToken(null);
check("Dang xuat: xoa the khoi kho chung", getToken() === null);

const hong = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - hong.length}/${results.length} PASS`);
process.exitCode = hong.length ? 1 : 0;
