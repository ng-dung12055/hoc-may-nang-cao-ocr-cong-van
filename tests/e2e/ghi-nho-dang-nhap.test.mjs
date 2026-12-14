// Da dang nhap roi thi vao "/" phai VAO THANG dashboard, khong hien man dang nhap.
//
// LOI THAT: tuyen "/" luon dung man dang nhap, khong he hoi xem da co phien chua. O
// "Nho dang nhap" van giu phien that — the va vai tro deu con trong localStorage —
// nhung mo lai trang chu van thay man dang nhap. Nguoi dung ket luan tinh nang ghi
// nho hong, va ho dung o cho ket qua nhin thay duoc.
//
// PHEP DO QUAN TRONG NHAT: DONG HAN TRINH DUYET roi mo lai bang mot context moi.
// Chi bam F5 thi sessionStorage van con, nen bai kiem se xanh ma khong chung minh
// duoc gi ve "nho dang nhap" — dung kieu bai kiem khong the truot.
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const browser = await launchBrowser();

/** Dang nhap that qua form, co hoac khong tich "Nho dang nhap". */
const dangNhap = async (ctx, nho) => {
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.locator('input[type="text"], input[name="username"]').first().fill("vtdv");
  await page.locator('input[type="password"]').first().fill("vtdv123");
  const oNho = page.locator('input[type="checkbox"]').first();
  if (await oNho.count()) {
    const dangTich = await oNho.isChecked();
    if (dangTich !== nho) await oNho.setChecked(nho);
  }
  await page.getByRole("button", { name: /Đăng nhập/ }).first().click();
  await page.waitForURL(/vtdv\//, { timeout: 25000 });
  return page;
};

// ---------- 1. Nho dang nhap: dong han trinh duyet roi mo lai ----------
const ctx1 = await browser.newContext();
const p1 = await dangNhap(ctx1, true);
check("Dang nhap duoc va vao dung khu vuc van thu", /vtdv\//.test(p1.url()), p1.url());

// Lay nguyen kho luu tru roi dung no dung lai mot phien trinh duyet MOI. Day chinh
// la thu song sot khi dong trinh duyet: localStorage.
const kho = await p1.evaluate(() => JSON.stringify(window.localStorage));
const soMuc = Object.keys(JSON.parse(kho)).length;
check("Co nho lai phien trong localStorage", soMuc > 0, `${soMuc} muc`);
await ctx1.close();

const ctx2 = await browser.newContext();
await ctx2.addInitScript(du => {
  for (const [k, v] of Object.entries(JSON.parse(du))) window.localStorage.setItem(k, v);
}, kho);
const p2 = await ctx2.newPage();
await p2.goto(BASE, { waitUntil: "networkidle" });
await p2.waitForTimeout(2500);
check("Mo lai trang chu thi VAO THANG, khong hien man dang nhap",
  /vtdv\//.test(p2.url()), p2.url());
const man2 = await p2.content();
check("Khong con o nhap mat khau tren man hinh",
  !/type="password"/.test(man2));
await ctx2.close();

// ---------- 2. KHONG nho dang nhap: phai bat dang nhap lai ----------
//
// Ve nguoc lai, va la ve chung minh bai kiem tren khong phai luon xanh: neu bo qua
// ve nay thi mot ban sua "luon vao thang" cung se pass, ma nhu the la pha huy chinh
// y nghia cua o "Nho dang nhap".
const ctx3 = await browser.newContext();
const p3 = await dangNhap(ctx3, false);
const khoPhien = await p3.evaluate(() => JSON.stringify(window.localStorage));
await ctx3.close();

const ctx4 = await browser.newContext();
await ctx4.addInitScript(du => {
  for (const [k, v] of Object.entries(JSON.parse(du))) window.localStorage.setItem(k, v);
}, khoPhien);
const p4 = await ctx4.newPage();
await p4.goto(BASE, { waitUntil: "networkidle" });
await p4.waitForTimeout(2500);
check("KHONG tich nho: mo lai phai bat dang nhap lai",
  !/vtdv\//.test(p4.url()), p4.url());
await ctx4.close();

// ---------- 3. The het han thi KHONG duoc vao thang ----------
//
// Ho so con trong kho ma the da het han thi dua vao trong la dua vao mot he thong ma
// moi loi goi deu 401 — nguoi dung thay phan mem hong thay vi thay man dang nhap.
const ctx5 = await browser.newContext();
const p5 = await dangNhap(ctx5, true);
const khoHetHan = await p5.evaluate(() => {
  const ra = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    let v = window.localStorage.getItem(k);
    // Ep the het han: giu nguyen moi truong khac, chi keo exp ve qua khu.
    if (v && v.split(".").length === 3) {
      try {
        const p = JSON.parse(atob(v.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        p.exp = Math.floor(Date.now() / 1000) - 3600;
        const b64 = o => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        v = [v.split(".")[0], b64(p), v.split(".")[2]].join(".");
      } catch { /* khong phai the thi de nguyen */ }
    }
    ra[k] = v;
  }
  return JSON.stringify(ra);
});
await ctx5.close();

const ctx6 = await browser.newContext();
await ctx6.addInitScript(du => {
  for (const [k, v] of Object.entries(JSON.parse(du))) window.localStorage.setItem(k, v);
}, khoHetHan);
const p6 = await ctx6.newPage();
await p6.goto(BASE, { waitUntil: "networkidle" });
await p6.waitForTimeout(2500);
check("The het han thi bat dang nhap lai, khong tha vao trong",
  !/vtdv\//.test(p6.url()), p6.url());
await ctx6.close();

await browser.close();
const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA GHI NHO DANG NHAP TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
