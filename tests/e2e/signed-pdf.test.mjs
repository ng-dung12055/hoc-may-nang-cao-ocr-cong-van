// Kiem tra sinh PDF cong van da ky THAT (khong con la khoi HTML tren man hinh):
//  - Lanh dao ky so tren giao dien -> chu ky WebCrypto that
//  - May chu sinh PDF, nhung khoi chu ky + hash SHA-256, luu vao document_files
//  - Tai ve kiem tra: dung dinh dang PDF, co chu tieng Viet co dau, co hash
import { launchBrowser } from "./browser.mjs";
import { execSync } from "node:child_process";
import path from "node:path";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = "http://localhost:5173";
const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

// ---------- Tu tao du lieu kiem thu (khong phu thuoc hang doi co san) ----------
// Bai test tu dat mot cong van dang cho lanh dao ky, nen chay lai bao nhieu lan cung duoc.
const FIXTURE_ID = `ob-e2e-signed-pdf-${Date.now()}`;
const auth = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "lanhdao", password: "ld123" }),
}).then(r => r.json());
if (!auth.token) { console.error("FAIL: khong dang nhap duoc tai khoan lanh dao"); process.exit(1); }

const today = new Date().toLocaleDateString("vi-VN");
const fixtureRes = await fetch(`${API}/documents/outbound/${FIXTURE_ID}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
  body: JSON.stringify({
    refNo: "999/CV-E2E", title: "Công văn kiểm thử quy trình ký số tự động",
    date: today, type: "Công văn", current_status: "CHO_KY_SO", confidentiality: "thuong",
    author: "Phạm Thị D", recipient: "Sở Khoa học và Công nghệ",
    summary: "Bản ghi phục vụ kiểm thử đầu-cuối chức năng ký số và sinh PDF đã ký.",
    content: "Nội dung kiểm thử tự động — xác minh chữ ký số RSA/SHA-256 và bản PDF phát hành.",
    draftVersion: 1, draftingDept: "Phòng CNTT",
    signer: auth.user.name, assignedSignerRole: "ld", assignedSignerId: "lanhdao",
    signingAuthority: "direct",
    workflow: [{ status: "CHO_KY_SO", actor: auth.user.name, timestamp: today, note: "Chuyển ký số (dữ liệu kiểm thử)" }],
  }),
});
check("Tạo được công văn chờ ký cho bài kiểm thử", fixtureRes.status === 200, `HTTP ${fixtureRes.status}`);

const browser = await launchBrowser();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

// ---------- Lanh dao dang nhap va ky so ----------
await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page.locator(".login-demo__account", { hasText: "Lãnh đạo" }).first().click();
await page.waitForURL(/ld\/dashboard/, { timeout: 20000 });
await page.waitForTimeout(3500);

await page.goto(`${BASE}/ld/sign`, { waitUntil: "networkidle" });
await page.getByText("Mở quy trình ký").first().click();
await page.getByRole("button", { name: "Đặt nét ký vào văn bản" }).click();
await page.getByText("Tiếp tục xác thực chứng thư").click();
await page.waitForFunction(() => {
  const btn = [...document.querySelectorAll("button")].find(b => b.textContent.includes("Xác thực khóa ký"));
  return btn && !btn.disabled;
}, { timeout: 30000 });
await page.getByText("Xác thực khóa ký (ký & xác minh nonce)").click();
await page.getByText("Đã xác thực khóa ký", { exact: false }).waitFor({ timeout: 20000 });
await page.getByText("Ký số văn bản (SHA-256 + RSA)").click();
await page.getByText("Đã ký số", { exact: false }).first().waitFor({ timeout: 30000 });
await page.waitForTimeout(2000);

const signed = await page.evaluate(fixtureId => {
  const docs = JSON.parse(localStorage.getItem("eoffice.documents.outbound.v1") || "[]");
  const doc = docs.find(d => d.id === fixtureId && d.digitalSignature);
  return doc ? { id: doc.id, refNo: doc.refNo, hash: doc.digitalSignature.contentHashSha256 } : null;
}, FIXTURE_ID);
check("Ký số thành công trên giao diện", !!signed, signed ? `${signed.refNo}` : "");
if (!signed) { await browser.close(); process.exit(1); }
await ctx.close();

// ---------- May chu sinh PDF ----------
const ld = auth;
const genRes = await fetch(`${API}/documents/outbound/${signed.id}/signed-pdf`, {
  method: "POST", headers: { Authorization: `Bearer ${ld.token}` },
});
const generated = await genRes.json();
check("Máy chủ sinh được PDF đã ký", genRes.status === 200 && !!generated.id, generated.error || `${generated.size} bytes`);

// ---------- Tai ve va kiem tra noi dung ----------
if (generated.id) {
  const download = await fetch(`${API}/files/${generated.id}`, { headers: { Authorization: `Bearer ${ld.token}` } });
  const buffer = Buffer.from(await download.arrayBuffer());
  const outPath = path.join(DIR, "cong-van-da-ky.pdf");
  writeFileSync(outPath, buffer);

  check("Tệp tải về đúng định dạng PDF", buffer.subarray(0, 5).toString() === "%PDF-", buffer.subarray(0, 8).toString());
  check("Content-Type là application/pdf", download.headers.get("content-type")?.includes("pdf"), download.headers.get("content-type"));
  check("Checksum khớp (không bị sửa trên đĩa)", download.headers.get("x-checksum-match") === "true");
  check("Kích thước hợp lý (> 8KB, có nhúng font)", buffer.length > 8000, `${(buffer.length / 1024).toFixed(1)} KB`);

  // Doc noi dung PDF bang pdfjs — chung minh font nhung dung va chu tieng Viet co dau
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfDoc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: false }).promise;
  const meta = await pdfDoc.getMetadata();
  let text = "";
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const pageContent = await (await pdfDoc.getPage(i)).getTextContent();
    text += pageContent.items.map(item => item.str).join(" ") + "\n";
  }
  check("PDF khai báo tiêu đề công văn", (meta.info.Title || "").includes(signed.refNo), meta.info.Title);
  check("Chữ tiếng Việt có dấu hiển thị đúng (font nhúng)", /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/.test(text));
  check("PDF chứa khối chữ ký số", /ĐÃ KÝ SỐ/.test(text) && /RSASSA-PKCS1-v1_5/.test(text));
  check("PDF chứa hash SHA-256 khớp bản ghi chữ ký",
    text.replace(/\s/g, "").includes(signed.hash), signed.hash.slice(0, 16) + "...");
  check("PDF ghi chú hướng dẫn xác minh", /Xác minh chữ ký/.test(text));
  console.log(`   Đã lưu bản PDF để kiểm tra: ${outPath}`);

  // Kiem tra file duoc tro boi issued_file_id
  const issued = execSync(
    `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "SELECT count(*) FROM qlcv.documents d JOIN qlcv.document_files f ON f.id = d.issued_file_id WHERE f.file_role='SIGNED';"`,
    { encoding: "utf-8" }).trim();
  check("Bản phát hành được trỏ bởi documents.issued_file_id", Number(issued) > 0, `${issued} văn bản`);
}

// ---------- Toan ven: sua truong IN TREN BAN PHAT HANH phai lam chu ky vo hieu ----------
// Truoc day payload ky khong phu noi nhan / ngay ban hanh / loai van ban, nen sua
// ba truong nay roi sinh lai PDF thi ban in ra mang noi dung khac ma chu ky van "hop le".
const sqlEscape = value => String(value).replaceAll("'", "''");
const psql = statement =>
  execSync(`docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${statement}"`,
    { encoding: "utf-8" }).trim();

