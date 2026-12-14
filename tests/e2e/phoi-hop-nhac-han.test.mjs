// Chuyen xu ly lien phong, phoi hop nhieu phong, va nhac han tu dong.
//
// Truoc day he thong chi TO MAU ho so qua han tren danh sach — nghia la chi ai mo
// dung man hinh do moi biet, con nguoi can biet nhat lai la nguoi it mo man do nhat.
//
// Diem dang kiem nhat cua nhac han la TINH LUY DANG: ham quet chay lai moi lan API
// khoi dong, ma API khoi dong lai nhieu lan moi ngay luc phat hanh. Khong chong trung
// thi mot ho so qua han sinh hang chuc thong bao giong het, nguoi dung tat het di, va
// lan nhac that cung chim theo.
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

const vtdv = await login("vtdv", "vtdv123");
const cv = await login("chuyenvien", "cv123");
const rieng = Date.now() % 1000000;
const homNay = new Date().toLocaleDateString("vi-VN");
const DEN = `ph-${rieng}`;

await goi(vtdv.token, `/documents/inbound/${DEN}`, {
  method: "PUT",
  body: JSON.stringify({
    id: DEN, refNo: `PH/${rieng}`, title: "Cong van can nhieu phong", from: "So X", summary: "S",
    date: homNay, receivedDate: homNay, type: "Cong van", current_status: "DANG_XU_LY",
    bookEntryNo: `VT/PH/${rieng}`, assignedDept: "Phòng Công nghệ thông tin",
    assignedStaff: cv.user.name, deadline: "01/01/2020", workflow: [],
  }),
});

// ---------- Chuyen xu ly sang phong khac ----------
let r = await goi(vtdv.token, `/documents/${DEN}/chuyen-xu-ly`, {
  method: "POST", body: JSON.stringify({ denPhong: "Phòng Nhân sự" }),
});
check("Chuyen xu ly khong ghi ly do -> tu choi", r.status === 400, String(r.status));

r = await goi(cv.token, `/documents/${DEN}/chuyen-xu-ly`, {
  method: "POST", body: JSON.stringify({ denPhong: "Phòng Nhân sự", lyDo: "Thu" }),
});
check("Chuyen vien khong chuyen xu ly duoc", r.status === 403, String(r.status));

r = await goi(vtdv.token, `/documents/${DEN}/chuyen-xu-ly`, {
  method: "POST", body: JSON.stringify({ denPhong: "Phòng Công nghệ thông tin", lyDo: "Thu" }),
});
check("Chuyen ve chinh phong dang giu -> tu choi", r.status === 409, String(r.status));

r = await goi(vtdv.token, `/documents/${DEN}/chuyen-xu-ly`, {
  method: "POST", body: JSON.stringify({ denPhong: "Phòng Nhân sự", lyDo: "Noi dung thuoc tham quyen nhan su" }),
});
check("DOI CHUNG DUONG: van thu chuyen duoc", r.status === 200, String(r.status));

const sauChuyen = sql(
  `SELECT assigned_dept_name || '|' || COALESCE(assigned_staff_name,'(trong)') `
  + `FROM qlcv.documents WHERE app_id = '${DEN}'`);
check("Ho so sang phong moi", sauChuyen.startsWith("Phòng Nhân sự"), sauChuyen);
// Nguoi xu ly cu thuoc phong cu — de lai thi phong moi thay mot cai ten khong thuoc
// phong minh dang "duoc giao".
check("Nguoi xu ly cu da duoc bo", sauChuyen.endsWith("(trong)"), sauChuyen);

const pc = await (await goi(vtdv.token, `/documents/${DEN}/phoi-hop`)).json();
check("Lich su chuyen ghi lai chang da di",
  pc.lichSuChuyen?.length === 1 && pc.lichSuChuyen[0].den_phong === "Phòng Nhân sự",
  JSON.stringify(pc.lichSuChuyen?.[0] || {}).slice(0, 90));
check("Ly do chuyen duoc luu",
  (pc.lichSuChuyen?.[0]?.ly_do || "").includes("tham quyen nhan su"), pc.lichSuChuyen?.[0]?.ly_do || "");
