// Ho so cong viec: lap ho so, ket thuc, nop luu, va tieu huy khi het thoi han.
//
// Nghi dinh 30/2020/ND-CP dieu 28-31 va Luat Luu tru. Ba chot chan tieu huy la phan
// dang kiem nhat, vi tieu huy KHONG quay lai duoc:
//   1. Ho so VINH VIEN khong bao gio tieu huy.
//   2. Chua het thoi han bao quan thi khong de nghi duoc.
//   3. Nguoi de nghi KHAC nguoi duyet.
//
// Bai kiem tu day ngay ket thuc ve qua khu bang SQL de cham toi nhanh "het han" —
// khong the cho 5 nam, ma boi dong ho he thong thi keo theo ca may doi.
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

const cv = await login("chuyenvien", "cv123");
const vtdv = await login("vtdv", "vtdv123");
const ld = await login("lanhdao", "ld123");
const admin = await login("admin", "admin123");
const rieng = Date.now() % 1000000;
const today = new Date().toLocaleDateString("vi-VN");

// Mot cong van de dua vao ho so
const DEN = `hs-e2e-${rieng}`;
await goi(vtdv.token, `/documents/inbound/${DEN}`, {
  method: "PUT",
  body: JSON.stringify({
    id: DEN, refNo: `HSE/${rieng}`, title: "Cong van cho ho so", from: "So X", summary: "S",
    date: today, receivedDate: today, type: "Cong van", current_status: "DANG_XU_LY",
    bookEntryNo: `VT/HSE/${rieng}`, assignedDept: "Phòng Công nghệ thông tin",
    assignedStaff: cv.user.name, deadline: "20/08/2026", workflow: [],
  }),
});

// ---------- Lap ho so ----------
let r = await goi(cv.token, "/ho-so", {
  method: "POST",
  body: JSON.stringify({ fileCode: `HS.E2E.${rieng}`, title: "Ho so vu viec", retention: "NAM_05" }),
});
const hs = await r.json();
check("Chuyen vien lap duoc ho so", r.status === 201, `${r.status} ${hs.file_code || hs.error || ""}`);
check("Ho so gan dung phong cua nguoi lap", hs.dept_name === "Phòng Công nghệ thông tin", hs.dept_name || "");

r = await goi(cv.token, "/ho-so", {
  method: "POST", body: JSON.stringify({ fileCode: `HS.E2E.${rieng}`, title: "Trung ma" }),
});
check("Ma ho so trung trong nam -> tu choi", r.status === 409, String(r.status));
r = await goi(admin.token, "/ho-so", {
  method: "POST", body: JSON.stringify({ fileCode: `AD.${rieng}`, title: "T" }),
});
check("Quan tri vien khong lap ho so nghiep vu", r.status === 403, String(r.status));

// ---------- Vong doi ----------
r = await goi(cv.token, `/ho-so/${hs.id}/ket-thuc`, { method: "POST" });
check("Ho so RONG khong ket thuc duoc", r.status === 409, String(r.status));

r = await goi(cv.token, `/ho-so/${hs.id}/van-ban`, { method: "POST", body: JSON.stringify({ appId: DEN }) });
check("Dua van ban vao ho so", r.status === 200, String(r.status));
const chiTiet = await (await goi(cv.token, `/ho-so/${hs.id}`)).json();
check("Ho so hien du van ban", chiTiet.vanBan?.length === 1, `${chiTiet.vanBan?.length}`);

r = await goi(cv.token, `/ho-so/${hs.id}/ket-thuc`, { method: "POST" });
check("Ket thuc ho so co van ban", r.status === 200, String(r.status));
r = await goi(cv.token, `/ho-so/${hs.id}/van-ban`, { method: "POST", body: JSON.stringify({ appId: DEN }) });
check("Ho so da ket thuc KHONG nhan them van ban", r.status === 409, String(r.status));
r = await goi(cv.token, `/ho-so/${hs.id}/nop-luu`, { method: "POST" });
check("Chuyen vien khong duoc nop luu", r.status === 403, String(r.status));
r = await goi(vtdv.token, `/ho-so/${hs.id}/nop-luu`, { method: "POST" });
check("Van thu nop luu duoc", r.status === 200, String(r.status));

// ---------- Ba chot chan tieu huy ----------
r = await goi(vtdv.token, `/ho-so/${hs.id}/de-nghi-tieu-huy`, {
  method: "POST", body: JSON.stringify({ lyDo: "Thu" }),
});
check("CHUA het thoi han -> khong de nghi tieu huy duoc", r.status === 409, String(r.status));
r = await goi(vtdv.token, `/ho-so/${hs.id}/de-nghi-tieu-huy`, { method: "POST", body: JSON.stringify({}) });
check("De nghi tieu huy khong ghi ly do -> tu choi", r.status === 400, String(r.status));

