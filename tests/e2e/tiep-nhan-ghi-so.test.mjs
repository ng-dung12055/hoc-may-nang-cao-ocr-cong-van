// Man tiep nhan cong van: HUY OCR va GHI SO.
//
// Hai lop hong deu thuoc kieu "nhin qua tuong chay dung", nen phai do bang trinh
// duyet that chu khong doc ma roi suy:
//
//   1. Bam X giua chung OCR. Cai sai cu: luot OCR van chay tiep, xong thi ghi ket
//      qua vao dung nhung o state ma TEP MOI dang dung — cong van B vao so voi NOI
//      DUNG CUA CONG VAN A. Khong co thong bao loi nao, hai tep deu la cong van
//      that, nen khong ai thay sai. O day kiem CA HAI ve: yeu cau dang bay bi CAT
//      that (khong chi bo qua ket qua), va tep chon sau do van OCR duoc binh thuong.
//
//   2. May chu tu choi ghi so. Cai sai cu: `addInbound(...)` khong `await` roi
//      `setDone(true)` chay ngay, nen man xanh "Tiep nhan thanh cong!" duoc ve
//      TRUOC khi may chu kip tra 409 trung so so cap 1. Ba thong bao mau thuan
//      cung hien mot luc; van thu tin man xanh va di lam viec khac, trong khi
//      cong van KHONG he vao so.
//
// Phep do quyet dinh cua phan 2 la DATABASE, khong phai chu tren man hinh: mot lan
// bi tu choi phai khong de lai dong nao trong qlcv.documents.
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { launchBrowser, chonMuc } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const TEP_A = "data/congvan/2021_01_25_so_139_nop-bao-cao-kq-cong-tac.jpg";
const TEP_B = "data/congvan/21.8.2020 cong van cdt gui bqt.jpg";

const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();

// ĐIỀU KIỆN CHẠY — thiếu thì BỎ QUA, không đổ giữa chừng.
//
// Bài này cần hai thứ không có sẵn ở mọi nơi: ảnh công văn thật (nằm trong data/,
// đã gitignore vì là dữ liệu riêng) và dịch vụ OCR (CI chỉ dựng postgres + api).
// Thiếu mà cứ chạy thì CI đỏ ở MỌI commit vì lý do chẳng liên quan gì tới thay đổi
// — rồi chẳng mấy ai còn nhìn màu đỏ nữa, và đúng lúc có lỗi thật thì nó đã mất hết
// ý nghĩa. Một bài kiểm luôn đỏ cũng vô dụng y như một bài luôn xanh.
//
// Bỏ qua thì phải NÓI RA lý do, không im lặng thoát.
if (!existsSync(TEP_A)) {
  console.log(`BỎ QUA: không có ảnh mẫu ${TEP_A}`);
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
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1050 } });
const page = await ctx.newPage();

// Dem so luot OCR that su gui di va so luot bi CAT giua duong. `requestfailed` la
// bang chung khong the nguy tao: chi xuat hien khi ket noi bi huy that.
let daGui = 0;
let biCat = 0;
// Chi dem lenh NHAN DANG, khong dem /ocr/health. Health cham deu vai giay mot lan
// nen tron vao thi con so noi len chang con y nghia gi.
const laLuotNhanDang = r => r.url().includes("/ocr") && !r.url().includes("/health") && r.method() === "POST";
let daTraLoi = 0;
page.on("request", r => { if (laLuotNhanDang(r)) daGui += 1; });
page.on("requestfailed", r => { if (laLuotNhanDang(r)) { biCat += 1; daTraLoi += 1; } });
page.on("response", r => { if (laLuotNhanDang(r.request())) daTraLoi += 1; });
const loiJs = [];
page.on("pageerror", e => loiJs.push(String(e)));

// ---------- Dang nhap van thu don vi ----------
await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page.locator(".login-demo__account", { hasText: "Văn thư đơn vị" }).first().click();
await page.waitForURL(/vtdv\/dashboard/, { timeout: 20000 });
await page.waitForTimeout(2000);

