// Theo doi noi nhan va trang thai phat hanh cua cong van di.
//
// Nghi dinh 30/2020/ND-CP: "Noi nhan" la mot DANH SACH, va van thu phai tra loi duoc
// "noi nao chua nhan". Truoc day he thong chi co mot o chu tren hang documents.
//
// Diem dang kiem nhat: dat lai danh sach KHONG duoc lam mat trang thai phat cua
// nhung noi da co ten tu truoc. Xoa sach roi chep lai la mat dau "noi nay da nhan
// roi" chi vi van thu them mot noi thu muoi.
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
const rieng = Date.now() % 1000000;
const today = new Date().toLocaleDateString("vi-VN");

const chung = {
  refNo: `NN/${rieng}`, title: "Cong van theo doi noi nhan", author: cv.user.name,
  recipient: "So Noi vu", summary: "S", date: today, type: "Cong van",
};

// Mot ban DU THAO de kiem chot "chua phat hanh thi chua theo doi duoc"
const DUTHAO = `nn-dt-${rieng}`;
await goi(cv.token, `/documents/outbound/${DUTHAO}`, {
  method: "PUT",
  body: JSON.stringify({ ...chung, id: DUTHAO, refNo: `NNDT/${rieng}`, current_status: "DU_THAO", workflow: [] }),
});

// Mot ban DA PHAT HANH, di dung luong: chuyen vien soan, van thu phat hanh
const DI = `nn-${rieng}`;
await goi(cv.token, `/documents/outbound/${DI}`, {
  method: "PUT",
  body: JSON.stringify({ ...chung, id: DI, current_status: "DU_THAO", workflow: [] }),
});
const taoDi = await goi(vtdv.token, `/documents/outbound/${DI}`, {
  method: "PUT",
  body: JSON.stringify({
    ...chung, id: DI, current_status: "DA_PHAT_HANH", bookEntryNo: `VT/NN/${rieng}`,
    workflow: [{ status: "DA_PHAT_HANH", actor: vtdv.user.name, timestamp: today }],
  }),
});
// Kiem buoc dung du lieu truoc: thieu no thi moi khang dinh sau deu bao 404 va trong
// nhu tinh nang hong, trong khi that ra la ban than bai kiem chua tao duoc ho so.
check("Dung duoc cong van di DA PHAT HANH", taoDi.status === 200, String(taoDi.status));

// ---------- Dat danh sach noi nhan ----------
let r = await goi(vtdv.token, `/documents/${DI}/noi-nhan/dat-danh-sach`, {
  method: "POST",
  body: JSON.stringify({ danhSach: [
    { ten: "So Noi vu", kenh: "DIEN_TU", chinh: true },
    { ten: "So Tai chinh", kenh: "BAN_GIAY" },
    { ten: "UBND huyen A", kenh: "BUU_CHINH" },
  ] }),
});
check("Dat duoc danh sach noi nhan", r.status === 200, String(r.status));

r = await goi(vtdv.token, `/documents/${DI}/noi-nhan/dat-danh-sach`, {
  method: "POST", body: JSON.stringify({ danhSach: [{ ten: "So X" }, { ten: "So X" }] }),
});
check("Ten noi nhan trung nhau -> tu choi", r.status === 400, String(r.status));
r = await goi(vtdv.token, `/documents/${DI}/noi-nhan/dat-danh-sach`, {
  method: "POST", body: JSON.stringify({ danhSach: [{ ten: "  " }] }),
});
check("Noi nhan khong co ten -> tu choi", r.status === 400, String(r.status));
r = await goi(cv.token, `/documents/${DI}/noi-nhan/dat-danh-sach`, {
  method: "POST", body: JSON.stringify({ danhSach: [{ ten: "So Y" }] }),
});
check("Chuyen vien khong dat duoc noi nhan", r.status === 403, String(r.status));

// ---------- Danh dau da gui / da nhan ----------
let ds = await (await goi(vtdv.token, `/documents/${DI}/noi-nhan`)).json();
check("Doc lai du 3 noi nhan", ds.tong === 3, String(ds.tong));
check("Ban dau chua noi nao da gui", ds.daGui === 0, String(ds.daGui));