// Ho so VINH VIEN de doi chung chot 1
const hv = await (await goi(cv.token, "/ho-so", {
  method: "POST",
  body: JSON.stringify({ fileCode: `HS.VV.${rieng}`, title: "Vinh vien", retention: "VINH_VIEN" }),
})).json();
await goi(cv.token, `/ho-so/${hv.id}/van-ban`, { method: "POST", body: JSON.stringify({ appId: DEN }) });
await goi(cv.token, `/ho-so/${hv.id}/ket-thuc`, { method: "POST" });
await goi(vtdv.token, `/ho-so/${hv.id}/nop-luu`, { method: "POST" });

// Day ngay ket thuc ve qua khu de cham nhanh nhanh "het han"
// Dung psql trong container, giong cac bo e2e khac — khong them phu thuoc `pg`
// vao goi ung dung chi de chay kiem thu.
execSync(
  "docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "
  + `"UPDATE qlcv.work_files SET closed_at = CURRENT_DATE - INTERVAL '6 years' `
  + `WHERE id IN ('${hs.id}', '${hv.id}');"`,
  { encoding: "utf-8" },
);

r = await goi(vtdv.token, `/ho-so/${hv.id}/de-nghi-tieu-huy`, {
  method: "POST", body: JSON.stringify({ lyDo: "Thu" }),
});
check("Ho so VINH VIEN -> khong tieu huy du da qua 6 nam", r.status === 409, String(r.status));

r = await goi(vtdv.token, `/ho-so/${hs.id}/de-nghi-tieu-huy`, {
  method: "POST", body: JSON.stringify({ lyDo: "Het thoi han bao quan" }),
});
check("Het han -> de nghi tieu huy duoc", r.status === 200, String(r.status));
r = await goi(vtdv.token, `/ho-so/${hs.id}/duyet-tieu-huy`, {
  method: "POST", body: JSON.stringify({ dongY: true }),
});
check("Van thu khong duoc duyet tieu huy (chi lanh dao)", r.status === 403, String(r.status));

// Lanh dao tu de nghi roi tu duyet -> chan. Nhung phai RUT duoc, khong thi ho so ket.
await goi(ld.token, `/ho-so/${hs.id}/duyet-tieu-huy`, { method: "POST", body: JSON.stringify({ dongY: false }) });
await goi(ld.token, `/ho-so/${hs.id}/de-nghi-tieu-huy`, {
  method: "POST", body: JSON.stringify({ lyDo: "LD tu de nghi" }),
});
r = await goi(ld.token, `/ho-so/${hs.id}/duyet-tieu-huy`, { method: "POST", body: JSON.stringify({ dongY: true }) });
check("Nguoi de nghi KHONG tu duyet tieu huy duoc", r.status === 403, String(r.status));
r = await goi(ld.token, `/ho-so/${hs.id}/duyet-tieu-huy`, { method: "POST", body: JSON.stringify({ dongY: false }) });
check("Nhung nguoi de nghi TU RUT duoc (khong thi ho so ket vinh vien)", r.status === 200, String(r.status));

// Doi chung duong: nguoi khac duyet thi tieu huy duoc
await goi(vtdv.token, `/ho-so/${hs.id}/de-nghi-tieu-huy`, {
  method: "POST", body: JSON.stringify({ lyDo: "Het thoi han bao quan" }),
});
r = await goi(ld.token, `/ho-so/${hs.id}/duyet-tieu-huy`, { method: "POST", body: JSON.stringify({ dongY: true }) });
const k = await r.json();
check("DOI CHUNG DUONG: nguoi khac duyet -> tieu huy duoc",
  r.status === 200 && k.trangThai === "DA_TIEU_HUY", JSON.stringify(k));

// Hang du lieu KHONG bi xoa: so phai tra loi duoc "ho so ay dau roi"
const sau = await (await goi(vtdv.token, `/ho-so/${hs.id}`)).json();
check("Hang ho so VAN CON sau khi tieu huy", sau.status === "DA_TIEU_HUY", sau.status || sau.error || "");
check("Con ghi ai duyet tieu huy", Boolean(sau.destroy_decided_by), sau.destroy_decided_by || "(trong)");
check("Van con danh sach van ban trong ho so", sau.vanBan?.length === 1, `${sau.vanBan?.length}`);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA HO SO CONG VIEC TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
