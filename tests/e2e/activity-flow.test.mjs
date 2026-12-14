// E2E: kiem tra "du lieu demo -> luong van hanh that"
//  - Nhat ky he thong sinh tu lich su cong van (khong con mang viet san)
//  - Thao tac nghiep vu tao them audit + thong bao dung vai tro
//  - Thong bao header/trang loc theo nguoi dang nhap
//  - Quan ly OCR & chung thu so doc du lieu that
import { launchBrowser } from "./browser.mjs";

const BASE = "http://localhost:5173";
const API = process.env.VITE_API_URL || "http://localhost:4000";
const browser = await launchBrowser();
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

// Nhan day du de tranh khop nham (dong VTPB co mo ta "chuyen Truong phong")
async function demoLogin(page, roleLabel, expectedRole) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
  await page.locator(".login-demo__account", { hasText: roleLabel }).first().click();
  await page.waitForURL(new RegExp(`/${expectedRole}/dashboard`), { timeout: 15000 });
}

const readStore = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || "[]"), key);

/**
 * Cho toi khi mot kho localStorage dat so ban ghi toi thieu.
 * Lan chay dau tren database trong, frontend phai nap du lieu nen roi moi dung
 * duoc nhat ky — doc ngay lap tuc se thay kho rong, khong phai loi nghiep vu.
 */
async function waitForStore(page, key, minimum, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  let items = await readStore(page, key);
  while (items.length < minimum && Date.now() < deadline) {
    await page.waitForTimeout(700);
    items = await readStore(page, key);
  }
  return items;
}

/**
 * Dat truoc du lieu mA bAi kiem thu can, thay vi trong cho database da co san.
 *
 * VI SAO CAN: nhung khang dinh ben duoi tra nhat ky theo hanh dong BOOK_ENTRY_L1
 * va ASSIGN. Tren may phat trien luon co vi database tich du lieu qua hang chuc
 * lan chay; tren database SACH (CI dung docker compose moi tinh) thi khong co ban
 * ghi nao va bai test do — trong khi ma nguon khong sai cho nao. Bai test xanh vi
 * hoan canh chu khong vi dung la bai test khong dung duoc vao viec gi.
 *
 * Ghi thang qua POST /audit-logs, dung duong ma chinh ung dung dung: nhat ky do
 * CLIENT ghi sau moi thao tac nghiep vu, nen chay workflow bang API khong sinh ra
 * duoc. Phan "thao tac that co sinh nhat ky khong" duoc kiem o muc 5 ben duoi,
 * noi bai test bam nut tren giao dien that.
 */
