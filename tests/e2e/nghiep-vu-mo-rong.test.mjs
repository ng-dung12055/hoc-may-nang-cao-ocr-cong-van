// Lien ket van ban, thu hoi cong van da phat hanh, va xin gia han xu ly.
// Goi thang API, khong qua giao dien.
//
// Ba nghiep vu nay deu co mot diem chung: chung SUA hoac GHI THEM len ho so da di
// qua mot moc khong quay lai duoc (da phat hanh, da giao viec). Sai o day khong
// phai loi hien thi — la so cong van ghi lai mot dieu khong dung.
const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

const login = async (username, password) => {
  const r = await fetch(`${API}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return r.json();
};
const goi = (token, path, opt = {}) => fetch(`${API}${path}`, {
  ...opt,
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(opt.headers || {}) },
});

const vtdv = await login("vtdv", "vtdv123");
const tp = await login("truongphong", "tp123");
const cv = await login("chuyenvien", "cv123");

const rieng = Date.now() % 1000000;
const today = new Date().toLocaleDateString("vi-VN");

/** Tao mot cong van de thu nghiem, bang tai khoan duoc phep. */
const taoHoSo = async (token, id, chieu, them) => {
  const r = await goi(token, `/documents/${chieu}/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      id, date: today, type: "Cong van", priority: "thuong", workflow: [], ...them,
    }),
  });
  return r.status;
};

/**
 * Dung mot cong van di DA PHAT HANH, di dung luong nghiep vu.
 *
 * Khong tao thang o trang thai DA_PHAT_HANH duoc: vai tro vtdv KHONG duoc tao cong
 * van di (chi chuyen vien soan), va do la quy tac dung — bai kiem thu phai di theo
 * duong that chu khong lach qua no.
 */
const taoCongVanDaPhatHanh = async (id, refNo) => {
  const chung = {
    refNo, title: "Cong van tra loi", author: cv.user.name, recipient: "So Noi vu",
    summary: "Tra loi cong van den",
  };
  const a = await taoHoSo(cv.token, id, "outbound", { ...chung, current_status: "DU_THAO" });
  const b = await taoHoSo(vtdv.token, id, "outbound", { ...chung, current_status: "DA_PHAT_HANH", bookEntryNo: `VT/DI/${refNo.replace(/\D/g, "")}` });
  return { soanThao: a, phatHanh: b };
};

// ---------- 1. Lien ket cong van den voi cong van tra loi ----------
const DEN = `den-${rieng}`;
const DI = `di-${rieng}`;
const taoDen = await taoHoSo(vtdv.token, DEN, "inbound", {
  refNo: `DEN/${rieng}`, title: "Cong van den can tra loi", from: "So Noi vu",
  receivedDate: today, current_status: "DANG_XU_LY", bookEntryNo: `VT/LK/${rieng}`,
  assignedDept: "Phong Cong nghe thong tin", assignedStaff: cv.user.name,
  deadline: "01/01/2020",
});
const taoDi = await taoCongVanDaPhatHanh(DI, `DI/${rieng}`);
// Kiem ngay buoc dung du lieu: thieu no thi moi khang dinh sau deu bao 404 va
// trong nhu tinh nang hong, trong khi that ra la ban than bai kiem thu chua tao
// duoc ho so.
check("Dung duoc cong van den de thu nghiem", taoDen === 200, String(taoDen));
check("Dung duoc cong van di DA PHAT HANH", taoDi.soanThao === 200 && taoDi.phatHanh === 200,
  `soan ${taoDi.soanThao} · phat hanh ${taoDi.phatHanh}`);

let r = await goi(vtdv.token, `/documents/${DI}/lien-quan`, {
  method: "POST", body: JSON.stringify({ toAppId: DEN, relation: "TRA_LOI", note: "Tra loi cong van den" }),
});
check("Noi duoc cong van di voi cong van den", r.status === 200, String(r.status));

