// Kiem tra hop nhat quan ly nguoi dung voi bang `users`:
// admin tao tai khoan tren giao dien -> tai khoan do dang nhap duoc ngay.
import { launchBrowser } from "./browser.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = "http://localhost:5173";
const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

const suffix = String(Date.now()).slice(-6);
const NEW_USER = `cvmoi${suffix}`;
const NEW_PASS = `matkhau${suffix}`;

const browser = await launchBrowser();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

// ---------- Dang nhap admin ----------
await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page.locator(".login-demo__account", { hasText: "Quản trị viên" }).first().click();
await page.waitForURL(/admin\/dashboard/, { timeout: 20000 });
await page.waitForTimeout(2500);

await page.goto(`${BASE}/admin/users`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);

// ĐO BẰNG DỮ LIỆU THẬT, không đo bằng một dải chữ.
//
// Bản cũ kiểm sự có mặt của dòng "Đang dùng bảng users trong PostgreSQL" rồi coi đó
// là bằng chứng màn hình đọc từ database. Nhưng dòng đó là chữ viết cứng — nó vẫn
// hiện y nguyên kể cả khi danh sách phía dưới trống trơn hay lấy từ chỗ khác. Và khi
// dải chữ ấy bị gỡ (nó nói chuyện kỹ thuật, không phải việc của người dùng) thì bài
// kiểm đổ, dù màn hình vẫn chạy đúng.
//
// Nay lấy một tên tài khoản CÓ THẬT trong database rồi tìm nó trên màn hình. Trùng
// khớp thì mới thật sự chứng minh dữ liệu đi từ database ra tới mắt người dùng.
const tenTrongDb = execSync(
  'docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "SELECT username FROM qlcv.users WHERE is_active ORDER BY created_at LIMIT 1"',
  { encoding: "utf-8" },
).trim();
const thayTrenMan = tenTrongDb
  ? await page.getByText(tenTrongDb, { exact: false }).count()
  : 0;
check("Man quan ly nguoi dung hien dung tai khoan co trong database",
  Boolean(tenTrongDb) && thayTrenMan > 0, `tim "${tenTrongDb}" tren man: ${thayTrenMan} cho`);

const rowsBefore = await page.locator("tbody tr").count();
check("Hiển thị danh sách tài khoản từ database", rowsBefore >= 6, `${rowsBefore} tài khoản`);

// ---------- Tao tai khoan moi ----------
await page.getByRole("button", { name: /Thêm người dùng|Thêm tài khoản|Tạo tài khoản/ }).first().click();
await page.waitForTimeout(600);

const modalInputs = page.locator('div[role="dialog"] input, .fixed input');
// Thu tu truong: Ho ten, Ten dang nhap, Mat khau, Email...
await page.locator('input').nth(await page.locator('input').count() - 1).waitFor({ timeout: 5000 }).catch(() => {});
const labels = await page.locator("label").allTextContents();
console.log("   các trường trong form:", labels.filter(l => l.includes("*")).slice(0, 8).join(" | "));

async function fillByLabel(labelText, value) {
  // Label va input la anh em ruot trong cung mot div -> dung XPath following-sibling
  const clean = labelText.replace(" *", "");
  const field = page.locator(`xpath=//label[contains(normalize-space(.), "${clean}")]/following-sibling::input[1]`).first();
  await field.fill(value);
}
await fillByLabel("Họ và tên *", `Chuyên viên Mới ${suffix}`);
await fillByLabel("Tên đăng nhập *", NEW_USER);
await fillByLabel("Mật khẩu đăng nhập *", NEW_PASS);
await fillByLabel("Email công vụ *", `${NEW_USER}@stttt.gov.vn`);
await page.screenshot({ path: path.join(DIR, "user-1-form.png") });

await page.getByRole("button", { name: /Lưu|Tạo tài khoản|Thêm/ }).last().click();
await page.waitForTimeout(2500);

const createdMessage = await page.getByText(`Đã tạo tài khoản ${NEW_USER}`, { exact: false }).count();
const formError = await page.locator(".text-red-600, .text-red-700").allTextContents();
check("Giao diện báo tạo tài khoản thành công", createdMessage > 0, formError.filter(Boolean).slice(0,2).join(" | "));
await page.screenshot({ path: path.join(DIR, "user-2-created.png") });
await ctx.close();

// ---------- Tai khoan moi co trong database khong ----------
const dbCount = execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "SELECT count(*) FROM qlcv.users WHERE username='${NEW_USER}';"`,
  { encoding: "utf-8" }).trim();
check("Tài khoản được ghi vào bảng users của PostgreSQL", dbCount === "1", `${dbCount} bản ghi`);

// ---------- Dang nhap bang tai khoan vua tao ----------
const loginRes = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: NEW_USER, password: NEW_PASS }),
});
const loginBody = await loginRes.json();
check("Tài khoản mới đăng nhập được qua API", loginRes.status === 200 && !!loginBody.token,
  loginRes.status === 200 ? `vai trò ${loginBody.user.role}` : loginBody.error);

// ---------- Dang nhap tren giao dien that ----------
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page2 = await ctx2.newPage();
await page2.goto(BASE, { waitUntil: "networkidle" });
await page2.locator('input[placeholder*="tên đăng nhập"]').fill(NEW_USER);
await page2.locator('input[type="password"]').first().fill(NEW_PASS);
await page2.getByRole("button", { name: /Đăng nhập/ }).first().click();
await page2.waitForURL(/\/(cv|vtdv|vtpb|tp|ld|admin)\/dashboard/, { timeout: 20000 }).catch(() => {});
check("Tài khoản mới đăng nhập được trên giao diện", /dashboard/.test(page2.url()), page2.url());
await page2.screenshot({ path: path.join(DIR, "user-3-logged-in.png") });
await ctx2.close();

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA USER TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
