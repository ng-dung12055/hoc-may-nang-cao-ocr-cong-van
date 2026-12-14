// Tim trinh duyet Chromium cho playwright-core.
//
// Thu tu uu tien:
//   1. Bien moi truong PLAYWRIGHT_CHROMIUM_PATH (chi ro duong dan)
//   2. Kho trinh duyet mac dinh cua Playwright (sau khi chay: npx playwright install chromium)
//   3. Duong dan cai dat san tren may nha phat trien (Windows)
//
// Nho vay bo kiem thu chay duoc ca tren may ca nhan lan tren CI (Ubuntu).
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";

const FALLBACKS = [
  "C:/Users/nguoi-dung/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe",
];

export function chromiumExecutable() {
  const fromEnv = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;

  try {
    const resolved = chromium.executablePath();
    if (resolved && existsSync(resolved)) return resolved;
  } catch {
    // playwright-core khong tim thay kho trinh duyet — thu cac duong dan du phong
  }

  const local = FALLBACKS.find(existsSync);
  if (local) return local;

  console.error("[e2e] Khong tim thay Chromium.");
  console.error("      Cai dat: npx playwright-core install chromium");
  console.error("      LUU Y: playwright-CORE, khong phai playwright. Kho nay chi phu thuoc");
  console.error("      playwright-core, nen `npx playwright install` se tai goi `playwright`");
  console.error("      ban moi nhat va cai trinh duyet theo mot so hieu KHAC — buoc cai bao");
  console.error("      thanh cong nhung chromium.executablePath() van khong thay gi.");
  console.error("      Hoac dat bien PLAYWRIGHT_CHROMIUM_PATH tro toi chrome.exe/chrome");
  process.exit(1);
}

/** Mo trinh duyet dung cau hinh chung cho moi bai kiem thu */
export function launchBrowser(options = {}) {
  return chromium.launch({ executablePath: chromiumExecutable(), headless: true, ...options });
}

/**
 * Chon mot muc trong o chon tu dung (OChon) — thay cho selectOption cua <select>.
 *
 * Ung dung khong con the <select> nao: chung da duoc thay bang thanh phan tu dung de
 * tao dang duoc danh sach khi bung ra. Playwright selectOption chi lam viec voi
 * <select> that, nen moi cho goi no deu phai doi sang ham nay.
 *
 * Giu nguyen y nghia cua index: index 1 van la muc thu hai, dung nhu <select>.
 */
export async function chonMuc(page, o, { label, index } = {}) {
  await o.click();
  await page.waitForTimeout(250);
  const muc = label !== undefined
    ? page.getByRole("option", { name: label, exact: false })
    : page.getByRole("option").nth(index ?? 0);
  await muc.first().click();
  await page.waitForTimeout(250);
}

/**
 * Doc nhan cua mot muc trong o chon tu dung, khong chon no.
 *
 * O chon tu dung KHONG dung the <option> trong DOM — cac muc chi ton tai khi danh
 * sach bung ra. Nen moi cho doc `select option` deu phai doi sang ham nay: mo danh
 * sach, doc nhan, roi dong lai de tra man hinh ve dung trang thai truoc do.
 */
export async function docNhanMuc(page, o, index) {
  await o.click();
  await page.waitForTimeout(250);
  const nhan = (await page.getByRole("option").nth(index).innerText()).trim();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  return nhan;
}