const originalRecipient = psql(
  `SELECT coalesce(recipient_name,'') FROM qlcv.documents WHERE app_id='${sqlEscape(signed.id)}';`);

async function verifyInBrowser() {
  const page2 = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page2.goto(BASE, { waitUntil: "networkidle" });
  await page2.getByText("Tài khoản demo — đăng nhập nhanh").click();
  await page2.locator(".login-demo__account", { hasText: "Lãnh đạo" }).first().click();
  await page2.waitForURL(/ld\/dashboard/, { timeout: 20000 });
  await page2.waitForTimeout(3000);
  await page2.goto(`${BASE}/ld/documents/outgoing/${signed.id}`, { waitUntil: "networkidle" });
  await page2.waitForTimeout(1200);
  const button = page2.getByRole("button", { name: /Xác minh (lại )?chữ ký/ }).first();
  await button.waitFor({ timeout: 15000 });
  await button.click();
  // Chờ tới khi thẻ kết quả hiện ra (xác minh chạy WebCrypto, mất chưa tới 1 giây)
  await page2.getByText(/Chữ ký (HỢP LỆ|KHÔNG HỢP LỆ)/).first().waitFor({ timeout: 15000 });
  const text = await page2.locator("body").innerText();
  await page2.context().close();
  return text;
}

const beforeTamper = await verifyInBrowser();
check("Trước khi sửa: chữ ký hợp lệ", /hợp lệ/i.test(beforeTamper) && !/KHÔNG HỢP LỆ/i.test(beforeTamper));

psql(`UPDATE qlcv.documents SET recipient_name='Cong ty TNHH GIA MAO' WHERE app_id='${sqlEscape(signed.id)}';`);
const afterTamper = await verifyInBrowser();
check("Sửa NƠI NHẬN sau khi ký → chữ ký KHÔNG HỢP LỆ", /KHÔNG HỢP LỆ/i.test(afterTamper));

psql(`UPDATE qlcv.documents SET recipient_name='${sqlEscape(originalRecipient)}' WHERE app_id='${sqlEscape(signed.id)}';`);
const restored = await verifyInBrowser();
check("Khôi phục nơi nhận → chữ ký hợp lệ trở lại", !/KHÔNG HỢP LỆ/i.test(restored));

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA SIGNED-PDF TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