// ══════════ PHAN 1: bam X phai DUNG HAN luot OCR ══════════
await page.goto(`${BASE}/vtdv/receive`, { waitUntil: "networkidle" });
await page.waitForTimeout(1800);
await page.locator("input[type=file]").first().setInputFiles(TEP_A);
await page.waitForTimeout(8000);
await page.getByRole("button", { name: /^Bắt đầu OCR$/ }).first().click();
await page.waitForTimeout(6000);
check("Tep A dang chay OCR", daGui > 0, `${daGui} luot da gui`);

// PHAI CO VIEC DANG BAY MOI DO DUOC VIEC CAT.
//
// Neu may chu OCR dang ban vi bai kiem truoc, yeu cau nay bi tu choi ngay bang 503
// — tuc da XONG, khong con gi de cat. Bam X luc do roi doi "phai co luot bi cat" la
// bat bai kiem chung minh mot dieu khong ton tai, va no do vi mot ly do chang lien
// quan gi toi thu dang kiem.
let dangBay = false;
for (let i = 0; i < 20; i += 1) {
  if (daGui > daTraLoi) { dangBay = true; break; }
  await page.waitForTimeout(500);
}
check("Co mot luot nhan dang dang bay de ma cat", dangBay,
  `da gui ${daGui}, da tra loi ${daTraLoi}` + (dangBay ? "" : " — may chu OCR dang ban?"));

await page.locator('button[aria-label^="Bỏ tệp đã chọn"]').first().click();
await page.waitForTimeout(2500);
// Cat THAT, khong phai chi lo ket qua di. Bo qua ket qua thi may chu OCR van cham
// het trang cho mot tep khong ai can nua.
check("Bam X thi luot OCR dang bay bi CAT that", biCat > 0, `${biCat} luot bi cat`);

const manSauHuy = await page.innerText("body");
check("Bam X thi quay ve buoc tai len", /Tải lên|Chọn file|kéo thả/i.test(manSauHuy));
check("Bam X KHONG bi coi la loi OCR", !/OCR thất bại|AbortError/.test(manSauHuy));

// Co "dang chay" phai duoc ha xuong. Neu khong, man hinh ket vinh vien o
// "dang nhan dang... 0%" va tep chon sau do KHONG BAO GIO hien duoc nut bat dau.
await page.locator("input[type=file]").first().setInputFiles(TEP_B);
let hienNut = false;
for (let i = 0; i < 8; i += 1) {
  if (await page.getByRole("button", { name: /^Bắt đầu OCR$/ }).count()) { hienNut = true; break; }
  await page.waitForTimeout(5000);
}
check("Sau khi huy, tep moi van len duoc nut Bat dau OCR", hienNut);

if (hienNut) {
  await page.getByRole("button", { name: /^Bắt đầu OCR$/ }).first().click();
  let xong = false;
  for (let i = 0; i < 30; i += 1) {
    if (await page.getByRole("button", { name: /Kiểm tra & Nhập metadata/ }).count()) { xong = true; break; }
    await page.waitForTimeout(8000);
  }
  check("Tep moi OCR chay den ket qua", xong);
  const kq = await page.innerText("body");
  check("Ket qua KHONG lan sang tep da bo", !/nop-bao-cao-kq-cong-tac/i.test(kq));
}

// ══════════ PHAN 2: may chu tu choi thi khong duoc bao thanh cong ══════════
const oSoDen = () => page.evaluate(() => {
  const lb = [...document.querySelectorAll("label")]
    .find(e => /Số đến \/ Số sổ cấp 1/.test(e.textContent || ""));
  return lb?.parentElement?.querySelector("input")?.value ?? null;
});

