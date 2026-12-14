// Het phien thi phai NOI RA va DUA VE MAN DANG NHAP, khong nhet cau "token" vao dai do.
//
// LOI THAT: the JWT het han sau 8 gio. Nguoi dung bam "Ghi so", may chu tra 401
// "Token khong hop le hoac da het han", va cau do bi nhet vao dai do "May chu khong
// luu thay doi nay" o man cong van. Ho doc thanh loi ghi so, bam lai, lai 401. Ben
// kiem thu ghi nhan thanh nhieu bug o nhieu man, trong khi chi co MOT chuyen: phien
// het ma khong ai noi. Dai do lai song trong DocumentProvider nam tren ca router, nen
// dang nhap lai van thay no.
//
// Bai kiem nay chay tren CHINH apiClient.ts (dong goi bang esbuild), voi fetch gia.
// Do bon dieu: (1) 401 mang ma het phien -> loi rieng, xoa the, phat su kien; (2) 401
// cua dang nhap sai mat khau KHONG bi coi la het phien; (3) nhieu loi goi cung 401
// chi phat MOT su kien; (4) 401 cua the CU sau khi da dang nhap lai khong da phien moi.
import { readFileSync } from "node:fs";
import {
  LoiPhienHetHan,
  SU_KIEN_PHIEN_HET_HAN,
  THONG_BAO_PHIEN_HET_HAN,
  api,
  changeOwnPassword,
  getToken,
  login,
  setToken,
} from "./../.build/apiClient.mjs";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

// ---- Gia lap trinh duyet: hai kho, mot bang su kien, mot fetch ----
const taoKho = () => {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
};
const bangSuKien = new EventTarget();
globalThis.window = {
  sessionStorage: taoKho(),
  localStorage: taoKho(),
  addEventListener: (t, h) => bangSuKien.addEventListener(t, h),
  removeEventListener: (t, h) => bangSuKien.removeEventListener(t, h),
  dispatchEvent: e => bangSuKien.dispatchEvent(e),
};

let soLanBao = 0;
window.addEventListener(SU_KIEN_PHIEN_HET_HAN, () => { soLanBao += 1; });

/**
 * Hang doi phan hoi cho fetch gia. Moi phan tu: { status, body, truocKhiTra? }.
 * `truocKhiTra` chay ngay truoc khi tra phan hoi — de dung canh "the doi giua chung".
 */
const hangDoi = [];
globalThis.fetch = async (_url, opts = {}) => {
  const ke = hangDoi.shift();
  if (!ke) throw new Error("fetch gia: hang doi rong");
  ke.truocKhiTra?.(opts);
  const than = typeof ke.body === "string" ? ke.body : JSON.stringify(ke.body);
  return new Response(than, {
    status: ke.status,
    statusText: ke.statusText || "",
    headers: { "Content-Type": "application/json" },
  });
};

const batLoi = async (viec) => {
  try {
    await viec();
    return null;
  } catch (e) {
    return e;
  }
};

// ---- (1) 401 mang ma het phien ----
setToken("the-1");
hangDoi.push({ status: 401, body: { error: "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại", maLoi: "PHIEN_HET_HAN" } });
let loi = await batLoi(() => api.fetchDepartments());
check("401 co maLoi PHIEN_HET_HAN -> nem LoiPhienHetHan", loi instanceof LoiPhienHetHan, String(loi));
check("Cau loi la cau cho nguoi dung, khong nhac toi token",
  loi?.message === THONG_BAO_PHIEN_HET_HAN && !/token/i.test(loi?.message || ""), String(loi?.message));
check("The bi xoa khoi ca hai kho", getToken() === null, String(getToken()));
check("Phat dung MOT su kien het phien", soLanBao === 1, String(soLanBao));

// ---- (2) 401 cua dang nhap sai mat khau: KHONG phai het phien ----
setToken("the-2");
soLanBao = 0;
hangDoi.push({ status: 401, body: { error: "Tên đăng nhập hoặc mật khẩu không đúng" } });
loi = await batLoi(() => login("ai-do", "sai"));
check("Sai mat khau -> loi thuong, mang dung cau cua may chu",
  !(loi instanceof LoiPhienHetHan) && loi?.message === "Tên đăng nhập hoặc mật khẩu không đúng", String(loi));
check("Sai mat khau KHONG xoa the dang co", getToken() === "the-2", String(getToken()));
check("Sai mat khau KHONG phat su kien het phien", soLanBao === 0, String(soLanBao));

// 401 cua doi mat khau sai mat khau hien tai cung the — nguoi dung dang ngoi truoc o nhap
hangDoi.push({ status: 401, body: { error: "Mật khẩu hiện tại không đúng" } });
loi = await batLoi(() => changeOwnPassword("cu", "moi"));
check("Doi mat khau sai mat khau hien tai -> khong bi da ra, giu nguyen the",
  !(loi instanceof LoiPhienHetHan) && loi?.message === "Mật khẩu hiện tại không đúng"
  && soLanBao === 0 && getToken() === "the-2", `${loi} / ${getToken()}`);