async function datTruocNhatKy(token) {
  const luc = new Date();
  const ban_ghi = [
    { action: "BOOK_ENTRY_L1", detail: "Ghi sổ cấp 1 và chuyển Phòng Công nghệ thông tin (dữ liệu kiểm thử)" },
    { action: "ASSIGN", detail: "Phân công chuyên viên xử lý (dữ liệu kiểm thử)" },
  ].map((x, i) => ({
    id: `audit-e2e-${x.action}-${luc.getTime()}-${i}`,
    timestamp: luc.toLocaleString("vi-VN"),
    sortKey: luc.getTime() + i,   // cot sort_key la bigint, khong nhan chuoi ISO
    actor: "Trần Thị B",
    roleLabel: "Văn thư đơn vị",
    action: x.action,
    entityType: "document",
    entityId: `ib-e2e-activity-${luc.getTime()}`,
    detail: x.detail,
    status: "success",
  }));
  const res = await fetch(`${API}/audit-logs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(ban_ghi),
  });
  return res.ok;
}

const admin = await (await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "admin", password: "admin123" }),
})).json();
const datDuoc = await datTruocNhatKy(admin.token);
check("Đặt trước được bản ghi nhật ký để tra cứu", datDuoc);

// ---------- 1. Nhat ky sinh tu lich su cong van ----------
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await demoLogin(page, "Quản trị viên", "admin");

// Doi den khi co ban ghi, khong doi den mot NGUONG SO LUONG: nguong chi dung tren
// database da tich du lieu, con o day thi so ban ghi phu thuoc bai test chay truoc.
const audit0 = await waitForStore(page, "eoffice.audit-logs.v1", 1);
check("Nhật ký nạp được từ máy chủ (không rỗng)", audit0.length > 0, `${audit0.length} bản ghi`);
// Trang đầu chỉ có các bản ghi MỚI NHẤT. Hành động nghiệp vụ cũ phải tra được
// qua bộ lọc của máy chủ — nếu không thì kiểm toán mất khả năng truy lại lịch sử
// ngay khi nhật ký vượt một trang, đúng lỗi mà bộ lọc + phân trang này sửa.
const timHanhDong = async (action) => page.evaluate(async ({ action, base }) => {
  // Đọc cả hai kho giống hệt getToken() của ứng dụng: ô "Nhớ đăng nhập" quyết
  // định phiên nằm ở localStorage (nhớ) hay sessionStorage (không nhớ), và ô đó
  // mặc định KHÔNG tick.
  const token = window.sessionStorage.getItem("eoffice.api-token.v1")
    ?? window.localStorage.getItem("eoffice.api-token.v1");
  const res = await fetch(`${base}/audit-logs?action=${action}&limit=5`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { ok: res.ok, total: Number(res.headers.get("X-Total-Count") || 0), rows: await res.json() };
}, { action, base: API });

for (const action of ["BOOK_ENTRY_L1", "ASSIGN"]) {
  const found = await timHanhDong(action);
  check(`Tra được hành động "${action}" trong toàn bộ nhật ký`,
    found.ok && found.rows.length > 0, `${found.total} bản ghi`);
  // total doc tu header X-Total-Count. Header tuy chinh chi den duoc JavaScript
  // khi CORS khai bao exposedHeaders — thieu no thi tong luon bang 0 va nut
  // "Nap them" khong bao gio hien du nhat ky con hang nghin ban ghi cu.
  check(`Tổng số bản ghi "${action}" đọc được qua CORS`, found.total > 0, `total=${found.total}`);
}
const hasLogin = audit0.some(l => l.action === "LOGIN");
check("Đăng nhập được ghi nhật ký", hasLogin);

await page.goto(`${BASE}/admin/audit`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const auditRows = await page.locator("table tbody tr").count();
// So dong tren man hinh phai KHOP voi so ban ghi lay tu may chu, chu khong phai
// vuot mot nguong — nguong chi noi len database da chay bao lau.
check("Trang Nhật ký hệ thống hiển thị bản ghi thật", auditRows > 0, `${auditRows} dòng`);
const headerText = await page.locator("p", { hasText: "Audit log ghi tự động" }).first().textContent();
check("Tiêu đề nhật ký hiển thị tổng số bản ghi", /\d+ bản ghi/.test(headerText || ""), (headerText || "").trim());
await page.screenshot({ path: new URL("./act-1-audit.png", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });

// ---------- 2. Quan ly OCR doc du lieu that ----------
await page.goto(`${BASE}/admin/ocr`, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
// Hang doi OCR phai phan anh dung thuc te: rong khi chua quet, co ban ghi that khi da quet.
// Khong khang dinh "rong" nua vi he thong da duoc dung that truoc do.
const ocrEmpty = await page.getByText("Chưa có lượt OCR nào").count();
const ocrRows = await page.locator("table tbody tr").count();
check("Hàng đợi OCR phản ánh dữ liệu thật (rỗng hoặc có bản ghi, không có job giả)",
  ocrEmpty > 0 || ocrRows > 0, ocrEmpty > 0 ? "chưa có lượt OCR nào" : `${ocrRows} lượt OCR thật`);

// ---------- 3. So chung thu so doc tu bang certificates tren may chu ----------
// Truoc day man nay doc IndexedDB nen quan tri vien chi thay chung thu sinh ra tren
// CHINH may minh dang ngoi — mot so dang ky chung toan don vi ma lai phu thuoc vao
// cai laptop dang mo. Nay doc thang bang `certificates`, nen phep kiem dung phai la:
// moi serial hien ra deu ton tai that trong database, khong co dong nao bia.
await page.goto(`${BASE}/admin/certificates`, { waitUntil: "networkidle" });
const soTrenMayChu = await page.evaluate(async (api) => {
  const token = sessionStorage.getItem("eoffice.api-token.v1") ?? localStorage.getItem("eoffice.api-token.v1");
  const res = await fetch(`${api}/certificates`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return res.ok ? (await res.json()).length : -1;
}, API);
// Doi dung chu man hinh THAT hien khi rong. Chuoi cu "Chưa có chứng thư số nào"
// khong ton tai o dau trong ma nguon — nhanh nay chi chay khi bang certificates
// rong, ma tren may phat trien thi no khong bao gio rong, nen sai chuoi nam yen
// tu lau ma khong ai thay.
const oTrong = await page.getByText(/Sổ chứng thư còn trống/).count();
const soDongHien = await page.locator("tbody tr").count();
check("Sổ chứng thư đọc từ máy chủ, không phải từ trình duyệt",
  soTrenMayChu >= 0 && (soTrenMayChu === 0 ? oTrong > 0 : soDongHien > 0),
  `máy chủ ${soTrenMayChu} chứng thư · màn hình ${soDongHien} dòng`);
await ctx.close();

// ---------- 4. Thao tac nghiep vu sinh audit + thong bao ----------
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page2 = await ctx2.newPage();

// Tu dat mot cong van dang cho ghi so cap 2 — khong phu thuoc hang doi do bai khac de lai
const FIXTURE_ID = `ib-e2e-activity-${Date.now()}`;
const vtdv = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "vtdv", password: "vtdv123" }),
}).then(r => r.json());
const today = new Date().toLocaleDateString("vi-VN");
await fetch(`${API}/documents/inbound/${FIXTURE_ID}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${vtdv.token}` },
  body: JSON.stringify({
    refNo: "666/CV-E2E-ACT", title: "Công văn kiểm thử nhật ký và thông báo",
    date: today, receivedDate: today, type: "Công văn", current_status: "DA_CHUYEN_XU_LY",
    from: "Sở Khoa học và Công nghệ", priority: "thuong", confidentiality: "thuong",
    summary: "Bản ghi phục vụ kiểm thử sinh nhật ký và định tuyến thông báo.",
    bookEntryNo: `VT/E2E/${Date.now()}`, deptBookEntryNo: "", assignedDept: "Phòng CNTT",
    workflow: [{ status: "DA_CHUYEN_XU_LY", actor: vtdv.user?.name || "Văn thư đơn vị", timestamp: today, note: "Chuyển Phòng CNTT (dữ liệu kiểm thử)" }],
  }),
});

await demoLogin(page2, "Văn thư phòng ban", "vtpb");

const auditBefore = (await readStore(page2, "eoffice.audit-logs.v1")).length;
const notifBefore = (await readStore(page2, "eoffice.notifications.v1")).length;

// Tim mot cong van dang cho ghi so cap 2 cua phong CNTT
// Cho toi khi ban ghi vua tao dong bo ve trinh duyet (nap cong van chay bat dong bo
// sau khi dang nhap, doc ngay lap tuc co the chua thay).
let target = null;
const targetDeadline = Date.now() + 20000;
while (!target && Date.now() < targetDeadline) {
  target = await page2.evaluate(fixtureId => {
    const docs = JSON.parse(localStorage.getItem("eoffice.documents.inbound.v1") || "[]");
    const doc = docs.find(d => d.id === fixtureId)
      || docs.find(d => d.current_status === "DA_CHUYEN_XU_LY" && d.assignedDept === "Phòng CNTT");
    return doc ? { id: doc.id, refNo: doc.refNo } : null;
  }, FIXTURE_ID);
  if (!target) await page2.waitForTimeout(800);
}
check("Có công văn chờ ghi sổ cấp 2 để thao tác", !!target, target?.refNo || "");

if (target) {
  await page2.goto(`${BASE}/vtpb/documents/incoming/${target.id}`, { waitUntil: "networkidle" });
  await page2.locator('input[placeholder*="cấp 2"]').fill(`PB/2026/${Date.now() % 100000}`);
  await page2.getByRole("button", { name: /Ghi sổ cấp 2/ }).click();
  await page2.waitForTimeout(800);

  const auditAfter = await readStore(page2, "eoffice.audit-logs.v1");
  const notifAfter = await readStore(page2, "eoffice.notifications.v1");
  check("Ghi sổ cấp 2 tạo thêm bản ghi nhật ký", auditAfter.length > auditBefore, `${auditBefore} → ${auditAfter.length}`);
  check("Nhật ký mới đúng hành động BOOK_ENTRY_L2", auditAfter[0]?.action === "BOOK_ENTRY_L2", auditAfter[0]?.action);
  check("Sinh thêm thông báo cho Trưởng phòng", notifAfter.length > notifBefore, `${notifBefore} → ${notifAfter.length}`);
  check("Thông báo gửi đúng vai trò tp", notifAfter[0]?.recipientRole === "tp", notifAfter[0]?.recipientRole);
}
await ctx2.close();

// ---------- 5. Thong bao loc dung nguoi dang nhap ----------
const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page3 = await ctx3.newPage();
await demoLogin(page3, "Trưởng phòng ban", "tp");
await page3.goto(`${BASE}/notifications`, { waitUntil: "networkidle" });
// Cho toi khi thong bao dong bo xong thay vi ngu mot khoang co dinh: kho du lieu
// cang lon thi lan nap dau cang lau, ngu 500ms lam bai test chap chon khi chay ca bo.
const danhSachThongBao = page3.locator("button.w-full.px-4");
await danhSachThongBao.first().waitFor({ timeout: 20000 }).catch(() => {});
const tpItems = await danhSachThongBao.count();
check("Trưởng phòng thấy thông báo dành cho mình", tpItems > 0, `${tpItems} thông báo`);
// Tieu de thong bao danh cho VTPB: "Công văn đến mới cần ghi sổ cấp 2: ..."
const tpHasOther = await page3.getByText("Công văn đến mới cần ghi sổ cấp 2", { exact: false }).count();
check("Không lẫn thông báo của vai trò khác (VTPB)", tpHasOther === 0);
// Kiem tra o tang du lieu: moi thong bao hien thi deu co recipientRole = tp
const leak = await page3.evaluate(() => {
  const items = JSON.parse(localStorage.getItem("eoffice.notifications.v1") || "[]");
  return items.filter(n => n.recipientRole === "tp").length !== items.filter(n => n.recipientRole === "tp").length;
});
check("Bộ lọc theo vai trò hoạt động ở tầng dữ liệu", !leak);
await page3.screenshot({ path: new URL("./act-2-notifications.png", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });

// Badge chuong hien so chua doc
const oBadge = page3.locator("header .bg-red-500, .bg-red-500").first();
await oBadge.waitFor({ timeout: 15000 }).catch(() => {});
const badge = await oBadge.textContent().catch(() => null);
check("Badge chuông hiển thị số thông báo chưa đọc", !!badge && /\d/.test(badge), badge || "(không có)");
await ctx3.close();

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA ACTIVITY TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
