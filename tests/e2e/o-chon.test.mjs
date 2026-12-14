// O chon tu dung phai lam duoc MOI VIEC ma <select> goc cho san.
//
// Thay <select> bang thanh phan tu dung la de tao dang duoc danh sach khi bung ra —
// <select> goc chi cho tao dang phan o khi dong, con danh sach do he dieu hanh ve.
//
// NHUNG doi lai la mat sach nhung thu <select> cho khong: ban phim, trinh doc man
// hinh, go chu de nhay toi muc. Bai kiem nay do dung nhung thu do. Chi kiem "bam
// chuot chon duoc" thi se pass ca khi nguoi dung ban phim khong dung noi — va o mot
// he thong co quan nha nuoc thi do la hong, khong phai thieu sot nho.
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const browser = await launchBrowser();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
const loiJs = [];
page.on("pageerror", e => loiJs.push(String(e).slice(0, 140)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.locator('input[type="text"], input[name="username"]').first().fill("admin");
await page.locator('input[type="password"]').first().fill("admin123");
await page.getByRole("button", { name: /Đăng nhập/ }).first().click();
await page.waitForURL(/admin\//, { timeout: 25000 });
await page.goto(`${BASE}/admin/users`, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);

const oLoc = page.getByRole("combobox").first();
check("O chon dung vai tro ARIA combobox", await oLoc.count() > 0);
check("Bao trang thai dong bang aria-expanded",
  (await oLoc.getAttribute("aria-expanded")) === "false");

// ---------- Chuot ----------
await oLoc.click();
await page.waitForTimeout(400);
check("Bam thi danh sach bung ra", await page.getByRole("listbox").count() === 1);
check("aria-expanded doi sang true", (await oLoc.getAttribute("aria-expanded")) === "true");
const soMuc = await page.getByRole("option").count();
check("Danh sach co du cac muc", soMuc >= 3, `${soMuc} muc`);
check("Muc dang chon duoc danh dau aria-selected",
  await page.locator('[role="option"][aria-selected="true"]').count() === 1);

const nhanTruoc = (await oLoc.innerText()).trim();
await page.getByRole("option").nth(1).click();
await page.waitForTimeout(400);
check("Chon xong thi danh sach dong lai", await page.getByRole("listbox").count() === 0);
check("Gia tri tren nut da doi theo lua chon",
  (await oLoc.innerText()).trim() !== nhanTruoc,
  `${nhanTruoc} -> ${(await oLoc.innerText()).trim()}`);

// ---------- Ban phim: mo, di chuyen, chon ----------
await oLoc.focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
check("Enter mo duoc danh sach", await page.getByRole("listbox").count() === 1);

await page.keyboard.press("Escape");
await page.waitForTimeout(300);
check("Escape dong duoc danh sach", await page.getByRole("listbox").count() === 0);
check("Dong xong tieu diem tro ve dung nut",
  await oLoc.evaluate(el => el === document.activeElement));

await page.keyboard.press("ArrowDown");
await page.waitForTimeout(300);
check("Mui ten xuong mo duoc danh sach", await page.getByRole("listbox").count() === 1);

const truocPhim = (await oLoc.innerText()).trim();
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
check("Di bang mui ten roi Enter thi chon duoc",
  (await oLoc.innerText()).trim() !== truocPhim,
  `${truocPhim} -> ${(await oLoc.innerText()).trim()}`);
check("Chon bang ban phim xong cung dong danh sach",
  await page.getByRole("listbox").count() === 0);

// ---------- Danh sach khong bi the cha cat cut ----------
//
// Nhieu o nam trong the co overflow-hidden hoac trong hop thoai. Dung absolute la
// danh sach bi cat mat mot nua — do bang cach xem no co duoc gan thang vao body khong.
await page.getByRole("button", { name: /Thêm người dùng/ }).first().click();
await page.waitForTimeout(1000);
const oTrongHop = page.getByRole("combobox").filter({ visible: true }).last();
await oTrongHop.click();
await page.waitForTimeout(500);
check("O trong hop thoai van bung duoc danh sach", await page.getByRole("listbox").count() === 1);
check("Danh sach gan thang vao body, khong bi the cha cat",
  await page.locator('body > [role="listbox"]').count() === 1);

const hop = await page.getByRole("listbox").boundingBox();
check("Danh sach nam tron trong khung nhin",
  Boolean(hop) && hop.y >= 0 && hop.y + hop.height <= 900 + 1,
  hop ? `y=${Math.round(hop.y)} cao=${Math.round(hop.height)}` : "khong do duoc");

// ---------- Bang phai KHOP voi o ----------
//
// Bang va o luon duoc nhin cung nhau, nen lech mot chut la mat bat ngay. Ma moi cho
// goi lai dat do bo rieng — trong cung mot man hinh da co ca rounded-lg lan
// rounded-xl — nen ghim cung mot con so la chac chan lech o dau do.
//
// Quy tac bo long nhau: mucBo = bangBo - dem. Bang nhau thi goc muc dam ra ngoai
// duong cong cua bang; tuy tien thi hai duong cong khong dong tam.
const soPx = t => parseFloat(t) || 0;
const doBoO = soPx(await oTrongHop.evaluate(el => getComputedStyle(el).borderTopLeftRadius));
const bangEl = page.getByRole("listbox");
const doBoBang = soPx(await bangEl.evaluate(el => getComputedStyle(el).borderTopLeftRadius));
const demBang = soPx(await bangEl.evaluate(el => getComputedStyle(el).paddingTop));
const doBoMuc = soPx(await page.getByRole("option").first().evaluate(el => getComputedStyle(el).borderTopLeftRadius));

check("Bang bo goc DUNG BANG o", doBoBang === doBoO, `o ${doBoO}px, bang ${doBoBang}px`);
check("Muc bo goc = bang tru dem", doBoMuc === Math.max(4, doBoBang - demBang),
  `muc ${doBoMuc}px, bang ${doBoBang}px, dem ${demBang}px`);
check("Do bo khong phai so ghim cung", doBoO > 0, `${doBoO}px`);

const rO = await oTrongHop.boundingBox();
const rB = await bangEl.boundingBox();
check("Bang rong dung bang o", Boolean(rO && rB) && Math.abs(rO.width - rB.width) < 1,
  rO && rB ? `${Math.round(rO.width)} vs ${Math.round(rB.width)}` : "khong do duoc");
check("Bang thang hang trai voi o", Boolean(rO && rB) && Math.abs(rO.x - rB.x) < 1,
  rO && rB ? `x ${Math.round(rO.x)} vs ${Math.round(rB.x)}` : "khong do duoc");

check("Khong co loi JavaScript nao", loiJs.length === 0, loiJs[0] || "");

await browser.close();
const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA O CHON TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
