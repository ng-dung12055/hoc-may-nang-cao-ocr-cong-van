// Trang Quan ly & So cap 1 mo ra phai co du lieu.
//
// Loi that: van thu ghi so cap 1 xong, chuyen sang trang So cap 1 thi thay TRONG
// RONG kem cau "Khong co van ban phu hop — kiem tra pham vi vai tro hoac dat lai
// bo loc". Ket luan tu nhien la ghi so hong. Thuc ra cong van nam nguyen o chip
// ngay ben canh: hang doi mo san luon la "Can toi xu ly", ma van thu vua ghi so
// xong thi hang doi ay dung bang 0 — khong con viec gi cua ho nua.
//
// So trong la chuyen he trong voi van thu. Mot lua chon mac dinh cua giao dien
// khong duoc phep tao ra ao giac do.
//
// Hai ve phai dung dong thoi:
//   - dia chi KHONG noi gi  -> tu mo mot hang doi CO van ban
//   - nguoi dung TU BAM vao hang doi rong -> phai thay dung no rong, va duoc chi
//     cho cho co du lieu, chu khong bi im lang day sang cho khac
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};

const browser = await launchBrowser();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const page = await ctx.newPage();

/** Doc cac chip hang doi: nhan, so luong, va chip nao dang duoc chon. */
const docChip = () => page.evaluate(() => [...document.querySelectorAll("button")]
  .map(b => ({ el: b, t: (b.textContent || "").replace(/\s+/g, " ").trim() }))
  .filter(x => /^(Tất cả|Cần tôi xử lý|Chưa ghi sổ|Đã ghi sổ|Hoàn tất|Chữ ký cần soi|Quá hạn)\s*\d+$/.test(x.t))
  .map(x => ({
    nhan: x.t.replace(/\s*\d+$/, "").trim(),
    so: Number(/(\d+)$/.exec(x.t)[1]),
    dangChon: /bg-blue-600|text-white/.test(x.el.className),
  })));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByText("Tài khoản demo — đăng nhập nhanh").click();
await page.locator(".login-demo__account", { hasText: "Văn thư phòng ban" }).first().click();
await page.waitForURL(/vtpb\//, { timeout: 20000 });
await page.waitForTimeout(2000);

// ── VE 1: dia chi khong chi dinh hang doi ──
// Chieu DI cua van thu phong ban la ca do duoc: ho khong xu ly cong van di nen
// "Can toi xu ly" bang 0, trong khi "Tat ca" co hang tram ban ghi.
await page.goto(`${BASE}/vtpb/documents?direction=outgoing`, { waitUntil: "networkidle" });
await page.waitForTimeout(2600);
const chip = await docChip();
const dangChon = chip.find(c => c.dangChon);
const coDuLieu = chip.some(c => c.so > 0);
const canXuLy = chip.find(c => c.nhan === "Cần tôi xử lý");

check("Ca do dung la ca bay: 'Can toi xu ly' rong ma so van co van ban",
  canXuLy?.so === 0 && coDuLieu, chip.map(c => `${c.nhan}=${c.so}`).join(" "));
check("Mo san mot hang doi CO van ban", (dangChon?.so ?? 0) > 0,
  `dang mo "${dangChon?.nhan}" = ${dangChon?.so}`);

const man1 = await page.innerText("main");
check("Bang KHONG trong khi vua mo trang", !/Không có văn bản phù hợp|Hàng đợi .* đang không có văn bản/.test(man1));

// ── VE 2: nguoi dung TU BAM vao hang doi rong ──
await page.goto(`${BASE}/vtpb/documents?direction=outgoing&queue=actionable`, { waitUntil: "networkidle" });
await page.waitForTimeout(2600);
const chip2 = await docChip();
check("Tu chon hang doi rong thi VAN o lai do, khong bi day di",
  chip2.find(c => c.dangChon)?.nhan === "Cần tôi xử lý",
  `dang mo "${chip2.find(c => c.dangChon)?.nhan}"`);

const man2 = await page.innerText("main");
check("Bang trong noi RO ten hang doi dang rong",
  /Hàng đợi .*Cần tôi xử lý.* đang không có văn bản nào/.test(man2),
  (man2.match(/Hàng đợi[^\n]*/) || [""])[0]);
// Diem quan trong nhat: phai noi ra rang SO VAN CO du lieu.
check("Bang trong noi ro so VAN CON van ban o cho khac",
  /Sổ vẫn có \d+ văn bản/.test(man2), (man2.match(/Sổ vẫn có \d+ văn bản/) || [""])[0]);

// Va phai bam sang duoc.
const loiTat = page.locator("button").filter({ hasText: /^Tất cả \(\d+\)$/ });
check("Co loi tat sang hang doi con du lieu", await loiTat.count() > 0);
if (await loiTat.count()) {
  await loiTat.first().click();
  await page.waitForTimeout(2200);
  const chip3 = await docChip();
  check("Bam loi tat thi sang dung hang doi co du lieu",
    (chip3.find(c => c.dangChon)?.so ?? 0) > 0,
    `dang mo "${chip3.find(c => c.dangChon)?.nhan}" = ${chip3.find(c => c.dangChon)?.so}`);
}

await browser.close();
const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA SO CAP 1 / HANG DOI TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
