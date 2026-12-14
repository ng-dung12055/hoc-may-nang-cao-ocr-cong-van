// Tai khoan do quan tri vien tao PHAI doi mat khau truoc khi lam bat cu viec gi.
//
// VI SAO QUAN TRONG: mat khau do admin dat da di qua tay nguoi khac — trong tin nhan
// ban giao, tren giay, trong tri nho nguoi tao. Chung nao chu tai khoan chua doi thi
// moi thao tac ky so, ghi so, chuyen xu ly duoi ten ho deu khong quy duoc trach
// nhiem cho ai.
//
// PHEP DO QUAN TRONG NHAT o day KHONG phai "man hinh co hien ra khong", ma la
// "GOI THANG API co bi chan khong". Giau man hinh ma khong chan o may chu thi bat
// buoc chi la trang tri — ai biet duong goi API la di tiep binh thuong.
import { execSync } from "node:child_process";

const API = process.env.VITE_API_URL || "http://localhost:4000";
const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();

const dangNhap = async (u, p) => {
  const r = await fetch(`${API}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: u, password: p }),
  });
  return { ma: r.status, than: await r.json().catch(() => ({})) };
};
const goi = async (tk, duong, cach = "GET", than) => {
  const r = await fetch(`${API}${duong}`, {
    method: cach,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
    body: than ? JSON.stringify(than) : undefined,
  });
  return { ma: r.status, than: await r.json().catch(() => ({})) };
};
/** Doc mot truong trong payload cua the, khong kiem chu ky. */
const trongThe = (tk, truong) => {
  const p = tk.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(p, "base64").toString("utf-8"))[truong];
};

// TEN CO DINH, khong gan thoi gian.
//
// Tai khoan khong xoa cung duoc: nhat ky kiem toan tham chieu toi no bang khoa
// ngoai, va do la DUNG — xoa nguoi dung ma mat dau vet ai da lam gi thi so kiem
// toan khong con y nghia. Ten ngau nhien nghia la moi lan chay de lai mot tai khoan
// chet trong bang users. Ten co dinh thi nhieu nhat chi con MOT.
const TEN = "kt-batbuocdoimk";

/** Xoa sach dau vet cua chinh bai kiem — goi ca truoc va sau khi chay. */
const donDep = () => {
  const id = sql(`SELECT id FROM qlcv.users WHERE username = '${TEN}'`);
  if (!id) return;
  // Chi xoa nhat ky CUA TAI KHOAN KIEM THU nay. Day la rac do bai kiem sinh ra,
  // khong phai lich su that cua nguoi dung nao.
  sql(`DELETE FROM qlcv.audit_logs WHERE user_id = '${id}'`);
  sql(`DELETE FROM qlcv.user_roles WHERE user_id = '${id}'`);
  sql(`DELETE FROM qlcv.users WHERE id = '${id}'`);
};
donDep();
const MK_ADMIN_DAT = "TamThoi@2026";
const MK_TU_DAT = "RiengCuaToi@2026";

const admin = await dangNhap("admin", "admin123");
check("Dang nhap quan tri vien", admin.ma === 200, `HTTP ${admin.ma}`);
const tkAdmin = admin.than.token;

// ---------- 1. Admin tao tai khoan cho mot phong ban ----------
const phongId = sql("SELECT id FROM qlcv.departments ORDER BY created_at LIMIT 1") || null;
const tao = await goi(tkAdmin, "/users", "POST", {
  username: TEN, password: MK_ADMIN_DAT, name: "Kiem thu doi mat khau",
  role: "cv", departmentId: phongId || undefined,
});
check("Quan tri vien tao duoc tai khoan cho phong ban", tao.ma === 201,
  `HTTP ${tao.ma} ${JSON.stringify(tao.than).slice(0, 80)}`);

check("Tai khoan moi bi danh dau PHAI DOI mat khau",
  sql(`SELECT must_change_password FROM qlcv.users WHERE username = '${TEN}'`) === "t");

// ---------- 2. Dang nhap lan dau: the phai mang co ----------
const lan1 = await dangNhap(TEN, MK_ADMIN_DAT);
check("Dang nhap duoc bang mat khau admin dat", lan1.ma === 200, `HTTP ${lan1.ma}`);
const tk1 = lan1.than.token;
check("The mang co mustChangePassword", trongThe(tk1, "mustChangePassword") === true,
  String(trongThe(tk1, "mustChangePassword")));
check("Than tra ve cung bao cho biet", lan1.than.user?.mustChangePassword === true);

// ---------- 3. PHEP DO QUYET DINH: goi thang API phai bi CHAN ----------
//
// Khong kiem man hinh, kiem chinh cai ma man hinh dang che. Thieu ve nay thi moi
// phep do tren chi chung minh "co hien canh bao", chua chung minh no chan duoc ai.
for (const [ten, duong, cach] of [
  ["doc danh sach cong van", "/documents?direction=inbound", "GET"],
  ["xin cap so so", "/documents/book-number", "POST"],
  ["doc danh sach nguoi dung", "/users", "GET"],
]) {
  const r = await goi(tk1, duong, cach, cach === "POST" ? { level: 1 } : undefined);
  check(`Khi con no mat khau: ${ten} bi tu choi`, r.ma === 403 && r.than.maLoi === "PHAI_DOI_MAT_KHAU",
    `HTTP ${r.ma} ${r.than.maLoi || r.than.error || ""}`);
}

// Nhung ba tuyen can de doi thi phai MO, neu khong nguoi dung ket cung khong loi ra.
const me = await goi(tk1, "/auth/me");
check("Tuyen /auth/me van mo de con biet minh la ai", me.ma === 200, `HTTP ${me.ma}`);

// ---------- 4. Doi mat khau xong phai duoc di tiep NGAY ----------
const doi = await goi(tk1, "/auth/change-password", "POST", {
  currentPassword: MK_ADMIN_DAT, newPassword: MK_TU_DAT,
});
check("Doi duoc mat khau", doi.ma === 200, `HTTP ${doi.ma} ${doi.than.error || ""}`);
check("Doi xong duoc CAP THE MOI", Boolean(doi.than.token),
  doi.than.token ? "co the moi" : "KHONG co the moi — nguoi dung se ket lai");
check("The moi khong con co", doi.than.token && trongThe(doi.than.token, "mustChangePassword") === false);
check("Co trong database da tat",
  sql(`SELECT must_change_password FROM qlcv.users WHERE username = '${TEN}'`) === "f");

const sauKhiDoi = await goi(doi.than.token, "/documents?direction=inbound");
check("Dung THE MOI thi di tiep duoc", sauKhiDoi.ma === 200, `HTTP ${sauKhiDoi.ma}`);

// The CU van mang co cu nen van bi chan — dung nhu thiet ke, va day la ly do phai
// cap the moi thay vi bao nguoi dung dang nhap lai.
const theCu = await goi(tk1, "/documents?direction=inbound");
check("The CU van bi chan (nen moi phai cap the moi)", theCu.ma === 403, `HTTP ${theCu.ma}`);

// ---------- 5. Admin dat lai mat khau ho -> phai bat co tro lai ----------
const id = sql(`SELECT id FROM qlcv.users WHERE username = '${TEN}'`);
const datLai = await goi(tkAdmin, `/users/${id}`, "PATCH", { password: "AdminDatLai@2026" });
check("Quan tri vien dat lai duoc mat khau", datLai.ma === 200, `HTTP ${datLai.ma}`);
check("Dat lai mat khau thi PHAI DOI lai lan nua",
  sql(`SELECT must_change_password FROM qlcv.users WHERE username = '${TEN}'`) === "t",
  "mat khau admin dat lai cung la mat khau nguoi khac biet");

// Sua thu khac (khong dong toi mat khau) thi KHONG duoc bat co — bat bua se lam
// nguoi dung phai doi mat khau moi lan admin sua so dien thoai.
sql(`UPDATE qlcv.users SET must_change_password = false WHERE username = '${TEN}'`);
await goi(tkAdmin, `/users/${id}`, "PATCH", { phone: "0900000000" });
check("Sua thong tin khac thi KHONG bat doi mat khau",
  sql(`SELECT must_change_password FROM qlcv.users WHERE username = '${TEN}'`) === "f");

// ---------- Don dep ----------
// DELETE la XOA MEM — chi dat is_active = false, khong xoa hang. Dung thiet ke:
// nhat ky kiem toan con tham chieu toi nguoi dung, xoa han la mat dau vet ai da lam
// gi. Ghi lai ky vong nay de sau nay ai doi sang xoa han thi bai kiem len tieng.
await goi(tkAdmin, `/users/${id}`, "DELETE");
check("DELETE la xoa mem, tai khoan chi bi vo hieu hoa",
  sql(`SELECT is_active FROM qlcv.users WHERE username = '${TEN}'`) === "f");

donDep();
check("Da don sach dau vet cua bai kiem",
  sql(`SELECT count(*) FROM qlcv.users WHERE username = '${TEN}'`) === "0");

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA BAT BUOC DOI MAT KHAU TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
