// Cap so so cap 1: KHONG BAO GIO cap lai mot so da dung.
//
// LOI THAT: bo dem `document_book_counters` va so cong van la HAI NGUON khac nhau,
// va khong co gi buoc chung khop. Nhap ton tu so giay, sua tay tren database, khoi
// phuc mot phan tu sao luu — moi thu deu du lam bo dem tut lai sau. Khi da tut thi
// MOI so no cap ra deu trung, may chu tra 409, va ca khau tiep nhan cong van dung
// lai. Do duoc tren mot database da dung lau: bo dem o 128 trong khi so lon nhat da
// dung la 134 — sau so ke tiep deu chac chan trung.
//
// Bai kiem nay EP DUNG dieu kien do: keo bo dem tut ve sau so lon nhat da dung, roi
// doi so cap ra phai nhay qua. Khong ep thi tren mot database moi tinh, bo dem luon
// di truoc va bai kiem xanh ma chang chung minh gi — dung kieu bai kiem khong the
// truot ma toi da gap nhieu lan trong du an nay.
import { execSync } from "node:child_process";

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

const token = (await (await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "vtdv", password: "vtdv123" }),
})).json()).token;
check("Dang nhap van thu don vi", Boolean(token));

const xinSo = async () => (await (await fetch(`${API}/documents/book-number`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ level: 1, bookCode: "VT" }),
})).json()).number;

const nam = new Date().getFullYear();

// TU DUNG DIEU KIEN, khong trong vao du lieu san co.
//
// Ban dau bai kiem doc so lon nhat da dung roi doi no > 0. Tren may da chay lau thi
// dung, nhung tren CI database moi tinh nen khong co so nao — bai kiem do vi mot ly
// do chang lien quan gi toi thu dang kiem. Do la dung cai bay da lam CI do o moi
// commit truoc day, va lan nay chinh toi lap lai no.
//
// Nay tu ghi mot cong van mang so sổ cao roi do quanh no, xoa sach sau khi xong.
const MOC = 900001;
sql(`INSERT INTO qlcv.documents (app_id, document_direction, code_number, title_summary, `
  + `current_status, book_entry_no, created_at) VALUES `
  + `('kt-capso-${MOC}', 'INBOUND', 'KT/${MOC}', 'Kiem thu cap so so', 'MOI_TIEP_NHAN', `
  + `'${MOC}', now()) ON CONFLICT (app_id) DO NOTHING`);

const lonNhat = Number(sql(
  `SELECT COALESCE(MAX(book_entry_no::int),0) FROM qlcv.documents `
  + `WHERE book_entry_no ~ '^[0-9]+$' AND EXTRACT(year FROM created_at) = ${nam}`));
check("Dung duoc dieu kien: co mot so so da dung", lonNhat >= MOC, String(lonNhat));

// EP BO DEM TUT LAI — dung dieu kien gay ra loi.
const cu = sql(
  `SELECT next_number FROM qlcv.document_book_counters WHERE year = ${nam} AND counter_key = 'VT:1'`);
sql(`UPDATE qlcv.document_book_counters SET next_number = ${Math.max(1, lonNhat - 5)} `
  + `WHERE year = ${nam} AND counter_key = 'VT:1'`);
const daKeo = Number(sql(
  `SELECT next_number FROM qlcv.document_book_counters WHERE year = ${nam} AND counter_key = 'VT:1'`));
check("Da keo bo dem tut ve SAU so da dung", daKeo <= lonNhat, `bo dem=${daKeo} · da dung toi=${lonNhat}`);

const so1 = await xinSo();
check("So cap ra NHAY QUA moi so da dung", so1 > lonNhat, `cap ${so1}, da dung toi ${lonNhat}`);
const trung = sql(
  `SELECT count(*) FROM qlcv.documents WHERE book_entry_no = '${so1}' `
  + `AND EXTRACT(year FROM created_at) = ${nam}`);
check("So vua cap CHUA co cong van nao dung", trung === "0", `${trung} cong van dang dung so ${so1}`);

// Hai lan xin lien tiep khong duoc trung nhau — day la ly do bo dem ton tai.
const so2 = await xinSo();
check("Hai lan xin lien tiep ra hai so khac nhau", so2 > so1, `${so1} -> ${so2}`);

// DON SACH DAU VET CUA CHINH BAI KIEM.
//
// Xoa cong van tam, va tra bo dem ve dung cho cu — khong tra thi no ket o 900003 va
// moi cong van ghi so sau do mang mot con so vo ly. Mot bai kiem lam ban du lieu cua
// cac bai khac thi chang khac gi mot bai kiem sai.
sql(`DELETE FROM qlcv.documents WHERE app_id = 'kt-capso-${MOC}'`);
sql(`UPDATE qlcv.document_book_counters SET next_number = ${Number(cu) || 1} `
  + `WHERE year = ${nam} AND counter_key = 'VT:1'`);
const traLai = sql(
  `SELECT next_number FROM qlcv.document_book_counters WHERE year = ${nam} AND counter_key = 'VT:1'`);
check("Da tra bo dem ve cho cu", Number(traLai) === (Number(cu) || 1), `${traLai} (cu: ${cu})`);
check("Da xoa cong van tam",
  sql(`SELECT count(*) FROM qlcv.documents WHERE app_id = 'kt-capso-${MOC}'`) === "0");

const truot = results.filter(([, v]) => !v);
console.log(truot.length === 0 ? "\nTAT CA CAP SO SO TEST PASS" : `\n${truot.length} TEST THAT BAI`);
process.exit(truot.length === 0 ? 0 : 1);
