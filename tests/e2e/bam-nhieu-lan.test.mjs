// Soan va trinh duyet cong van di: mot lan bam ra dung MOT ban ghi.
//
// XUAT XU: nguoi dung bam "Trinh duyet Truong phong" ba lan thi danh sach hien BA
// dong y het nhau, cung so hieu DT-2026/001. Do duoc bang trinh duyet CO GIAO DIEN:
// ba luot PUT cung MOT app_id — database chi co 1 dong, nhung MAN HINH hien 3 dong.
// Nguoi soan tuong minh lo tao ba cong van va di tim cach xoa hai cai khong ton tai.
//
// BAI KIEM NAY KHONG GAC DUOC LOI DO. Noi thang de khong ai doc nham:
// da thu go LAN LUOT tung lop chan, roi go CA BA cung luc — dung nhu ma nguon truoc
// khi sua — va bai kiem VAN XANH. Trong che do khong giao dien, Playwright doi phan
// tu on dinh truoc khi bam, nen cu bam thu hai khong bao gio roi vao dung cua so
// dang gui. Mot bai kiem khong the truot thi khong chung minh duoc gi.
//
// Vay no de lam gi: no gac DUONG DI BINH THUONG — soan, trinh duyet, dung mot luot
// ghi, dung mot ban ghi trong database, dung mot dong tren man hinh, hop thoai dong
// lai. Vo bat ky khau nao trong day thi no do. Con lop chan bam don thi nam o ba cho
// trong ma nguon, moi cho co chu thich rieng:
//   1. nut khoa lai luc dang gui, va KHONG mo khoa lai sau khi luu xong
//   2. chot theo ho so bang ref trong saveDraft — doi ngay trong cung mot nhip render
//   3. danh sach trong bo nho khong bao gio chua hai ban ghi cung `id`
// Ba lop phu len nhau: bo bat ky mot lop nao thi hai lop con lai van chan duoc.
import { execSync } from "node:child_process";
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const TIEU_DE = `Kiem thu bam nhieu lan ${String(Date.now()).slice(-8)}`;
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
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
const page = await ctx.newPage();
const loiJs = [];
page.on("pageerror", e => loiJs.push(String(e).slice(0, 140)));
// Dem so luot ghi that su bay ra khoi trinh duyet.
const luotGhi = [];
page.on("request", r => {
  if (/\/documents\/outbound/.test(r.url()) && r.method() !== "GET") luotGhi.push(r.method());
});

// LAM CHAM LUOT GHI — neu khong, bai kiem nay khong the truot.
//
// O may cuc bo, luu xong trong khoang 100ms nen cua so "dang gui" gan nhu khong ton
// tai: cu bam thu hai roi vao luc hop thoai da dong, va bai kiem BAO PASS ngay ca
// tren ma nguon CHUA SUA. Do duoc: tra ve ban goc, bai kiem van xanh — tuc no chang
// chung minh gi. Loi that xay ra khi may chu tra loi cham, dung nhu tren mang that.
//
// 1,5 giay du de ba cu bam cua nguoi dung roi vao cung MOT luot luu dang chay.
await page.route("**/documents/outbound/**", async route => {
  await new Promise(r => setTimeout(r, 1500));
  await route.continue();
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page.locator(".login-demo__account", { hasText: "Chuyên viên" }).first().click();
await page.waitForURL(/cv\//, { timeout: 20000 });
await page.waitForTimeout(2000);

await page.goto(`${BASE}/cv/draft`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
await page.getByRole("button", { name: /Soạn văn bản mới/ }).click();
await page.waitForTimeout(1500);

// NHAM THEO ID, khong theo thu tu. Ban cu dem o theo vi tri (.nth(4), .nth(5)) nen
// chi can them hay bo mot o la tro nham truong khac — va do la thu vua xay ra khi
// <select> duoc thay bang thanh phan tu dung. Bai kiem vo vi mot ly do chang lien
// quan gi toi thu no dang kiem.
await page.locator("#du-thao-tieu-de").fill(TIEU_DE);
await page.locator("#du-thao-kinh-gui").fill("So X");
await page.locator("#du-thao-noi-dung").fill("Noi dung kiem thu bam nhieu lan");
await page.waitForTimeout(400);

const nut = page.getByRole("button", { name: /Trình duyệt Trưởng phòng/ });
await nut.click();
// Hai cu bam tiep phai KHONG an. Khong dung force: nguoi that khong bam duoc mot
// nut da khoa, con force thi bo qua dung cai dang kiem.
let themDuoc = 0;
for (let i = 0; i < 2; i += 1) {
  try { await nut.click({ timeout: 2000 }); themDuoc += 1; } catch { /* bi chan — dung y muon */ }
}
check("Hai cu bam tiep bi CHAN", themDuoc === 0, `${themDuoc} cu bam lot qua`);
await page.waitForTimeout(6000);

check("Chi gui DUNG MOT luot ghi len may chu", luotGhi.length === 1, `${luotGhi.length} luot`);

const trongDb = Number(sql(`SELECT count(*) FROM qlcv.documents WHERE title_summary = '${TIEU_DE}'`));
check("Database co dung MOT ban ghi", trongDb === 1, `${trongDb} dong`);

const man = await page.innerText("main");
const soLan = (man.match(new RegExp(TIEU_DE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
check("Man hinh hien dung MOT dong", soLan === 1, `${soLan} dong`);

check("Hop thoai da dong sau khi luu", await page.locator("[role=dialog]").count() === 0);

// ── LOP THU HAI: du ba luot gui CUNG LOT QUA thi so van chi hien MOT dong ──
//
// Phan tren do lop chan NGUYEN NHAN (nut khoa lai). Nhung o may cuc bo, thao tac
// luu xong qua nhanh nen cua so "dang gui" gan nhu khong ton tai — phan tren PASS
// ca tren ma nguon chua sua, tuc no khong gac duoc gi. Do duoc: tra ve ban goc that,
// bai kiem van xanh.
//
// Phan nay do lop chan HE QUA, va no phan biet duoc that: bam ep de bo qua trang
// thai khoa, dung nhu ba luot goi cung lot vao. Tren ma nguon cu, man hinh hien
// BA dong; tren ma da sua, dung MOT.
const TIEU_DE_2 = `${TIEU_DE} lop hai`;
await page.getByRole("button", { name: /Soạn văn bản mới/ }).click();
await page.waitForTimeout(1500);
await page.locator("#du-thao-tieu-de").fill(TIEU_DE_2);
await page.locator("#du-thao-kinh-gui").fill("So X");
await page.locator("#du-thao-noi-dung").fill("Noi dung lop hai");
await page.waitForTimeout(400);
const nut2 = page.getByRole("button", { name: /Trình duyệt Trưởng phòng/ });
for (let i = 0; i < 3; i += 1) {
  await nut2.click({ force: true, timeout: 3000 }).catch(() => { /* het hop thoai thi thoi */ });
}
await page.waitForTimeout(7000);
const man2 = await page.innerText("main");
const soLan2 = man2.split(TIEU_DE_2).length - 1;
check("Ba luot gui cung lot qua -> so VAN chi hien MOT dong", soLan2 === 1, `${soLan2} dong`);
const trongDb2 = Number(sql(`SELECT count(*) FROM qlcv.documents WHERE title_summary = '${TIEU_DE_2}'`));
check("Va database cung chi co MOT ban ghi", trongDb2 === 1, `${trongDb2} dong`);
check("Khong co loi JavaScript nao", loiJs.length === 0, loiJs[0] || "");

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA BAM NHIEU LAN TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