check("Phong chu tri la phong moi", pc.chuTri === "Phòng Nhân sự", pc.chuTri || "");

// ---------- Phoi hop nhieu phong ----------
r = await goi(vtdv.token, `/documents/${DEN}/phoi-hop`, {
  method: "POST", body: JSON.stringify({ phong: "Phòng Nhân sự" }),
});
check("Phong dang chu tri khong them lam phoi hop", r.status === 409, String(r.status));

r = await goi(vtdv.token, `/documents/${DEN}/phoi-hop`, {
  method: "POST", body: JSON.stringify({ phong: "Phòng Công nghệ thông tin", ghiChu: "Ho tro ky thuat" }),
});
check("Them duoc phong phoi hop", r.status === 200, String(r.status));
r = await goi(vtdv.token, `/documents/${DEN}/phoi-hop`, {
  method: "POST", body: JSON.stringify({ phong: "Phòng Kế hoạch" }),
});
check("Them duoc phong phoi hop thu hai", r.status === 200, String(r.status));

const pc2 = await (await goi(vtdv.token, `/documents/${DEN}/phoi-hop`)).json();
check("Hai phong phoi hop deu duoc ghi", pc2.phoiHop?.length === 2,
  (pc2.phoiHop || []).map(x => x.dept_name).join(", "));
check("Ghi chu phoi hop duoc luu",
  (pc2.phoiHop || []).some(x => (x.note || "").includes("Ho tro ky thuat")));

const bo = pc2.phoiHop[0];
r = await goi(vtdv.token, `/documents/${DEN}/phoi-hop/${bo.id}`, { method: "DELETE" });
check("Bo duoc mot phong phoi hop", r.status === 200, String(r.status));
const pc3 = await (await goi(vtdv.token, `/documents/${DEN}/phoi-hop`)).json();
check("Chi con mot phong phoi hop", pc3.phoiHop?.length === 1, String(pc3.phoiHop?.length));
// Bo phong phoi hop KHONG duoc dung toi phong chu tri
check("Phong chu tri van nguyen", pc3.chuTri === "Phòng Nhân sự", pc3.chuTri || "");

// ---------- Nhac han tu dong ----------
//
// Ho so tren co han 01/01/2020, tuc da qua han rat lau. Quet mot luot roi quet lai:
// lan hai KHONG duoc sinh them thong bao nao cho cung ho so trong cung ngay.
const admin = await login("admin", "admin123");
// Goi qua HTTP chu khong nap module `pg`: ban dau toi dung `pg` va no khong nap
// duoc, nen phan dang kiem nhat cua bo nay BI BO QUA IM LANG va bai kiem van bao
// xanh — dung kieu hong ma khong ai nhin ra.
const lan1 = await (await goi(admin.token, "/admin/nhac-han/quet", { method: "POST" })).json();
const lan2 = await (await goi(admin.token, "/admin/nhac-han/quet", { method: "POST" })).json();
check("Luot quet tim thay ho so toi han/qua han", lan1.soHoSo > 0, `${lan1.soHoSo} ho so`);
check("LUY DANG: quet lai KHONG sinh them thong bao", lan2.soThongBaoMoi === 0,
  `lan 1 tao ${lan1.soThongBaoMoi}, lan 2 tao ${lan2.soThongBaoMoi}`);

r = await goi(vtdv.token, "/admin/nhac-han/quet", { method: "POST" });
check("Chi quan tri vien chay duoc luot quet", r.status === 403, String(r.status));

const soTrung = sql(
  "SELECT COALESCE(max(n),0) FROM (SELECT count(*) AS n FROM qlcv.notifications "
  + "WHERE notification_type = 'DEADLINE_WARNING' AND created_at >= CURRENT_DATE "
  + "GROUP BY reference_entity_id, priority, recipient_user_id) t");
check("Khong ho so nao co qua mot thong bao cung loai trong ngay", soTrung === "1", `toi da ${soTrung}`);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA PHOI HOP/NHAC HAN TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