const noiVu = ds.danhSach.find(x => x.recipient_name === "So Noi vu");
r = await goi(vtdv.token, `/documents/${DI}/noi-nhan/${noiVu.id}`, {
  method: "POST", body: JSON.stringify({ trangThai: "DA_NHAN" }),
});
check("Danh dau mot noi DA NHAN", r.status === 200, String(r.status));

const taiChinh = ds.danhSach.find(x => x.recipient_name === "So Tai chinh");
await goi(vtdv.token, `/documents/${DI}/noi-nhan/${taiChinh.id}`, {
  method: "POST", body: JSON.stringify({ trangThai: "KHONG_GUI_DUOC", ghiChu: "Sai dia chi" }),
});

ds = await (await goi(vtdv.token, `/documents/${DI}/noi-nhan`)).json();
check("Tom tat dem dung da nhan", ds.daNhan === 1, String(ds.daNhan));
check("Tom tat dem dung khong gui duoc", ds.khongGuiDuoc === 1, String(ds.khongGuiDuoc));
const sauNhan = ds.danhSach.find(x => x.recipient_name === "So Noi vu");
check("Noi da nhan co moc thoi gian nhan", Boolean(sauNhan.received_at), sauNhan.received_at || "(trong)");
check("Noi da nhan ghi nguoi xac nhan", Boolean(sauNhan.confirmed_by), sauNhan.confirmed_by || "(trong)");

r = await goi(vtdv.token, `/documents/${DI}/noi-nhan/${noiVu.id}`, {
  method: "POST", body: JSON.stringify({ trangThai: "KHONG_CO_THAT" }),
});
check("Trang thai la -> tu choi", r.status === 400, String(r.status));

// ---------- Dat lai danh sach KHONG duoc mat trang thai da co ----------
r = await goi(vtdv.token, `/documents/${DI}/noi-nhan/dat-danh-sach`, {
  method: "POST",
  body: JSON.stringify({ danhSach: [
    { ten: "So Noi vu", kenh: "DIEN_TU", chinh: true },
    { ten: "So Tai chinh", kenh: "BAN_GIAY" },
    { ten: "UBND huyen A", kenh: "BUU_CHINH" },
    { ten: "So Tu phap", kenh: "DIEN_TU" },
  ] }),
});
check("Them mot noi nhan thu tu", r.status === 200, String(r.status));
ds = await (await goi(vtdv.token, `/documents/${DI}/noi-nhan`)).json();
check("Danh sach nay co 4 noi", ds.tong === 4, String(ds.tong));
check("GIU NGUYEN trang thai DA NHAN cua noi cu",
  ds.danhSach.find(x => x.recipient_name === "So Noi vu")?.delivery_status === "DA_NHAN",
  ds.danhSach.find(x => x.recipient_name === "So Noi vu")?.delivery_status || "");
check("GIU NGUYEN trang thai KHONG GUI DUOC cua noi cu",
  ds.danhSach.find(x => x.recipient_name === "So Tai chinh")?.delivery_status === "KHONG_GUI_DUOC",
  ds.danhSach.find(x => x.recipient_name === "So Tai chinh")?.delivery_status || "");
check("Noi moi them bat dau o CHUA GUI",
  ds.danhSach.find(x => x.recipient_name === "So Tu phap")?.delivery_status === "CHUA_GUI",
  ds.danhSach.find(x => x.recipient_name === "So Tu phap")?.delivery_status || "");

// ---------- Chua phat hanh thi chua theo doi duoc ----------
await goi(vtdv.token, `/documents/${DUTHAO}/noi-nhan/dat-danh-sach`, {
  method: "POST", body: JSON.stringify({ danhSach: [{ ten: "So Z" }] }),
});
const dsDt = await (await goi(vtdv.token, `/documents/${DUTHAO}/noi-nhan`)).json();
r = await goi(vtdv.token, `/documents/${DUTHAO}/noi-nhan/${dsDt.danhSach[0].id}`, {
  method: "POST", body: JSON.stringify({ trangThai: "DA_GUI" }),
});
check("Ban DU THAO chua danh dau da gui duoc", r.status === 409, String(r.status));

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA NOI NHAN TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