// ---- (3) Nhieu loi goi cung 401: chi MOT su kien ----
setToken("the-3");
soLanBao = 0;
hangDoi.push(
  { status: 401, body: { error: "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại", maLoi: "PHIEN_HET_HAN" } },
  { status: 401, body: { error: "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại", maLoi: "PHIEN_HET_HAN" } },
  { status: 401, body: { error: "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại", maLoi: "PHIEN_HET_HAN" } },
);
const ketQua = await Promise.allSettled([api.fetchDepartments(), api.fetchDirectory(), api.fetchDocuments()]);
check("Ba loi goi cung 401 -> ca ba deu nem LoiPhienHetHan",
  ketQua.every(k => k.status === "rejected" && k.reason instanceof LoiPhienHetHan),
  ketQua.map(k => k.status).join(","));
check("Ba loi goi cung 401 -> chi MOT su kien", soLanBao === 1, String(soLanBao));

// ---- (4) 401 cua the CU sau khi da dang nhap lai: khong da phien moi ----
setToken("the-4");
soLanBao = 0;
hangDoi.push({
  status: 401,
  body: { error: "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại", maLoi: "PHIEN_HET_HAN" },
  // Trong luc loi goi con bay, nguoi dung dang nhap lai: the moi thay the cu
  truocKhiTra: () => setToken("the-5"),
});
loi = await batLoi(() => api.fetchDepartments());
check("401 cua the cu van la LoiPhienHetHan cho noi goi", loi instanceof LoiPhienHetHan, String(loi));
check("...nhung KHONG xoa the moi", getToken() === "the-5", String(getToken()));
check("...va KHONG phat su kien", soLanBao === 0, String(soLanBao));

// ---- May chu ban cu chua gui ma: van nhan ra theo dung cau cu ----
setToken("the-6");
soLanBao = 0;
hangDoi.push({ status: 401, body: { error: "Token không hợp lệ hoặc đã hết hạn" } });
loi = await batLoi(() => api.fetchDepartments());
check("May chu cu (khong co maLoi) -> van nhan ra het phien", loi instanceof LoiPhienHetHan && soLanBao === 1, String(loi));

// ---- Loi khac 401 di duong cu: cau cua may chu, khong dong den phien ----
setToken("the-7");
soLanBao = 0;
hangDoi.push({ status: 409, body: { error: "Số sổ cấp 1 12 đã dùng cho công văn 139/HVN-TCCB trong năm nay" } });
loi = await batLoi(() => api.fetchDepartments());
check("409 -> loi thuong mang cau cua may chu", !(loi instanceof LoiPhienHetHan) && /Số sổ cấp 1/.test(loi?.message || ""), String(loi));
check("409 khong dong den the", getToken() === "the-7" && soLanBao === 0, `${getToken()} / ${soLanBao}`);

hangDoi.push({ status: 500, body: "<html>khong phai json</html>", statusText: "Internal Server Error" });
loi = await batLoi(() => api.fetchDepartments());
check("Than phan hoi khong phai JSON -> roi ve cau mac dinh co ma HTTP", /Lỗi API 500|Internal Server Error/.test(loi?.message || ""), String(loi?.message));

// ---- (5) 401 khi KHONG mang the: chua dang nhap, khong phai het phien ----
//
// LOI THAT (List bug P2 #21): dang xuat xong, man dang nhap hien "Phien lam viec da
// het han". Ham dang xuat xoa the roi moi ghi nhat ky LOGOUT; loi goi ghi nhat ky di
// khong the, may chu tra 401 mang ma het phien, giao dien hieu thanh het phien.
setToken(null);
soLanBao = 0;
hangDoi.push({ status: 401, body: { error: "Chưa đăng nhập", maLoi: "PHIEN_HET_HAN" } });
loi = await batLoi(() => api.fetchDepartments());
check("401 khi khong mang the -> loi thuong mang cau may chu, KHONG phai LoiPhienHetHan",
  !(loi instanceof LoiPhienHetHan) && loi?.message === "Chưa đăng nhập", String(loi));
check("401 khi khong mang the -> KHONG phat su kien het phien", soLanBao === 0, String(soLanBao));

// Va o RoleContext: ghi nhat ky LOGOUT phai TRUOC khi don the, neu khong ban ghi
// khong bao gio toi so va lai sinh dung cai 401 o tren.
const rc = readFileSync("src/app/context/RoleContext.tsx", "utf-8");
const thanLogout = rc.match(/const logout = \(\) => \{[\s\S]*?\n  \};/);
check("Tim thay ham logout trong RoleContext", Boolean(thanLogout));
if (thanLogout) {
  const ghi = thanLogout[0].indexOf("recordAudit(");
  const don = thanLogout[0].indexOf("donPhienTrenMay(");
  check("logout ghi nhat ky TRUOC khi don the", ghi >= 0 && don > ghi, `${ghi} / ${don}`);
}
check("Bo lang nghe het phien bo qua khi khong co nguoi dang dang nhap",
  /if \(!userRef\.current\) return;/.test(rc));

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA PHIEN HET HAN TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
