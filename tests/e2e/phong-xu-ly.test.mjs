// Phong chu tri / phoi hop / chuyen xu ly — tren giao dien that.
//
// Hai chuyen o day:
//
// 1. LOI DU LIEU. Tuyen chuyen xu ly dung phong chu tri MOI ma khong ha phong cu,
//    nen chuyen A→B roi B→C de lai HAI dong CHU_TRI cung luc. Tuyen doc lay phong
//    chu tri bang `find(vai_tro === 'CHU_TRI')` — nhat dung dong nao la tuy thu tu
//    Postgres tra ve, nen ho so co the bao phong B dang chu tri trong khi viec da
//    sang phong C. Sai phong xu ly tren mot cong van den la sai cho chiu trach nhiem.
//    Do duoc trong database that truoc khi sua: 3 ho so co 2 phong chu tri.
//
//    Phep do quyet dinh nam o DATABASE, khong phai o chu tren man hinh: sau hai lan
//    chuyen phai con dung MOT dong CHU_TRI.
//
// 2. KHONG CO GIAO DIEN. Ca tuyen may chu — doi phong chu tri, them/bo phong phoi
//    hop, doc lich su chuyen — khong man nao goi toi. Viec can ba phong cung lam thi
//    van thu chon mot phong roi bao mieng cho hai phong kia, va so khong ghi gi.
import { execSync } from "node:child_process";
import { launchBrowser, chonMuc, docNhanMuc } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();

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

await page.goto(`${BASE}/vtdv/documents?direction=incoming&queue=all`, { waitUntil: "networkidle" });
await page.waitForTimeout(3000);
await page.locator("tbody tr").first().click();
await page.waitForTimeout(4000);
const appId = /documents\/incoming\/([^/?#]+)/.exec(page.url())?.[1];
check("Mo duoc mot cong van den", Boolean(appId), appId || page.url());

const khoi = page.locator("div").filter({ hasText: /^Phòng xử lý/ });
check("Man chi tiet CO khoi 'Phong xu ly'", await khoi.count() > 0);

const demChuTri = () => Number(sql(
  `SELECT count(*) FROM qlcv.document_departments dd JOIN qlcv.documents d ON d.id = dd.document_id `
  + `WHERE d.app_id = '${appId}' AND dd.vai_tro = 'CHU_TRI'`));
const chuTriDb = () => sql(
  `SELECT dd.dept_name FROM qlcv.document_departments dd JOIN qlcv.documents d ON d.id = dd.document_id `
  + `WHERE d.app_id = '${appId}' AND dd.vai_tro = 'CHU_TRI'`);
const phongCuaHoSo = () => sql(`SELECT assigned_dept_name FROM qlcv.documents WHERE app_id = '${appId}'`);

/** Chuyen sang phong dau tien con chon duoc; tra ve ten phong da chon. */
async function chuyen(lyDo) {
  await page.getByRole("button", { name: /Chuyển sang phòng khác/ }).click();
  await page.waitForTimeout(800);
  const ten = await docNhanMuc(page, page.locator("#chuyen-den-phong"), 1);
  await chonMuc(page, page.locator("#chuyen-den-phong"), { index: 1 });
  await page.fill("#chuyen-ly-do", lyDo);
  await page.getByRole("button", { name: /^Chuyển$/ }).click();
  await page.waitForTimeout(4000);
  return ten;
}

// Ly do la bat buoc — day la dong duy nhat tra loi duoc "vi sao ho so sang phong toi".
await page.getByRole("button", { name: /Chuyển sang phòng khác/ }).click();
await page.waitForTimeout(800);
await chonMuc(page, page.locator("#chuyen-den-phong"), { index: 1 });
check("Chua ghi ly do thi nut Chuyen bi khoa",
  await page.getByRole("button", { name: /^Chuyển$/ }).isDisabled());
await page.getByRole("button", { name: /^Hủy$/ }).first().click();
await page.waitForTimeout(600);

const p1 = await chuyen("Kiem thu lan 1 — noi dung thuoc chuyen mon phong nhan");
check("Chuyen lan 1: ho so sang dung phong", phongCuaHoSo() === p1, `${phongCuaHoSo()} vs ${p1}`);
check("Chuyen lan 1: dung MOT phong chu tri", demChuTri() === 1, `${demChuTri()} dong`);

const p2 = await chuyen("Kiem thu lan 2 — chuyen tiep sang phong khac");
check("Chuyen lan 2: ho so sang dung phong", phongCuaHoSo() === p2, `${phongCuaHoSo()} vs ${p2}`);
// DAY LA PHEP DO QUYET DINH. Truoc khi sua, dong nay ra 2.
check("Chuyen lan 2: VAN chi con MOT phong chu tri", demChuTri() === 1, `${demChuTri()} dong`);
check("Chuyen lan 2: phong chu tri trong bang khop voi ho so", chuTriDb() === p2,
  `bang="${chuTriDb()}" ho so="${p2}"`);

const man = (await page.innerText("main")).replace(/[ \t]+/g, " ");
check("Man hinh hien dung phong chu tri moi", man.includes(p2));
check("Lich su chuyen ghi lai CA HAI lan", /Kiem thu lan 1/.test(man) && /Kiem thu lan 2/.test(man));

const soPhoiHop = () => Number(sql(
  `SELECT count(*) FROM qlcv.document_departments dd JOIN qlcv.documents d ON d.id = dd.document_id `
  + `WHERE d.app_id = '${appId}' AND dd.vai_tro = 'PHOI_HOP'`));

// ── Phong phoi hop ──
// Do theo CHENH LECH, khong theo con so tuyet doi: ho so duoc chon la ho so dau
// bang, nen lan chay truoc co the da de lai phong phoi hop o day. Bam vao con so
// tuyet doi thi bai kiem do lan chay truoc chu khong do lan nay.
const truocPhoiHop = soPhoiHop();
await page.getByRole("button", { name: /Thêm phòng phối hợp/ }).click();
await page.waitForTimeout(800);
const pTen = await docNhanMuc(page, page.locator("#them-phoi-hop"), 1);
await chonMuc(page, page.locator("#them-phoi-hop"), { index: 1 });
await page.getByRole("button", { name: /^Thêm$/ }).click();
await page.waitForTimeout(3000);
check("Them duoc phong phoi hop", soPhoiHop() === truocPhoiHop + 1,
  `${truocPhoiHop} -> ${soPhoiHop()} · ${pTen}`);
check("Them phoi hop KHONG dung toi phong chu tri", demChuTri() === 1 && chuTriDb() === p2);

await page.locator(`button[aria-label^="Bỏ phòng phối hợp"]`).first().click();
await page.waitForTimeout(3000);
check("Bo duoc phong phoi hop", soPhoiHop() === truocPhoiHop,
  `${soPhoiHop()} phong con lai, ban dau ${truocPhoiHop}`);

// ── Quyen: van thu PHONG BAN khong duoc doi phong xu ly ──
//
// Van thu phong ban ghi so cap 2 trong pham vi phong minh; quyet dinh cong van
// thuoc phong nao la viec o cap don vi. Cho ho doi phong chu tri la cho mot phong
// tu day viec sang phong khac ma cap don vi khong biet — va vi tuyen nay dong thoi
// xoa phong chu tri cu, ho so roi khoi tam nhin cua chinh nguoi vua day no di.
//
// Do o CA HAI lop. An nut ma may chu van nhan thi chi la giau, goi thang API van
// di lot — nen phep do quyet dinh la ma tra ve cua may chu.
const API = process.env.VITE_API_URL || "http://localhost:4000";
const token = async (u, p) => (await (await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: u, password: p }),
})).json()).token;
const thuChuyen = async tk => (await fetch(`${API}/documents/${appId}/chuyen-xu-ly`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
  body: JSON.stringify({ denPhong: "Phòng Nhân sự", lyDo: "kiem thu quyen" }),
})).status;