// Nhin tu PHIA CONG VAN DEN cung phai thay — quan he hai chieu, khong phai mot
const tuDen = await (await goi(vtdv.token, `/documents/${DEN}/lien-quan`)).json();
check("Nhin tu cong van den cung thay van ban tra loi",
  Array.isArray(tuDen) && tuDen.some(x => x.app_id === DI && x.relation === "TRA_LOI"),
  `${tuDen.length} quan he`);

r = await goi(vtdv.token, `/documents/${DI}/lien-quan`, {
  method: "POST", body: JSON.stringify({ toAppId: DI, relation: "LIEN_QUAN" }),
});
check("Van ban khong tu lien quan toi chinh no", r.status === 400, String(r.status));

r = await goi(vtdv.token, `/documents/${DI}/lien-quan`, {
  method: "POST", body: JSON.stringify({ toAppId: DEN, relation: "KHONG_CO_THAT" }),
});
check("Loai quan he la khong duoc chap nhan", r.status === 400, String(r.status));

// ---------- 2. Thu hoi cong van da phat hanh ----------
// Lay du lieu tu bang chu khong tin loi khai: doc lai ho so sau khi thu hoi.
r = await goi(vtdv.token, `/documents/${DI}/thu-hoi`, {
  method: "POST", body: JSON.stringify({ loai: "DA_THU_HOI" }),
});
check("Thu hoi ma khong ghi ly do -> tu choi", r.status === 400, String(r.status));

r = await goi(vtdv.token, `/documents/${DI}/thu-hoi`, {
  method: "POST", body: JSON.stringify({ loai: "DA_THU_HOI", lyDo: "Sai can cu phap ly" }),
});
check("Thu hoi co ly do -> chap nhan", r.status === 200, String(r.status));

const sauThuHoi = await (await goi(vtdv.token, "/documents")).json();
const banDi = (sauThuHoi.outbound || []).find(x => x.id === DI);
// Ban da phat hanh KHONG bi xoa: no da ra khoi don vi va ton tai o noi khac roi,
// xoa trong so chi lam so khong khop thuc te.
check("Ban da phat hanh van con trong so", Boolean(banDi));
check("Ho so mang dau da thu hoi", banDi?.recallStatus === "DA_THU_HOI", banDi?.recallStatus || "(trong)");
check("Ly do thu hoi duoc luu", (banDi?.recallReason || "").includes("Sai can cu"), banDi?.recallReason || "(trong)");

// Cong van con trong quy trinh thi sua o dung buoc cua no, khong dung co che nay
const DU_THAO = `dt-${rieng}`;
await taoHoSo(cv.token, DU_THAO, "outbound", {
  refNo: `DT/${rieng}`, title: "Ban du thao", author: cv.user.name,
  recipient: "So Noi vu", summary: "Du thao", current_status: "DU_THAO",
});
r = await goi(vtdv.token, `/documents/${DU_THAO}/thu-hoi`, {
  method: "POST", body: JSON.stringify({ loai: "DA_THU_HOI", lyDo: "Thu" }),
});
check("Khong thu hoi duoc van ban chua phat hanh", r.status === 409, String(r.status));

// Chuyen vien khong duoc thu hoi cong van cua don vi
r = await goi(cv.token, `/documents/${DI}/thu-hoi`, {
  method: "POST", body: JSON.stringify({ loai: "DA_THU_HOI", lyDo: "Thu" }),
});
check("Chuyen vien khong duoc thu hoi", r.status === 403, String(r.status));

// ---------- 3. Xin gia han xu ly ----------
r = await goi(cv.token, `/documents/${DEN}/gia-han`, {
  method: "POST", body: JSON.stringify({ soNgay: 7, lyDo: "Cho so lieu tu don vi khac" }),
});
check("Nguoi xu ly xin gia han duoc", r.status === 200, String(r.status));

r = await goi(cv.token, `/documents/${DEN}/gia-han`, {
  method: "POST", body: JSON.stringify({ soNgay: 999, lyDo: "Qua dai" }),
});
check("So ngay ngoai khoang 1-90 -> tu choi", r.status === 400, String(r.status));

