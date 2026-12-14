// Van thu sua chu OCR doc sai thi man hinh phai hien BAN DA SUA.
//
// Loi that: khi may chu tra ve bo cuc theo toa do (`khoi.complete`), man hinh dung
// hoan toan tu cac KHOI toa do va bo qua han chuoi `text`. Ma cac khoi ay la chu may
// doc ra luc OCR, khong duoc sua theo. Ket qua: van thu sua mot chu doc sai, bam
// "Luu chinh sua", man hinh van hien y nguyen chu cu.
//
// Day la kieu hong nguy hiem nhat o khau tiep nhan: ho tin la da sua xong va di lam
// viec khac. Ho so mang ban da sua trong contentText ma khong ai doc duoc, con cai
// hien ra — ca luc tiep nhan lan o man chi tiet ve sau — van la ban sai. Tra cuu tim
// thay ban dung, nguoi doc thay ban sai.
//
// Kiem CA HAI cho, vi hai cho dung hai duong du lieu khac nhau:
//   - luc tiep nhan  -> `ocrLayout` trong state
//   - man chi tiet   -> `contentLayout` doc tu database
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { launchBrowser, chonMuc } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const TEP = "data/congvan/2021_01_25_so_139_nop-bao-cao-kq-cong-tac.jpg";
// Dau moc phai la chuoi khong the co san trong bat ky ban OCR nao.
const MOC = `SUATAY${Date.now().toString().slice(-8)}`;

const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};

// ĐIỀU KIỆN CHẠY — thiếu thì BỎ QUA, không đổ giữa chừng.
//
// Bài này cần hai thứ không có sẵn ở mọi nơi: ảnh công văn thật (nằm trong data/,
// đã gitignore vì là dữ liệu riêng) và dịch vụ OCR (CI chỉ dựng postgres + api).
// Thiếu mà cứ chạy thì CI đỏ ở MỌI commit vì lý do chẳng liên quan gì tới thay đổi
// — rồi chẳng mấy ai còn nhìn màu đỏ nữa, và đúng lúc có lỗi thật thì nó đã mất hết
// ý nghĩa. Một bài kiểm luôn đỏ cũng vô dụng y như một bài luôn xanh.
//
// Bỏ qua thì phải NÓI RA lý do, không im lặng thoát.
if (!existsSync(TEP)) {
  console.log(`BỎ QUA: không có ảnh mẫu ${TEP}`);
  console.log("        (data/ là dữ liệu riêng, không nằm trong kho mã — chạy bài này ở máy có bộ ảnh đó)");
  process.exit(0);
}
const ocrSong = await fetch(`${process.env.OCR_URL || "http://localhost:8000"}/health`,
  { signal: AbortSignal.timeout(3000) }).then(r => r.ok).catch(() => false);
if (!ocrSong) {
  console.log("BỎ QUA: dịch vụ OCR không chạy — bài này cần nhận dạng thật, không giả lập được");
  console.log("        Khởi động: docker compose up -d ocr-service");
  process.exit(0);
}

