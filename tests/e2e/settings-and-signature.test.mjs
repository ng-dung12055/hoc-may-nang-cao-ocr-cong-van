// Kiem chung hai tinh nang vua thay the du lieu gia:
//
//  1. Cau hinh he thong: sua tren giao dien -> ghi that vao bang system_settings,
//     trinh duyet moi doc lai duoc, va gia tri THUC SU duoc he thong tuan theo.
//  2. Mau net ky: luu that vao bang user_signatures va dung lai duoc o phien sau.
import { launchBrowser } from "./browser.mjs";
import { execSync } from "node:child_process";

const BASE = "http://localhost:5173";
const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? ` — ${extra}` : ""}`);
};

const sql = statement =>
  execSync(`docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${statement}"`,
    { encoding: "utf-8" }).trim();

const login = (username, password) =>
  fetch(`${API}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  }).then(r => r.json());

const admin = await login("admin", "admin123");
if (!admin.token) { console.error("FAIL: khong dang nhap duoc tai khoan quan tri"); process.exit(1); }

// Dat lai gia tri goc truoc khi bat dau de bai test chay lai duoc nhieu lan
await fetch(`${API}/settings`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
  body: JSON.stringify({ ocr_threshold: 80 }),
});

const browser = await launchBrowser();

// ---------- 1. Sua cau hinh tren giao dien ----------
const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page1 = await ctx1.newPage();
await page1.goto(BASE, { waitUntil: "networkidle" });
await page1.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page1.locator(".login-demo__account", { hasText: "Quản trị viên" }).first().click();
await page1.waitForURL(/admin\/dashboard/, { timeout: 20000 });

await page1.goto(`${BASE}/admin/settings`, { waitUntil: "networkidle" });
await page1.waitForTimeout(1200);

const readsFromServer = await page1.getByText("Ngưỡng độ tin cậy (%)").count()
  .catch(() => 0);
await page1.getByText("Nhận dạng OCR").click();
await page1.waitForTimeout(400);
check("Màn Cấu hình đọc tham số từ máy chủ", readsFromServer > 0 || await page1.getByText("Ngưỡng độ tin cậy (%)").count() > 0);

// Man hinh phai chi ro noi tung tham so duoc dung — khong co cong tac rong
const showsWiring = await page1.getByText("ReceiveDocument", { exact: false }).count();
check("Mỗi tham số hiển thị nơi hệ thống thực sự đọc nó", showsWiring > 0);

const thresholdInput = page1.locator('input[aria-label="Ngưỡng độ tin cậy (%)"]');
await thresholdInput.fill("72");
await page1.getByText(/Lưu \d+ thay đổi/).click();
const savedBanner = page1.getByText(/Đã lưu \d+ thay đổi vào database/);
await savedBanner.waitFor({ timeout: 15000 });
check("Giao diện báo lưu cấu hình thành công", await savedBanner.isVisible(), await savedBanner.innerText());

// ---------- 2. Da ghi that vao PostgreSQL ----------
const stored = sql("SELECT value FROM qlcv.system_settings WHERE key='ocr_threshold';");
check("Giá trị được ghi vào bảng system_settings", stored === "72", `value = ${stored}`);

const auditRows = sql("SELECT count(*) FROM qlcv.audit_logs WHERE action='SETTINGS_UPDATE';");
check("Thay đổi cấu hình được ghi nhật ký", Number(auditRows) > 0, `${auditRows} bản ghi`);
await ctx1.close();

// ---------- 3. Trinh duyet moi doc lai duoc gia tri da luu ----------
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page2 = await ctx2.newPage();
await page2.goto(BASE, { waitUntil: "networkidle" });
await page2.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page2.locator(".login-demo__account", { hasText: "Quản trị viên" }).first().click();
await page2.waitForURL(/admin\/dashboard/, { timeout: 20000 });
await page2.goto(`${BASE}/admin/settings`, { waitUntil: "networkidle" });
await page2.getByText("Nhận dạng OCR").click();
await page2.waitForTimeout(800);
const restored = await page2.locator('input[aria-label="Ngưỡng độ tin cậy (%)"]').inputValue();
check("Trình duyệt mới đọc lại đúng giá trị đã lưu", restored === "72", `hiển thị ${restored}`);
await ctx2.close();

// ---------- 4. Vai tro khac khong sua duoc cau hinh ----------
const cv = await login("chuyenvien", "cv123");
const denied = await fetch(`${API}/settings`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cv.token}` },
  body: JSON.stringify({ ocr_threshold: 10 }),
});
check("Vai trò không phải quản trị viên bị từ chối sửa cấu hình", denied.status === 403, `HTTP ${denied.status}`);

