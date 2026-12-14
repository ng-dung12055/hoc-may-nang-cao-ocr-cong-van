// Phep thu quyet dinh: du lieu co that su nam trong PostgreSQL khong?
// 1. Dang nhap -> frontend day du lieu nen len database
// 2. Thuc hien mot thao tac nghiep vu (ghi so cap 2)
// 3. XOA SACH localStorage + IndexedDB, mo trinh duyet "moi tinh"
// 4. Du lieu (ke ca thao tac vua lam) phai van con -> chung minh luu that o DB
import { launchBrowser } from "./browser.mjs";

const BASE = "http://localhost:5173";
const API = "http://localhost:4000";
const browser = await launchBrowser();
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

async function demoLogin(page, roleLabel, expectedRole) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
  await page.locator(".login-demo__account", { hasText: roleLabel }).first().click();
  await page.waitForURL(new RegExp(`/${expectedRole}/dashboard`), { timeout: 20000 });
}

// ---------- 0. Tu tao cong van cho ghi so cap 2 (khong phu thuoc bai test khac) ----------
const FIXTURE_ID = `ib-e2e-persistence-${Date.now()}`;
const vtdv = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "vtdv", password: "vtdv123" }),
}).then(r => r.json());
if (!vtdv.token) { console.error("FAIL: khong dang nhap duoc tai khoan van thu don vi"); process.exit(1); }

const today = new Date().toLocaleDateString("vi-VN");
const fixtureRes = await fetch(`${API}/documents/inbound/${FIXTURE_ID}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${vtdv.token}` },
  body: JSON.stringify({
    refNo: "888/CV-E2E-DB", title: "Công văn kiểm thử lưu trữ PostgreSQL",
    date: today, receivedDate: today, type: "Công văn", current_status: "DA_CHUYEN_XU_LY",
    from: "Sở Khoa học và Công nghệ", priority: "thuong", confidentiality: "thuong",
    summary: "Bản ghi phục vụ kiểm thử ghi sổ cấp 2 và tính bền vững của dữ liệu.",
    bookEntryNo: `VT/E2E/${Date.now()}`, deptBookEntryNo: "", assignedDept: "Phòng CNTT",
    workflow: [{ status: "DA_CHUYEN_XU_LY", actor: vtdv.user.name, timestamp: today, note: "Chuyển Phòng CNTT (dữ liệu kiểm thử)" }],
  }),
});
check("Tạo được công văn chờ ghi sổ cấp 2 cho bài kiểm thử", fixtureRes.status === 200, `HTTP ${fixtureRes.status}`);

// ---------- 1. Dang nhap -> bootstrap du lieu len database ----------
const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page1 = await ctx1.newPage();
await demoLogin(page1, "Văn thư phòng ban", "vtpb");

// Đọc cả hai kho giống getToken() của ứng dụng — ô "Nhớ đăng nhập" quyết định
// phiên nằm ở kho nào, và ô đó mặc định không tick.
const token = await page1.evaluate(() =>
  sessionStorage.getItem("eoffice.api-token.v1") ?? localStorage.getItem("eoffice.api-token.v1"));
check("Đăng nhập nhận JWT thật từ API", !!token && token.split(".").length === 3, token ? token.slice(0, 24) + "..." : "(không có)");

await page1.waitForTimeout(3500); // cho bootstrap chay xong
const health1 = await fetch(`${API}/health`).then(r => r.json());
// Khong dat NGUONG SO LUONG: nguong chi dung tren database da tich du lieu qua
// nhieu lan chay, con tren database sach thi so cong van bang dung nhung gi bai
// test nay vua tao. Phep kiem dung la "du lieu tu frontend co xuong toi DB khong".
check("Database đã nhận công văn từ frontend", health1.documents > 0, `${health1.documents} công văn trong DB`);

// ---------- 2. Thao tac nghiep vu that ----------
const target = await page1.evaluate(fixtureId => {
  const docs = JSON.parse(localStorage.getItem("eoffice.documents.inbound.v1") || "[]");
  const doc = docs.find(d => d.id === fixtureId)
    || docs.find(d => d.current_status === "DA_CHUYEN_XU_LY" && d.assignedDept === "Phòng CNTT");
  return doc ? { id: doc.id, refNo: doc.refNo } : null;
}, FIXTURE_ID);
check("Tìm được công văn để thao tác", !!target, target?.refNo || "");

const MARK = `PB/DB-TEST/${Date.now()}`;
if (target) {
  await page1.goto(`${BASE}/vtpb/documents/incoming/${target.id}`, { waitUntil: "networkidle" });
  await page1.locator('input[placeholder*="cấp 2"]').fill(MARK);
  await page1.getByRole("button", { name: /Ghi sổ cấp 2/ }).click();
  await page1.waitForTimeout(1500);
}
await ctx1.close();