const maVtpb = await thuChuyen(await token("vtpb", "vtpb123"));
check("MAY CHU tu choi van thu phong ban doi phong xu ly", maVtpb === 403, `HTTP ${maVtpb}`);

// Van thu don vi thi van phai lam duoc — ne kieu tri benh bang cach chan sach.
const maVtdv = await thuChuyen(await token("vtdv", "vtdv123"));
check("Van thu don vi VAN doi duoc phong xu ly", maVtdv === 200, `HTTP ${maVtdv}`);

// Va giao dien cua van thu phong ban khong bay nut do ra.
const trangVtpb = await ctx.newPage();
await trangVtpb.goto(BASE, { waitUntil: "networkidle" });
await trangVtpb.getByText("Tài khoản demo — đăng nhập nhanh").click();
await trangVtpb.locator(".login-demo__account", { hasText: "Văn thư phòng ban" }).first().click();
await trangVtpb.waitForURL(/vtpb\//, { timeout: 20000 });
// Phai la ho so NAM TRONG pham vi cua van thu phong ban. Ho so o tren vua bi
// chuyen sang phong khac nen da roi khoi tam nhin cua ho — do tren no thi phep do
// "khong co nut" dung ma chang chung minh gi, vi ca trang chi hien "khong tim thay".
const appIdVtpb = sql(
  "SELECT d.app_id FROM qlcv.documents d JOIN qlcv.users u ON u.username = 'vtpb' "
  + "JOIN qlcv.departments dp ON dp.id = u.department_id "
  + "WHERE d.document_direction = 'INBOUND' AND d.assigned_dept_name = dp.name "
  + "ORDER BY d.created_at DESC LIMIT 1");
check("Tim duoc mot ho so thuoc phong cua van thu phong ban", Boolean(appIdVtpb), appIdVtpb);
await trangVtpb.goto(`${BASE}/vtpb/documents/incoming/${appIdVtpb}`, { waitUntil: "networkidle" });
await trangVtpb.waitForTimeout(4000);
// Chot chong RONG: neu trang khong tai duoc thi phep do "khong co nut" thanh ra
// dung ma chang chung minh gi. Phai thay trang that su da hien ho so truoc da.
const manVtpb = await trangVtpb.innerText("main");
check("Trang chi tiet cua van thu phong ban co tai duoc", /Tải PDF|In/.test(manVtpb),
  manVtpb.replace(/\s+/g, " ").slice(0, 70));
check("Giao dien van thu phong ban KHONG hien nut chuyen phong",
  await trangVtpb.getByRole("button", { name: /Chuyển sang phòng khác/ }).count() === 0);

check("Khong co loi JavaScript nao", loiJs.length === 0, loiJs[0] || "");

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA PHONG XU LY TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
