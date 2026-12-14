// Cong van DICH DANH va chuoi ban giao. Goi thang API, khong qua giao dien.
//
// "Mat" va "dich danh" la HAI thu khac nhau, truoc day bi gop lam mot:
//   MAT       do mat cua NOI DUNG — co the mat ma van gui cho ca mot phong.
//   DICH DANH gui cho DUNG MOT NGUOI — mot giay moi hop khong mat van co the
//             dich danh, va chi nguoi do duoc boc.
//
// Muc tieu cua bai nay: chung minh chi nguoi duoc gui moi doc duoc noi dung va mo
// duoc tep, va chi dung nguoi nhan moi xac nhan duoc da nhan. Sai o day khong phai
// loi giao dien — la lo mat cong van mat.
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
const cv = await login("chuyenvien", "cv123");
const ld = await login("lanhdao", "ld123");

const NOI_DUNG_MAT = "NOI DUNG MAT KHONG DUOC LO";
const APP = `dichdanh-e2e-${Date.now()}`;
const soRieng = Date.now() % 1000000;

// ---------- 1. Van thu ghi so mot cong van dich danh ----------
let r = await goi(vtdv.token, `/documents/inbound/${APP}`, {
  method: "PUT",
  body: JSON.stringify({
    id: APP, refNo: `DD-E2E/${soRieng}`, title: "Giay moi hop dich danh",
    from: "So Noi vu", date: "12/08/2026", receivedDate: "12/08/2026",
    type: "Cong van", priority: "thuong", confidentiality: "mat",
    current_status: "MOI_TIEP_NHAN", bookEntryNo: `VT/DD/${soRieng}`,
    contentText: NOI_DUNG_MAT,
    isAddresseeOnly: true, addresseeName: cv.user.name, addresseeUserId: cv.user.id,
    envelopeNo: `PB-${soRieng}`, sealStatus: "NGUYEN_VEN", deliveredBy: "Buu ta Buu dien tinh",
    intakeMode: "sealed_envelope", workflow: [],
  }),
});
check("Van thu ghi so duoc cong van dich danh", r.status === 200, String(r.status));

const layHoSo = async token => {
  const d = await (await goi(token, "/documents")).json();
  return (d.inbound || []).find(x => x.id === APP);
};

// ---------- 2. Ai doc duoc noi dung ----------
const cuaNguoiNhan = await layHoSo(cv.token);
// Nguoi duoc gui phai thay ho so cua minh DU khong duoc phan cong va khong cung
// phong: phong bi dich danh khong di qua buoc phan cong nao ca.
check("Nguoi duoc gui thay ho so", Boolean(cuaNguoiNhan));
check("Nguoi duoc gui doc duoc noi dung", cuaNguoiNhan?.contentText === NOI_DUNG_MAT,
  cuaNguoiNhan?.contentText ? "co noi dung" : "(trong)");

for (const [ten, phien] of [["Van thu", vtdv], ["Lanh dao", ld]]) {
  const h = await layHoSo(phien.token);
  // Van thay HO SO — so cong van den phai lien tuc, mot so den bien mat khoi so
  // con kho giai thich hon nhieu so voi mot dong "noi dung chi nguoi nhan xem duoc".
  check(`${ten} van thay ho so trong so`, Boolean(h));
  check(`${ten} KHONG doc duoc noi dung`, h && !h.contentText && h.noiDungBiChe === true,
    h?.contentText ? "LO NOI DUNG" : "da che");
}

// ---------- 3. Chuoi ban giao ----------
r = await goi(vtdv.token, `/documents/${APP}/ban-giao`, {
  method: "POST",
  body: JSON.stringify({ toName: cv.user.name, toUserId: cv.user.id, note: "Giao tan tay, phong bi con nguyen" }),
});
const chang = await r.json();
check("Ghi duoc mot chang ban giao", r.status === 200 && Boolean(chang.id), String(r.status));

const choNhan = await (await goi(cv.token, "/toi/cho-nhan")).json();
check("Chang moi hien trong hang doi cho nhan cua dung nguoi",
  Array.isArray(choNhan) && choNhan.some(c => c.id === chang.id), `${choNhan.length} chang`);

// Chu ky nhan trong so cong van mat sinh ra de quy trach nhiem; cho nguoi khac bam
// ho la xoa dung cai gia tri ay di.
r = await goi(ld.token, `/ban-giao/${chang.id}/xac-nhan`, { method: "POST", body: JSON.stringify({ ketQua: "DA_NHAN" }) });
check("Nguoi KHAC khong xac nhan nhan thay duoc", r.status === 403, String(r.status));

r = await goi(cv.token, `/ban-giao/${chang.id}/xac-nhan`, {
  method: "POST", body: JSON.stringify({ ketQua: "DA_NHAN", ghiChu: "Da nhan, niem phong nguyen" }),
});
check("Dung nguoi nhan thi xac nhan duoc", r.status === 200, String(r.status));

r = await goi(cv.token, `/ban-giao/${chang.id}/xac-nhan`, { method: "POST", body: JSON.stringify({ ketQua: "DA_NHAN" }) });
check("Khong xac nhan lai duoc lan hai", r.status === 409, String(r.status));

const chuoi = await (await goi(vtdv.token, `/documents/${APP}/ban-giao`)).json();
check("Chuoi ban giao giu duoc chang da xac nhan",
  chuoi.length === 1 && chuoi[0].status === "DA_NHAN" && chuoi[0].received_at,
  chuoi.map(c => `${c.from_name}->${c.to_name}[${c.status}]`).join(" | "));

const conLai = await (await goi(cv.token, "/toi/cho-nhan")).json();
check("Xac nhan xong thi ra khoi hang doi cho nhan",
  !conLai.some(c => c.id === chang.id), `${conLai.length} chang con lai`);

// ---------- 4. Ho so binh thuong khong bi che nham ----------
const APP2 = `thuong-e2e-${Date.now()}`;
await goi(vtdv.token, `/documents/inbound/${APP2}`, {
  method: "PUT",
  body: JSON.stringify({
    id: APP2, refNo: `TH-E2E/${soRieng}`, title: "Cong van thuong",
    from: "So Noi vu", date: "12/08/2026", receivedDate: "12/08/2026",
    type: "Cong van", priority: "thuong", current_status: "MOI_TIEP_NHAN",
    bookEntryNo: `VT/TH/${soRieng}`, contentText: "Noi dung binh thuong", workflow: [],
  }),
});
const d2 = await (await goi(ld.token, "/documents")).json();
const thuong = (d2.inbound || []).find(x => x.id === APP2);
check("Cong van thuong KHONG bi che nham", thuong?.contentText === "Noi dung binh thuong",
  thuong?.contentText || "(trong)");

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA DICH DANH TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