const browser = await launchBrowser();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1050 } });
const page = await ctx.newPage();
const loiJs = [];
page.on("pageerror", e => loiJs.push(String(e).slice(0, 140)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page.locator(".login-demo__account", { hasText: "Văn thư đơn vị" }).first().click();
await page.waitForURL(/vtdv\//, { timeout: 20000 });
await page.waitForTimeout(2000);

await page.goto(`${BASE}/vtdv/receive`, { waitUntil: "networkidle" });
await page.waitForTimeout(1800);
await page.locator("input[type=file]").first().setInputFiles(TEP);
await page.waitForTimeout(8000);
await page.getByRole("button", { name: /^Bắt đầu OCR$/ }).first().click();
for (let i = 0; i < 30; i += 1) {
  if (await page.getByRole("button", { name: /Kiểm tra & Nhập metadata/ }).count()) break;
  await page.waitForTimeout(8000);
}
await page.getByRole("button", { name: /Kiểm tra & Nhập metadata/ }).click();
await page.waitForTimeout(3000);

// Bo cuc toa do phai CO that, neu khong bai kiem nay khong cham vao duong loi.
const coBoCuc = await page.evaluate(() => {
  const t = document.querySelector("main")?.textContent || "";
  return /PaddleOCR/.test(t);
});
check("Duong loi co that: OCR may chu tra ve bo cuc theo toa do", coBoCuc);

check("Co nut sua chu OCR", await page.getByRole("button", { name: /Sửa chữ OCR đọc sai/ }).count() > 0);
await page.getByRole("button", { name: /Sửa chữ OCR đọc sai/ }).click();
await page.waitForTimeout(1200);
const o = page.locator("textarea").first();
const cu = await o.inputValue();
check("O sua co san toan van OCR", cu.length > 50, `${cu.length} ky tu`);
await o.fill(`${MOC}\n${cu}`);
await page.getByRole("button", { name: /Lưu chỉnh sửa/ }).click();
await page.waitForTimeout(2500);

// ── VE 1: ngay tai buoc tiep nhan ──
const man1 = await page.innerText("main");
check("Luu chinh sua xong: man hinh hien BAN DA SUA", man1.includes(MOC));
// Van phai giu hinh dang cong van, khong tut ve mot khoi chu tho.
check("Van giu bo cuc the thuc sau khi sua",
  /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/.test(man1) && /Số:/.test(man1));

// ── Ghi so de kiem tiep o man chi tiet ──
await page.evaluate(() => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  const setT = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  for (const lb of document.querySelectorAll("label")) {
    const t = lb.textContent || "";
    const el = lb.parentElement?.querySelector("input,textarea");
    if (!el || el.value) continue;
    if (/Số hiệu/.test(t)) { set.call(el, `SUA-${Math.floor(Math.random() * 1e6)}`); el.dispatchEvent(new Event("input", { bubbles: true })); }
    if (/Trích yếu/.test(t)) { (el.tagName === "TEXTAREA" ? setT : set).call(el, "Kiem thu sua toan van OCR"); el.dispatchEvent(new Event("input", { bubbles: true })); }
  }
});
await page.getByRole("button", { name: /Xác nhận metadata/ }).first().click();
await page.waitForTimeout(2000);
await chonMuc(page, page.getByRole("combobox").last(), { index: 1 }).catch(() => {});
await page.waitForTimeout(400);
await page.getByRole("button", { name: /Ghi sổ cấp 1 & Chuyển phòng/ }).first().click();
await page.waitForTimeout(6000);
check("Ghi so thanh cong", /Tiếp nhận thành công/.test(await page.innerText("main")));

// ── VE 2: man chi tiet, doc tu database ──
// Lay thang app_id tu database thay vi do tim tren bang: bai kiem nay kiem viec
// HIEN TOAN VAN, khong kiem o tim kiem — de no chen vao la mot bai kiem hai viec.
// Tim ho so bang chinh DAU MOC trong toan van: vua xac dinh duoc ho so, vua chung
// minh ban da sua that su di vao database chu khong chi hien tren man hinh.
const appId = execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc `
  + `"SELECT app_id FROM qlcv.documents WHERE content_text LIKE '%${MOC}%' `
  + `ORDER BY created_at DESC LIMIT 1"`, { encoding: "utf-8" }).trim();
check("Ban da sua duoc luu vao database", Boolean(appId), appId || "khong tim thay ho so nao chua dau moc");
// Ban THO phai con nguyen de hau kiem — mat no la mat cai de doi chieu.
const coBanTho = execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc `
  + `"SELECT coalesce(content_text_raw,'') <> '' AND content_text_raw NOT LIKE '%${MOC}%' `
  + `FROM qlcv.documents WHERE app_id = '${appId}'"`, { encoding: "utf-8" }).trim();
check("Ban OCR THO van duoc giu rieng de hau kiem", coBanTho === "t", `content_text_raw: ${coBanTho}`);

await page.goto(`${BASE}/vtdv/documents/incoming/${appId}`, { waitUntil: "networkidle" });
await page.waitForTimeout(4000);
const man2 = await page.innerText("main");
check("Man CHI TIET hien ban da sua, khong phai ban OCR goc", man2.includes(MOC),
  man2.includes(MOC) ? "" : "khong thay dau moc trong toan van");

check("Khong co loi JavaScript nao", loiJs.length === 0, loiJs[0] || "");

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA SUA TOAN VAN OCR TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