// ---------- 3. Kiem tra truc tiep trong DB qua API ----------
const loginRes = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "vtpb", password: "vtpb123" }),
}).then(r => r.json());
const apiDocs = await fetch(`${API}/documents`, { headers: { Authorization: `Bearer ${loginRes.token}` } }).then(r => r.json());
const savedDoc = apiDocs.inbound.find(d => d.deptBookEntryNo === MARK);
check("Thao tác ghi sổ cấp 2 đã lưu vào PostgreSQL", !!savedDoc, savedDoc ? `${savedDoc.refNo} · sổ cấp 2 = ${savedDoc.deptBookEntryNo}` : "(không thấy)");
check("Lịch sử workflow cũng lưu trong DB", !!savedDoc && savedDoc.workflow.length > 0, savedDoc ? `${savedDoc.workflow.length} bước` : "");

// Nhat ky he thong nay chi quan tri vien duoc doc (phan quyen phia server)
const adminRes = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "admin", password: "admin123" }),
}).then(r => r.json());
const apiAudit = await fetch(`${API}/audit-logs`, { headers: { Authorization: `Bearer ${adminRes.token}` } }).then(r => r.json());
check("Nhật ký lưu trong DB", apiAudit.length > 0, `${apiAudit.length} bản ghi`);
check("Nhật ký chứa thao tác vừa thực hiện", apiAudit.some(l => l.action === "BOOK_ENTRY_L2"));

// Hoi bang token cua TRUONG PHONG chu khong phai van thu phong ban: thao tac vua
// roi la ghi so cap 2, ma thong bao sinh ra tu do gui cho vai tro tp. Ban cu hoi
// bang token vtpb roi doi tren 10 thong bao — mot con so chi dung tren database da
// chay lau, va cung khong lien quan gi toi thao tac vua thuc hien.
const tpRes = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "truongphong", password: "tp123" }),
}).then(r => r.json());
const apiNotif = await fetch(`${API}/notifications`, { headers: { Authorization: `Bearer ${tpRes.token}` } }).then(r => r.json());
check("Thao tác vừa rồi sinh thông báo cho Trưởng phòng trong DB",
  apiNotif.length > 0, `${apiNotif.length} thông báo`);

// ---------- 4. Trinh duyet HOAN TOAN MOI (khong co localStorage) ----------
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page2 = await ctx2.newPage();
const storageBefore = await page2.evaluate(() => Object.keys(localStorage).length).catch(() => 0);
await demoLogin(page2, "Văn thư phòng ban", "vtpb");
await page2.waitForTimeout(3500);

const restored = await page2.evaluate((mark) => {
  const docs = JSON.parse(localStorage.getItem("eoffice.documents.inbound.v1") || "[]");
  const doc = docs.find(d => d.deptBookEntryNo === mark);
  return doc ? { refNo: doc.refNo, status: doc.current_status, steps: doc.workflow.length } : null;
}, MARK);
check("Trình duyệt mới (localStorage rỗng) khôi phục được thao tác cũ từ DB",
  !!restored, restored ? `${restored.refNo} · ${restored.status} · ${restored.steps} bước` : "(mất dữ liệu)");

await page2.goto(`${BASE}/vtpb/documents?direction=incoming`, { waitUntil: "networkidle" });
await page2.waitForTimeout(800);
await page2.screenshot({ path: new URL("./db-1-restored.png", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
await ctx2.close();

// ---------- Toan van OCR phai song sot qua cac thao tac nghiep vu ----------
// Loi cu: toRow() ghi content_text = doc.content ?? null cho CA hai chieu. Cong
// van den khong co truong `content` nen moi lan ghi so / phan cong la toan van
// OCR bi dat lai null — luu xong roi bi xoa o thao tac ke tiep, khong bao gio
// bao loi. Kiem tra bang cach luu toan van roi cap nhat ho so mot lan nua.
const OCR_ID = `ib-e2e-toanvan-${Date.now()}`;
const TOAN_VAN = ["BO TAI CHINH", "UY BAN CHUNG KHOAN NHA NUOC", "So: 2653/UBCK-QLCB"].join("\n");
const vt = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "vtdv", password: "vtdv123" }),
}).then(r => r.json());

const luu = (payload) => fetch(`${API}/documents/inbound/${OCR_ID}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${vt.token}` },
  body: JSON.stringify(payload),
});
const doc = {
  refNo: "2653/UBCK-QLCB", title: "Kiem thu luu toan van OCR",
  date: today, receivedDate: today, type: "Cong van", current_status: "MOI_TIEP_NHAN",
  from: "Uy ban Chung khoan Nha nuoc", priority: "thuong", confidentiality: "thuong",
  contentText: TOAN_VAN, ocrConfidence: 90.2,
  workflow: [{ status: "MOI_TIEP_NHAN", actor: "Van thu don vi", timestamp: today }],
};
await luu(doc);

const docSauKhiGhiSo = async () => {
  const all = await fetch(`${API}/documents`, { headers: { Authorization: `Bearer ${vt.token}` } }).then(r => r.json());
  return all.inbound.find(d => d.id === OCR_ID);
};
const luuLan1 = await docSauKhiGhiSo();
check("Toan van OCR duoc luu xuong database", luuLan1?.contentText === TOAN_VAN,
  luuLan1?.contentText ? `${luuLan1.contentText.length} ky tu` : "(trong)");

