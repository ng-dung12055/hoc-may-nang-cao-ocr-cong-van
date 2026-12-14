// Luong that tren giao dien: van thu tiep nhan cong van co file dinh kem,
// sau do mo lai ban goc tu MOT TRINH DUYET KHAC (localStorage rong).
import { launchBrowser, chonMuc } from "./browser.mjs";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = "http://localhost:5173";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

// Anh cong van mau (tao anh don gian de upload nhanh, khong can OCR)
const samplePath = path.join(DIR, "ban-goc-ui.png");
writeFileSync(samplePath, Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"));

const browser = await launchBrowser();

async function demoLogin(page, label, role) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
  await page.locator(".login-demo__account", { hasText: label }).first().click();
  await page.waitForURL(new RegExp(`/${role}/dashboard`), { timeout: 20000 });
}

const REF = `FILE-UI/${Date.now() % 100000}`;

// ---------- Trinh duyet 1: tiep nhan cong van kem file ----------
const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page1 = await ctx1.newPage();
await demoLogin(page1, "Văn thư đơn vị", "vtdv");
await page1.waitForTimeout(3000);

await page1.goto(`${BASE}/vtdv/receive`, { waitUntil: "networkidle" });
await page1.locator('input[type="file"]').setInputFiles(samplePath);
await page1.getByText("Bỏ qua OCR, nhập tay").click();           // bo qua OCR cho nhanh
await page1.waitForTimeout(600);

const inputs = page1.locator(".receive-metadata-form input, .receive-metadata-form textarea");
await inputs.nth(0).fill(REF);                                    // So hieu
await inputs.nth(3).fill("Thử nghiệm lưu trữ bản gốc trên máy chủ"); // Trich yeu
await page1.getByText("Xác nhận metadata").click();
await page1.waitForTimeout(500);
await page1.locator('input[placeholder*="Số đến"], .receive-panel input.font-mono').first().fill(`VT/FILE/${Date.now()}`);
// Ô phòng ban giờ đọc từ bảng `departments` chứ không còn là mảng tên viết cứng
// trong ReceiveDocument, nên phải chọn đúng tên có thật trong database seed
// ("Phòng CNTT" chưa bao giờ là một hàng trong bảng đó).
await chonMuc(page1, page1.getByRole("combobox").last(), { label: "Phòng Công nghệ thông tin" });
await page1.getByRole("button", { name: /Ghi sổ cấp 1/ }).click();
await page1.getByText("Tiếp nhận thành công", { exact: false }).waitFor({ timeout: 20000 });
await page1.waitForTimeout(2500);   // cho upload file xong

const created = await page1.evaluate((ref) => {
  const docs = JSON.parse(localStorage.getItem("eoffice.documents.inbound.v1") || "[]");
  const doc = docs.find(d => d.refNo === ref);
  return doc ? { id: doc.id, fileId: doc.fileId, fileName: doc.fileName } : null;
}, REF);
check("Tiếp nhận công văn mới có gắn tệp", !!created, created?.id || "");
check("Tệp được lưu lên máy chủ (có fileId)", !!created?.fileId, created?.fileId || "(chưa có)");
await ctx1.close();

// ---------- Trinh duyet 2: localStorage rong, mo lai ban goc ----------
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page2 = await ctx2.newPage();
await demoLogin(page2, "Văn thư đơn vị", "vtdv");
await page2.waitForTimeout(3500);

const restored = await page2.evaluate((ref) => {
  const docs = JSON.parse(localStorage.getItem("eoffice.documents.inbound.v1") || "[]");
  const doc = docs.find(d => d.refNo === ref);
  return doc ? { id: doc.id, fileId: doc.fileId, fileName: doc.fileName } : null;
}, REF);
check("Trình duyệt mới thấy công văn và tệp từ database", !!restored?.fileId,
  restored ? `${restored.fileName} · fileId ${String(restored.fileId).slice(0, 8)}...` : "(mất)");

if (restored?.id) {
  await page2.goto(`${BASE}/vtdv/documents/incoming/${restored.id}`, { waitUntil: "networkidle" });
  await page2.waitForTimeout(800);
  const button = page2.getByText("Mở bản gốc trên máy chủ", { exact: false });
  check("Trang chi tiết hiện nút mở bản gốc từ máy chủ", await button.count() > 0);
  await page2.screenshot({ path: path.join(DIR, "file-1-detail.png") });
}
await ctx2.close();

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA FILE-UI TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