async function tiepNhan(epSo) {
  await page.goto(`${BASE}/vtdv/receive`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);
  await page.locator("input[type=file]").first().setInputFiles(TEP_A);
  await page.waitForTimeout(8000);
  await page.getByRole("button", { name: /Bỏ qua OCR/ }).first().click();
  await page.waitForTimeout(2500);
  const soSauKhiVao = await page.evaluate(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const setT = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    for (const lb of document.querySelectorAll("label")) {
      const t = lb.textContent || "";
      const el = lb.parentElement?.querySelector("input,textarea");
      if (!el || el.value) continue;
      if (/Số hiệu/.test(t)) { set.call(el, `KT-${Math.floor(Math.random() * 1e6)}`); el.dispatchEvent(new Event("input", { bubbles: true })); }
      if (/Trích yếu/.test(t)) { (el.tagName === "TEXTAREA" ? setT : set).call(el, "Kiem thu tiep nhan tu dong"); el.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    return null;
  });
  void soSauKhiVao;
  await page.getByRole("button", { name: /Xác nhận metadata/ }).first().click();
  await page.waitForTimeout(2000);
  const so = await oSoDen();
  if (epSo) {
    await page.evaluate(v => {
      const lb = [...document.querySelectorAll("label")]
        .find(e => /Số đến \/ Số sổ cấp 1/.test(e.textContent || ""));
      const i = lb.parentElement.querySelector("input");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, v);
      i.dispatchEvent(new Event("input", { bubbles: true }));
    }, epSo);
  }
  await chonMuc(page, page.getByRole("combobox").last(), { index: 1 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /Ghi sổ cấp 1 & Chuyển phòng/ }).first().click();
  await page.waitForTimeout(6000);
  return { so: epSo || so, man: await page.innerText("body") };
}

// ĐẾM DÒNG CỦA RIÊNG BÀI KIỂM NÀY, không đếm cả bảng.
//
// Bản cũ đếm count(*) toàn bảng rồi đòi đúng +1. Bất kỳ dòng nào khác sinh ra trong
// khoảng giữa hai lần đếm là bài kiểm đỏ — đo được một lần 1612 -> 1618, tức +6, mà
// năm dòng kia chẳng liên quan gì tới thứ đang kiểm.
//
// Các dòng của bài này đều mang trích yếu cố định, nên lọc theo đó thì con số chỉ
// nói về việc bài kiểm vừa làm.
const DEM_CUA_BAI = "SELECT count(*) FROM qlcv.documents WHERE title_summary = 'Kiem thu tiep nhan tu dong'";
const truoc = Number(sql(DEM_CUA_BAI));

// Duong binh thuong. So den phai do MAY CHU cap san — truoc day chi nhanh "Bo qua
// OCR" moi xin so, hai nhanh con lai de o trong nen van thu go tay "1" va dung so
// da dung. Do la nguon goc that su cua loi 409 trung so.
const a = await tiepNhan(null);
check("Vao buoc ghi so thi So den da co san (may chu cap)", /^\d+$/.test(String(a.so)), `so den = ${a.so}`);
check("Duong binh thuong: hien man Tiep nhan thanh cong", /Tiếp nhận thành công/.test(a.man));
check("Duong binh thuong: khong kem thong bao loi nao", !/Không ghi được vào sổ|Máy chủ không lưu/.test(a.man));

const giua = Number(sql(DEM_CUA_BAI));
check("Duong binh thuong: co THEM mot dong trong database", giua === truoc + 1, `${truoc} -> ${giua}`);

// Ep dung lai dung so vua ghi -> may chu phai tra 409.
const b = await tiepNhan(String(a.so));
check("Trung so: KHONG hien man xanh thanh cong", !/Tiếp nhận thành công/.test(b.man));
check("Trung so: co bao loi ro rang cho van thu", /Không ghi được vào sổ/.test(b.man),
  (b.man.match(/Không ghi được vào sổ[^]{0,70}/) || [""])[0].replace(/\s+/g, " "));
// Loi trung so tung bi dan nhan "khong luu duoc BAN GOC (tep)" — sai han ban chat,
// vi tep con chua duoc thu tai len lan nao. Van thu doc xong se di tim tep dinh kem
// trong khi thu can sua la con so.
check("Trung so: KHONG dan nhan sai thanh loi mat ban goc", !/KHÔNG lưu được bản gốc/.test(b.man));
check("Trung so: van o lai buoc Xac nhan de sua so", /Ghi sổ cấp 1 & Chuyển phòng/.test(b.man));

const sau = Number(sql(DEM_CUA_BAI));
check("Trung so: KHONG de lai dong nao trong database", sau === giua, `${giua} -> ${sau}`);

check("Khong co loi JavaScript nao trong ca phien", loiJs.length === 0, loiJs[0] || "");

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA TIEP NHAN/GHI SO TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