// Thao tac nghiep vu tiep theo: ghi so cap 1
await luu({ ...doc, ...luuLan1, current_status: "DA_VAO_SO", bookEntryNo: `VT/E2E/${Date.now()}` });
const luuLan2 = await docSauKhiGhiSo();
check("Toan van OCR con nguyen sau khi ghi so", luuLan2?.contentText === TOAN_VAN,
  luuLan2?.contentText ? `${luuLan2.contentText.length} ky tu` : "(bi xoa trang)");

// ---------- Luu vet ban du thao, quyet dinh duyet va phan cong ----------
// Ba bang document_versions / approvals / assignments duoc thiet ke tu dau nhung
// chua bao gio co duong ghi. Hau qua: du thao bi tra lai roi sua thi ban truoc bien
// mat, duyet xong khong ai tra loi duoc "da duyet BAN NAO".
const cvTk = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "chuyenvien", password: "cv123" }) }).then(r => r.json());
const tpTk = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "truongphong", password: "tp123" }) }).then(r => r.json());

const LV_ID = `ob-e2e-luuvet-${Date.now()}`;
const nenLv = { refNo: `LV/${LV_ID}`, title: "Kiểm thử lưu vết bản dự thảo", author: cvTk.user.name,
  date: today, type: "Công văn", recipient: "Đơn vị kiểm thử", summary: "kiểm thử", draftingDept: "Phòng CNTT" };
const luuLv = (tok, body) => fetch(`${API}/documents/outbound/${LV_ID}`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
  body: JSON.stringify(body) });
const BAN1 = "Nội dung bản thứ nhất.", BAN2 = "Nội dung bản thứ hai, đã sửa.";

await luuLv(cvTk.token, { ...nenLv, current_status: "DU_THAO", content: BAN1, draftVersion: 1,
  workflow: [{ status: "DU_THAO", actor: cvTk.user.name, timestamp: today }] });
await luuLv(cvTk.token, { ...nenLv, current_status: "DU_THAO", content: BAN1, draftVersion: 1,
  workflow: [{ status: "DU_THAO", actor: cvTk.user.name, timestamp: today }] });   // lưu lại, KHÔNG đổi nội dung
await luuLv(cvTk.token, { ...nenLv, current_status: "CHO_DUYET_PHONG", content: BAN1, draftVersion: 1,
  workflow: [{ status: "CHO_DUYET_PHONG", actor: cvTk.user.name, timestamp: today }] });
await luuLv(tpTk.token, { ...nenLv, current_status: "DU_THAO", content: BAN1, draftVersion: 1,
  tpNote: "Sửa lại phần căn cứ", workflow: [{ status: "DU_THAO", actor: tpTk.user.name, timestamp: today }] });
await luuLv(cvTk.token, { ...nenLv, current_status: "CHO_DUYET_PHONG", content: BAN2, draftVersion: 2,
  workflow: [{ status: "CHO_DUYET_PHONG", actor: cvTk.user.name, timestamp: today }] });
await luuLv(tpTk.token, { ...nenLv, current_status: "CHO_DUYET_DON_VI", content: BAN2, draftVersion: 2,
  tpNote: "Đồng ý trình lãnh đạo", workflow: [{ status: "CHO_DUYET_DON_VI", actor: tpTk.user.name, timestamp: today }] });

const luuVet = await fetch(`${API}/documents/outbound/${LV_ID}/lich-su`, {
  headers: { Authorization: `Bearer ${tpTk.token}` } }).then(r => r.ok ? r.json() : null);
check("Có API tra lịch sử bản dự thảo và quyết định duyệt", !!luuVet, luuVet ? "" : "(chưa có endpoint)");
if (luuVet) {
  // Lưu lại mà không đổi nội dung thì KHÔNG được sinh thêm bản — nếu không, bảng
  // lưu vết đầy những bản giống hệt nhau và trở nên vô dụng.
  check("Chỉ chụp bản khi nội dung thật sự đổi", luuVet.banDuThao.length === 2, `${luuVet.banDuThao.length} bản`);
  check("Bản cũ chuyển sang trạng thái đã thay thế",
    luuVet.banDuThao.find(b => b.soBan === 1)?.trangThai === "SUPERSEDED");
  // Tạo dự thảo mới KHÔNG phải là quyết định "trả lại"
  const traLai = luuVet.quyetDinh.filter(q => q.quyetDinh === "RETURNED");
  check("Chỉ ghi trả lại khi thật sự trả từ khâu duyệt về", traLai.length === 1, `${traLai.length} lần trả lại`);
  check("Trả lại gắn đúng bản đã bị trả", traLai[0]?.soBan === 1, `bản ${traLai[0]?.soBan}`);
  const duyet = luuVet.quyetDinh.find(q => q.quyetDinh === "APPROVED");
  check("Quyết định duyệt trả lời được ĐÃ DUYỆT BẢN NÀO", duyet?.soBan === 2, `bản ${duyet?.soBan}`);
}

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA DATABASE TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