const outOfRange = await fetch(`${API}/settings`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
  body: JSON.stringify({ ocr_threshold: 500 }),
});
check("Giá trị ngoài khoảng cho phép bị chặn", outOfRange.status === 400, `HTTP ${outOfRange.status}`);

// ---------- 5. Cong tac ghi nhat ky co tac dung that ----------
await fetch(`${API}/settings`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
  body: JSON.stringify({ audit_log: false }),
});
await new Promise(resolve => setTimeout(resolve, 11000)); // cho bo nho dem cau hinh het han
const beforeCount = Number(sql("SELECT count(*) FROM qlcv.audit_logs;"));
const skipped = await fetch(`${API}/audit-logs`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
  body: JSON.stringify([{
    id: `audit-test-${Date.now()}`, timestamp: "00:00:00 01/01/2026", sortKey: Date.now(),
    actor: "Kiểm thử", roleLabel: "admin", action: "TEST", entityType: "SYSTEM",
    entityId: "test", detail: "Bản ghi thử khi công tắc nhật ký đang tắt", status: "success",
  }]),
}).then(r => r.json());
const afterCount = Number(sql("SELECT count(*) FROM qlcv.audit_logs;"));
check("Tắt công tắc thì máy chủ thực sự ngừng ghi nhật ký",
  skipped.inserted === 0 && afterCount === beforeCount, `${beforeCount} → ${afterCount} bản ghi`);

await fetch(`${API}/settings`, {
  method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
  body: JSON.stringify({ audit_log: true, ocr_threshold: 80 }),
});

// ---------- 6. Mau net ky luu that ----------
const ld = await login("lanhdao", "ld123");
const PNG_1PX = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const createdSignature = await fetch(`${API}/me/signatures`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ld.token}` },
  body: JSON.stringify({ name: "Nét ký kiểm thử", imageData: PNG_1PX, source: "draw", isDefault: true }),
}).then(r => r.json());
check("Lưu được mẫu nét ký", !!createdSignature.id, createdSignature.error || createdSignature.id);

const inDatabase = sql(`SELECT count(*) FROM qlcv.user_signatures WHERE name='Nét ký kiểm thử';`);
check("Mẫu nét ký nằm trong bảng user_signatures", Number(inDatabase) > 0, `${inDatabase} bản ghi`);

const mine = await fetch(`${API}/me/signatures`, { headers: { Authorization: `Bearer ${ld.token}` } }).then(r => r.json());
check("Đọc lại được mẫu của chính mình", mine.some(item => item.id === createdSignature.id), `${mine.length} mẫu`);

const otherUser = await fetch(`${API}/me/signatures`, { headers: { Authorization: `Bearer ${cv.token}` } }).then(r => r.json());
check("Người khác không thấy mẫu nét ký của mình",
  !otherUser.some(item => item.id === createdSignature.id));

const badImage = await fetch(`${API}/me/signatures`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ld.token}` },
  body: JSON.stringify({ name: "Tệp lạ", imageData: "data:text/html,<script>alert(1)</script>", source: "upload" }),
});
check("Từ chối dữ liệu không phải ảnh PNG/JPG", badImage.status === 400, `HTTP ${badImage.status}`);

if (createdSignature.id) {
  const removed = await fetch(`${API}/me/signatures/${createdSignature.id}`, {
    method: "DELETE", headers: { Authorization: `Bearer ${ld.token}` },
  });
  check("Xóa được mẫu nét ký", removed.status === 200);
}

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA SETTINGS TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
