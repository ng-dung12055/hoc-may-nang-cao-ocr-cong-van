// Kiem tra phan quyen PHIA SERVER: goi thang API, khong qua giao dien.
// Muc tieu: vai tro sai KHONG the doi trang thai cong van du biet ro endpoint.
const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

async function login(username, password) {
  const r = await fetch(`${API}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return r.json();
}
const authGet = (token, path) => fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
const authPut = (token, path, body) => fetch(`${API}${path}`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify(body),
});

const vtdv = await login("vtdv", "vtdv123");
const cv = await login("chuyenvien", "cv123");
const tp = await login("truongphong", "tp123");
const admin = await login("admin", "admin123");

// ---------- 0. Khong token ----------
const noToken = await fetch(`${API}/documents`);
check("Không có token → 401", noToken.status === 401, String(noToken.status));

// ---------- 1. Tu tao mot cong van dang o DA_CHUYEN_XU_LY de thu phan quyen ----------
// Bai test khong dua vao hang doi co san: dat truoc du lieu can thiet nen chay doc lap duoc.
const FIXTURE_ID = `ib-e2e-authorization-${Date.now()}`;
const today = new Date().toLocaleDateString("vi-VN");
await authPut(vtdv.token, `/documents/inbound/${FIXTURE_ID}`, {
  refNo: "777/CV-E2E-AUTHZ", title: "Công văn kiểm thử phân quyền phía máy chủ",
  date: today, receivedDate: today, type: "Công văn", current_status: "DA_CHUYEN_XU_LY",
  from: "Sở Khoa học và Công nghệ", priority: "thuong", confidentiality: "thuong",
  summary: "Bản ghi phục vụ kiểm thử chặn thao tác sai vai trò.",
  bookEntryNo: `VT/E2E/${Date.now()}`, deptBookEntryNo: "", assignedDept: "Phòng CNTT",
  workflow: [{ status: "DA_CHUYEN_XU_LY", actor: vtdv.user.name, timestamp: today, note: "Chuyển Phòng CNTT (dữ liệu kiểm thử)" }],
});

const docs = await authGet(vtdv.token, "/documents").then(r => r.json());
const target = docs.inbound.find(d => d.id === FIXTURE_ID)
  || docs.inbound.find(d => d.current_status === "DA_CHUYEN_XU_LY");
check("Tìm được công văn để thử phân quyền", !!target, target?.refNo || "");

if (target) {
  // Chuyen vien co gang ghi so cap 2 (quyen cua vtpb)
  const cvAttempt = await authPut(cv.token, `/documents/inbound/${target.id}`,
    { ...target, current_status: "CHO_PHAN_CONG", deptBookEntryNo: "HACK/001" });
  const cvBody = await cvAttempt.json();
  check("Chuyên viên ghi sổ cấp 2 → 403", cvAttempt.status === 403, `${cvAttempt.status} · ${cvBody.error || ""}`);

  // Van thu don vi co gang phan cong chuyen vien (quyen cua tp)
  const vtdvAttempt = await authPut(vtdv.token, `/documents/inbound/${target.id}`,
    { ...target, current_status: "DANG_XU_LY", assignedStaff: "Phạm Thị D" });
  check("Văn thư đơn vị phân công chuyên viên → 403", vtdvAttempt.status === 403, String(vtdvAttempt.status));

  // Kiem tra du lieu KHONG bi thay doi trong database
  const after = await authGet(vtdv.token, "/documents").then(r => r.json());
  const unchanged = after.inbound.find(d => d.id === target.id);
  check("Dữ liệu trong database không bị sửa bởi thao tác trái quyền",
    unchanged.current_status === "DA_CHUYEN_XU_LY" && unchanged.deptBookEntryNo !== "HACK/001",
    `${unchanged.current_status} · sổ cấp 2 = ${unchanged.deptBookEntryNo || "(trống)"}`);
}

// ---------- 2. Quan tri vien khong xu ly cong van nghiep vu ----------
if (target) {
  const adminAttempt = await authPut(admin.token, `/documents/inbound/${target.id}`,
    { ...target, current_status: "CHO_PHAN_CONG" });
  check("Quản trị viên xử lý công văn nghiệp vụ → 403", adminAttempt.status === 403, String(adminAttempt.status));
}

// ---------- 3. Ky so: chi dung nguoi duoc giao (quy tac so 8) ----------
// TU DAT DU LIEU, khong lay van ban co san trong hang doi. Truoc day muc nay doc
// docs.outbound roi tim mot ban ghi dang CHO_KY_SO — tren may phat trien luon co
// vi database da tich du lieu tu nhung lan chay truoc, nhung tren database SACH
// (CI dung docker compose moi tinh) thi khong co ban ghi nao va bai test do, trong
// khi khong co gi sai trong ma nguon ca.
// Nguoi tao phai la CV/TP/LD: van thu don vi chi tao duoc cong van DEN, thu tao
// cong van DI se nhan 403 "Vai trò vtdv không được tạo công văn đi".
const KY_SO_ID = `ob-e2e-authorization-${Date.now()}`;
const taoKySo = await authPut(tp.token, `/documents/outbound/${KY_SO_ID}`, {
  refNo: "778/CV-E2E-AUTHZ", title: "Văn bản kiểm thử chặn ký sai người được giao",
  date: today, type: "Công văn", current_status: "CHO_KY_SO",
  to: "Sở Khoa học và Công nghệ", priority: "thuong", confidentiality: "thuong",
  summary: "Bản ghi phục vụ kiểm thử quy tắc chỉ người được giao mới ký được.",
  assignedSignerRole: "ld", signer: "Trần Văn E",
  workflow: [{ status: "CHO_KY_SO", actor: tp.user.name, timestamp: today, note: "Trình ký (dữ liệu kiểm thử)" }],
});
check("Đặt trước được văn bản chờ ký số", taoKySo.status === 200,
  `HTTP ${taoKySo.status}` + (taoKySo.status === 200 ? "" : ` · ${JSON.stringify(await taoKySo.json())}`));
const sauKhiTao = await authGet(vtdv.token, "/documents").then(r => r.json());
const signable = sauKhiTao.outbound.find(d => d.id === KY_SO_ID)
  || sauKhiTao.outbound.find(d => d.current_status === "CHO_KY_SO");
check("Tìm được văn bản chờ ký số", !!signable, signable ? `${signable.refNo} · giao cho ${signable.signer}` : "");
if (signable) {
  const wrongSigner = signable.assignedSignerRole === "ld" ? tp : cv;
  const signAttempt = await authPut(wrongSigner.token, `/documents/outbound/${signable.id}`,
    { ...signable, current_status: "DA_KY_SO", signer: wrongSigner.user.name });
  const signBody = await signAttempt.json();
  check("Người KHÔNG được giao ký → 403", signAttempt.status === 403, `${signAttempt.status} · ${signBody.error || ""}`);
}

// ---------- 4. Nhat ky he thong chi danh cho quan tri vien ----------
const auditAsCv = await authGet(cv.token, "/audit-logs");
check("Chuyên viên đọc nhật ký hệ thống → 403", auditAsCv.status === 403, String(auditAsCv.status));
const auditAsAdmin = await authGet(admin.token, "/audit-logs");
check("Quản trị viên đọc được nhật ký", auditAsAdmin.status === 200, String(auditAsAdmin.status));

// ---------- 5. Thao tac DUNG quyen van phai chay duoc ----------
if (target) {
  const vtpb = await login("vtpb", "vtpb123");
  const ok = await authPut(vtpb.token, `/documents/inbound/${target.id}`,
    { ...target, current_status: "CHO_PHAN_CONG", deptBookEntryNo: `PB/AUTHZ/${Date.now()}`,
      workflow: [...target.workflow, { status: "CHO_PHAN_CONG", actor: "Nguyễn Thị C", timestamp: "09/08 15:00", note: "Ghi sổ cấp 2" }] });
  check("Văn thư phòng ban ghi sổ cấp 2 → 200 (đúng quyền)", ok.status === 200, String(ok.status));
}

// ---------- 6. Su kien tu choi duoc ghi vao nhat ky ----------
const auditRows = await authGet(admin.token, "/audit-logs").then(r => r.json());
const denials = auditRows.filter(l => l.action === "ACCESS_DENIED");
check("Các lần từ chối được ghi vào nhật ký an ninh", denials.length >= 3, `${denials.length} sự kiện ACCESS_DENIED`);
if (denials[0]) console.log(`   ví dụ: ${denials[0].actor} (${denials[0].roleLabel}) · ${denials[0].detail.slice(0, 90)}`);

// ---------- 7. Mot giay uy quyen chi ky duoc MOT van ban ----------
// Nghi dinh 30: uy quyen ky la theo tung van ban. Truoc day uy quyen chi ton tai
// duoi dang jsonb trong chinh hang cong van nen khong co gi ngan gan cung mot giay
// cho nhieu van ban — goi API hai lan voi cung authorizationRef, ca hai deu 200.
// Nay ban ghi vao bang signing_delegations, chinh rang buoc UNIQUE cua database
// chan, khong phai mot phep kiem trong ma ung dung co the quen goi.
const ld = await login("lanhdao", "ld123");
const GIAY_UY_QUYEN = `UQ-E2E-${Date.now()}`;
const hnay = new Date().toLocaleDateString("vi-VN");
const taoVanBanUyQuyen = (id) => authPut(ld.token, `/documents/outbound/${id}`, {
  refNo: `AUTHZ/${id}`, title: "Kiểm thử ủy quyền ký", author: ld.user.name,
  date: hnay, type: "Công văn", recipient: "Đơn vị kiểm thử", summary: "kiểm thử",
  current_status: "CHO_KY_SO", assignedSignerRole: "tp", signer: tp.user.name,
  signingAuthority: "delegated",
  signingDelegation: {
    authorizationRef: GIAY_UY_QUYEN, delegatedById: "lanhdao", delegatedByName: ld.user.name,
    delegatedToId: "truongphong", delegatedToName: tp.user.name, delegatedToPosition: "Trưởng phòng",
    documentId: id, draftingDept: "Phòng CNTT", scope: "single_document",
    createdAt: hnay, status: "active",
  },
  workflow: [{ status: "CHO_KY_SO", actor: ld.user.name, timestamp: hnay }],
});

const vbA = `ob-uq-a-${Date.now()}`;
const vbB = `ob-uq-b-${Date.now()}`;
const raA = await taoVanBanUyQuyen(vbA);
check("Văn bản đầu tiên nhận được giấy ủy quyền", raA.status === 200, String(raA.status));
const raB = await taoVanBanUyQuyen(vbB);
check("Văn bản thứ hai dùng LẠI giấy đó → 409", raB.status === 409, String(raB.status));
if (raB.status === 409) console.log(`   lý do: ${(await raB.json()).error}`);
// Luu lai chinh van ban A khong duoc coi la dung lai
const raLai = await taoVanBanUyQuyen(vbA);
check("Lưu lại chính văn bản đó vẫn được → 200", raLai.status === 200, String(raLai.status));

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA AUTHZ TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
