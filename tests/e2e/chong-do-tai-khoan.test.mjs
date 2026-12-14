// Hai lop chan do tai khoan con lai sau khi bo ma xac nhan.
//
// Ma xac nhan tu viet da duoc bo han de sau nay thay bang loai manh hon. Trong luc
// do, chan quet tai khoan chi con dua vao HAI lop, va bai kiem nay ton tai de khong
// ai lang le go mat mot lop ma khong nhan ra:
//
//   1. KHOA TAI KHOAN theo failed_login_count/locked_until — chan do dai MOT tai
//      khoan tu nhieu may. Tran IP mot minh khong chan duoc huong nay: ke tan cong
//      doi IP la lai duoc them mot lo luot thu.
//   2. TRAN SO LAN theo dia chi IP — chan quet RONG nhieu tai khoan tu mot may.
//      Khoa tai khoan mot minh khong chan duoc huong nay: moi tai khoan chi an vai
//      luot roi chuyen sang tai khoan khac, khong tai khoan nao cham nguong.
//
// Thieu mot trong hai la ho mot huong.
//
// BAI KIEM NAY KHONG DUOC DUNG LAI CONTAINER API. Ban dau no ha tran xuong 8 roi
// dung lai container de do cho nhanh — va vi khong biet ca bo dang chay voi tran
// nao, luc tra lai no dat ve MAC DINH 20. Moi bai chay sau do het han muc dang nhap
// va truot hang loat voi nhung ly do vo nghia ("chi thay 1 tai khoan", "so den
// trong"). Mot bai kiem lam hong bai khac con te hon la khong co bai kiem nao.
//
// Nay do tren dung cau hinh dang chay:
//   · khoa tai khoan  -> do THAT tren mot tai khoan dung mot lan roi bo
//   · tran IP         -> doc tieu de RateLimit that va kiem no DEM XUONG
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const API = process.env.VITE_API_URL || "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};
const sql = q => execSync(
  `docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "${q}"`,
  { encoding: "utf-8" },
).trim();
const dangNhap = (username, password) => fetch(`${API}/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username, password }),
});
const conLai = res => Number(/remaining=(\d+)/.exec(res.headers.get("ratelimit") || "")?.[1]);

// ── Ma xac nhan da bo han ──
const maCu = await fetch(`${API}/auth/captcha`).then(r => r.status).catch(() => 0);
check("Tuyen /auth/captcha da bo han", maCu === 404, `HTTP ${maCu}`);

// ── Tai khoan dung mot lan, de khong dung toi tai khoan that cua bo kiem thu ──
const TEN = `dothu${String(Date.now()).slice(-9)}`;
const admin = await (await dangNhap("admin", "admin123")).json();
check("Dang nhap dung mat khau, KHONG can ma xac nhan", Boolean(admin.token),
  admin.token ? "co token" : JSON.stringify(admin).slice(0, 80));

const taoRes = await fetch(`${API}/users`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
  // Truong ten la `name`, khong phai `fullName` — doan sai thi may chu tra 400
  // "thieu ho ten" va bai kiem truot voi mot ly do chang lien quan gi den thu
  // dang do.
  body: JSON.stringify({
    username: TEN, password: "MatKhauDung#2026", name: "Tai khoan do thu",
    email: `${TEN}@kiemthu.local`, role: "cv",
  }),
});
check("Tao duoc tai khoan dung mot lan de do", taoRes.status === 200 || taoRes.status === 201,
  `HTTP ${taoRes.status}`);

// ── Lop 1: khoa tai khoan ──
let khoa = 0;
for (let i = 1; i <= 8 && !khoa; i += 1) {
  const r = await dangNhap(TEN, "mat-khau-sai-hoan-toan");
  if (r.status === 423) khoa = i;
}
check("Sai mat khau nhieu lan -> tai khoan bi KHOA (423)", khoa > 0, `khoa tu lan thu ${khoa}`);
const trongDb = sql(`SELECT locked_until > now() FROM qlcv.users WHERE username = '${TEN}'`);
check("Database ghi dung tai khoan dang bi khoa", trongDb === "t", `locked_until > now(): ${trongDb}`);
// Neu khoa khong chan duoc ca mat khau DUNG thi no chi la mot dong chu.
const dungKhiKhoa = await dangNhap(TEN, "MatKhauDung#2026");
check("Dang khoa thi mat khau DUNG cung khong vao duoc", dungKhiKhoa.status === 423,
  `HTTP ${dungKhiKhoa.status}`);

// ── Lop 2: tran theo IP ──
// Doc tieu de RateLimit that thay vi dot het han muc: dot het la moi bai chay sau
// deu truot. Tieu de nay do chinh bo dem dang chay phat ra, nen no dem xuong la
// bang chung lop chan dang song — va no dem theo DIA CHI, khong theo tai khoan.
const t1 = await dangNhap(`khong-ton-tai-a-${TEN}`, "x");
const t2 = await dangNhap(`khong-ton-tai-b-${TEN}`, "x");
const coTran = Number.isFinite(conLai(t1));

if (coTran) {
  check("Bo dem tran DEM XUONG qua moi lan thu", conLai(t2) === conLai(t1) - 1,
    `${conLai(t1)} -> ${conLai(t2)}`);
  // Va no dem theo DIA CHI chu khong theo tai khoan: hai ten dang nhap khac nhau
  // van tru vao cung mot bo dem. Day chinh la thu chan quet rong nhieu tai khoan.
  check("Tran dem theo DIA CHI, khong theo tung tai khoan", conLai(t2) < conLai(t1),
    "hai ten khac nhau van tru chung mot bo dem");
} else {
  // BAN CHAY TREN MAY PHAT TRIEN DA TAT TRAN (LOGIN_RATE_LIMIT=0) — co y, de nguoi
  // sua khong bi khoa 15 phut giua luc dang lam. Khong im lang bo qua: neu bo qua
  // im lang thi den luc ban chay THAT cung tat tran, bai kiem nay van xanh.
  //
  // Nen thay vi do luc chay, do CAU HINH cua ban chay that: no phai ghim mot so
  // duong, va ghim cung chu khong doc tu bien moi truong.
  console.log("  (may nay dat LOGIN_RATE_LIMIT=0 — do cau hinh ban chay that thay vi do luc chay)");
  const prod = readFileSync("deploy/docker-compose.prod.yml", "utf-8");
  const ghim = /LOGIN_RATE_LIMIT:\s*"?(\d+)"?\s*$/m.exec(prod);
  check("Ban chay that VAN ghim tran dang nhap duong", Boolean(ghim) && Number(ghim[1]) > 0,
    ghim ? `LOGIN_RATE_LIMIT: ${ghim[1]}` : "khong tim thay dong LOGIN_RATE_LIMIT");
  check("Va ghim CUNG, khong doc tu bien moi truong", !/LOGIN_RATE_LIMIT:\s*\$\{/.test(prod),
    "de no doc bien moi truong thi mot bien lac tren may chu la tat sach lop chan");
}

// ── Don dep ──
// Tuyen DELETE /users la XOA MEM (is_active = false) — dung cho mot he thong cong
// van: ho so xu ly cong viec van tro toi tai khoan da nghi, xoa han la mat dau vet.
// Phep do o day phai bam theo hanh vi that ay, chu khong doi tai khoan bien mat.
const idThu = sql(`SELECT id FROM qlcv.users WHERE username = '${TEN}'`);
await fetch(`${API}/users/${encodeURIComponent(idThu)}`, {
  method: "DELETE", headers: { Authorization: `Bearer ${admin.token}` },
}).catch(() => {});
const conHoatDong = sql(`SELECT is_active FROM qlcv.users WHERE username = '${TEN}'`);
check("Xoa tai khoan la VO HIEU HOA, khong xoa han", conHoatDong === "f", `is_active = ${conHoatDong}`);
// Rieng hang do thu nay thi don han khoi database, de lan chay sau khong tich rac.
sql(`DELETE FROM qlcv.users WHERE username = '${TEN}'`);
check("Don sach hang do thu khoi database",
  sql(`SELECT count(*) FROM qlcv.users WHERE username = '${TEN}'`) === "0");

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA CHONG DO TAI KHOAN TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