// Chinh nguoi xin khong duoc tu duyet cho minh
r = await goi(cv.token, `/documents/${DEN}/gia-han/duyet`, { method: "POST", body: JSON.stringify({ dongY: true }) });
check("Nguoi xin khong tu duyet duoc", r.status === 403, String(r.status));

const truoc = (await (await goi(vtdv.token, "/documents")).json()).inbound.find(x => x.id === DEN);
r = await goi(tp.token, `/documents/${DEN}/gia-han/duyet`, { method: "POST", body: JSON.stringify({ dongY: true }) });
const kq = await r.json();
check("Truong phong duyet duoc", r.status === 200, String(r.status));
// Cong thang vao han xu ly: giu nguyen han cu roi bat nguoi doc tu cong la cho
// chac chan co nguoi tinh nham.
check("Han xu ly duoc cong them dung 7 ngay", kq.hanMoi === "08/01/2020", `${truoc?.deadline} -> ${kq.hanMoi}`);

r = await goi(tp.token, `/documents/${DEN}/gia-han/duyet`, { method: "POST", body: JSON.stringify({ dongY: true }) });
check("Khong duyet lai duoc lan hai", r.status === 409, String(r.status));


// ---------- 4. Luu nhap nhieu lan phai sinh nhieu PHIEN BAN ----------
//
// Truoc ban sua, so ban lay tu `doc.draftVersion` do trinh duyet gui. Man soan thao
// gui nguyen so cu o moi lan luu nhap (chi tang khi ban bi TRA LAI), nen moi lan sua
// deu danh so 1 va cau ON CONFLICT de len chinh ban truoc — chuyen vien sua nam lan
// thi bon ban dau bien mat, va bang luu vet dung de tra loi "da duyet ban nao" thi
// khong con ban nao ma ke.
const PB = `pb-${rieng}`;
const luuNhap = noi => goi(cv.token, `/documents/outbound/${PB}`, {
  method: "PUT",
  body: JSON.stringify({
    id: PB, refNo: `PB/${rieng}`, title: "Kiem phien ban du thao", author: cv.user.name,
    recipient: "So Noi vu", summary: "S", date: today, type: "Cong van",
    current_status: "DU_THAO", draftingDept: cv.user.dept, content: noi,
    // Gui nguyen so 1 o MOI lan, dung nhu man soan thao that lam
    draftVersion: 1, workflow: [],
  }),
});
for (const noi of ["Ban mot.", "Ban hai da sua khac han.", "Ban ba khac nua."]) {
  const rr = await luuNhap(noi);
  check(`Luu nhap "${noi.slice(0, 12)}"`, rr.status === 200, String(rr.status));
}
const dsPb = await (await goi(cv.token, `/documents/${PB}/phien-ban`)).json();
check("Ba lan sua noi dung -> BA phien ban", dsPb.danhSach?.length === 3,
  (dsPb.danhSach || []).map(v => `${v.version_number}:${v.version_status}`).join(", "));
check("Ban moi nhat la ban dang lam", dsPb.danhSach?.[0]?.version_status === "WORKING",
  dsPb.danhSach?.[0]?.version_status || "");

// Luu lai y HET: khong duoc sinh them ban nao — neu khong thi moi thao tac nghiep vu
// (ghi so, phan cong) deu de mot ban giong het, va bang luu vet thanh vo dung.
await luuNhap("Ban ba khac nua.");
const dsPb2 = await (await goi(cv.token, `/documents/${PB}/phien-ban`)).json();
check("Luu lai noi dung Y HET -> khong sinh them ban", dsPb2.danhSach?.length === 3,
  String(dsPb2.danhSach?.length));

// So sanh hai ban that su khac nhau
const ss = await (await goi(cv.token, `/documents/${PB}/phien-ban/so-sanh?tu=1&den=3`)).json();
check("So sanh hai ban khac nhau -> co thay doi", ss.giongNhau === false,
  `them ${ss.soTuThem}, bo ${ss.soTuBo}`);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA NGHIEP VU MO RONG TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
