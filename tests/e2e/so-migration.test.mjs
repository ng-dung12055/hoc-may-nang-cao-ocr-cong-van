// So migration: ghi lai luoc do dang chay la ban nao, va lui lai duoc.
//
// Cach cu van dung: 02_nang_cap.sql la mot tep LUY DANG chay lai o moi lan API khoi
// dong. Nhung no khong tra loi duoc hai cau hoi van hanh:
//   1. "May chu dang chay luoc do ban nao?"
//   2. "Ban nang cap hom qua hong, lui lai the nao?"
//
// Bo kiem nay chay tren mot database TAM (schema rieng) chu khong dung schema that:
// lui migration tren schema dang chay la xoa bang that.
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { apCacBuoc, luiVe, banDangChay, docCacBuoc } from "../../services/api/src/soMigration.js";

const results = [];
const check = (name, ok, extra = "") => {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`);
};

const SCHEMA = `thu_mig_${Date.now() % 1000000}`;
const chay = (q, csv = false) => execSync(
  `docker exec -e PGOPTIONS="--search_path=${SCHEMA},public" qlcv_postgres `
  + `psql -U qlcv_user -d qlcv_ocr_cks -v ON_ERROR_STOP=1 ${csv ? "--csv" : "-tA"} `
  + `-c "${q.replace(/"/g, '\\"').replace(/\s+/g, " ")}"`,
  { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] },
).trim();

const psql = q => chay(q);

/**
 * `query` giả lập cho soMigration.js, chạy trong schema TẠM.
 *
 * Đọc kết quả bằng CSV có tiêu đề rồi ánh xạ theo TÊN CỘT. Bản đầu tôi cắt theo dấu
 * `|` và gán cột theo vị trí — sai ngay khi câu lệnh khác trả về cột khác, và bài
 * kiểm thử báo NaN thay vì báo hỏng ở đúng chỗ.
 *
 * Đặt search_path bằng PGOPTIONS chứ không bằng câu `SET` ghép trước: câu SET cũng
 * sinh ra một dòng đầu ra và nó lẫn vào kết quả.
 */
const query = async (text, params = []) => {
  let sql = text;
  // Thay tham số từ cuối lên đầu để $10 không bị $1 nuốt mất
  [...params].forEach((_, i) => {
    const n = params.length - i;
    const v = params[n - 1];
    const gia = v === null || v === undefined ? "NULL"
      : typeof v === "boolean" || typeof v === "number" ? String(v)
        : `'${String(v).replace(/'/g, "''")}'`;
    sql = sql.replaceAll(`$${n}`, gia);
  });
  const coKetQua = /^\s*(SELECT|.*RETURNING)/is.test(sql);
  if (!coKetQua) {
    chay(sql);
    return { rows: [], rowCount: 0 };
  }
  const ra = chay(sql, true);
  const dong = ra.split("\n").filter(Boolean);
  if (dong.length <= 1) return { rows: [], rowCount: 0 };
  const cot = dong[0].split(",");
  const rows = dong.slice(1).map(d => {
    const o = {};
    d.split(",").forEach((v, i) => { o[cot[i]] = v === "" ? null : v; });
    if (o.n !== undefined) o.n = Number(o.n);
    return o;
  });
  return { rows, rowCount: rows.length };
};

psql(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}`);

const thuMuc = mkdtempSync(path.join(tmpdir(), "mig-"));
writeFileSync(path.join(thuMuc, "0001_dau.sql"), "CREATE TABLE IF NOT EXISTS thu_a (id int);");
writeFileSync(path.join(thuMuc, "0001_dau.down.sql"), "DROP TABLE IF EXISTS thu_a;");
writeFileSync(path.join(thuMuc, "0002_hai.sql"), "CREATE TABLE IF NOT EXISTS thu_b (id int);");
writeFileSync(path.join(thuMuc, "0002_hai.down.sql"), "DROP TABLE IF EXISTS thu_b;");

const coBang = t => psql(
  `SELECT count(*) FROM information_schema.tables WHERE table_schema='${SCHEMA}' AND table_name='${t}'`);

try {
  // ---------- Ap cac buoc ----------
  const b = docCacBuoc(thuMuc);
  check("Doc dung so buoc, sap theo so hieu", b.length === 2 && b[0].version === "0001",
    b.map(x => x.version).join(","));
  check("Nhan ra buoc co duong lui", b.every(x => x.duongLui !== null));

  const lan1 = await apCacBuoc(query, thuMuc, () => {});
  check("Ap ca hai buoc", lan1.daAp.length === 2, lan1.daAp.join(","));
  check("Bang cua buoc 1 da duoc tao", coBang("thu_a") === "1");
  check("Bang cua buoc 2 da duoc tao", coBang("thu_b") === "1");

  // ---------- Luy dang: chay lai khong ap lai ----------
  const lan2 = await apCacBuoc(query, thuMuc, () => {});
  check("LUY DANG: chay lai khong ap lai buoc nao", lan2.daAp.length === 0, lan2.daAp.join(","));

  const ban = await banDangChay(query);
  check("Tra loi duoc dang chay ban nao", ban.banMoiNhat === "0002", ban.banMoiNhat || "(trong)");
  check("Dem dung so buoc da ap", ban.soBuocDaAp === 2, String(ban.soBuocDaAp));

  // ---------- Sua buoc DA AP thi phai DUNG HAN ----------
  writeFileSync(path.join(thuMuc, "0002_hai.sql"), "CREATE TABLE IF NOT EXISTS thu_b (id int, them text);");
  let daNem = false;
  let loi = "";
  try { await apCacBuoc(query, thuMuc, () => {}); } catch (e) { daNem = true; loi = e.message; }
  // Sua mot migration da ap la cach chac chan nhat de hai may chu co hai luoc do khac
  // nhau ma cung khai la cung mot ban. Im lang chay lai con te hon: no chay tren may
  // nay, khong chay tren may kia, va khong ai biet.
  check("Sua buoc da ap -> DUNG HAN, khong im lang", daNem, loi.split("\n")[0] || "");
  check("Thong bao noi ro nen them buoc moi", /thêm một bước mới/.test(loi), loi.split("\n").pop() || "");
  writeFileSync(path.join(thuMuc, "0002_hai.sql"), "CREATE TABLE IF NOT EXISTS thu_b (id int);");

  // ---------- Lui ve moc ----------
  const lui = await luiVe(query, thuMuc, "0001", () => {});
  check("Lui duoc buoc 0002", lui.daLui.includes("0002"), lui.daLui.join(","));
  check("Bang cua buoc 2 da bi bo", coBang("thu_b") === "0");
  check("Bang cua buoc 1 VAN CON", coBang("thu_a") === "1");
  const sauLui = await banDangChay(query);
  check("So ghi dung ban sau khi lui", sauLui.banMoiNhat === "0001", sauLui.banMoiNhat || "(trong)");

  // Ap lai sau khi lui: phai dung duoc lai
  const lan3 = await apCacBuoc(query, thuMuc, () => {});
  check("DOI CHUNG DUONG: ap lai sau khi lui thi buoc 0002 chay lai", lan3.daAp.includes("0002"),
    lan3.daAp.join(","));
  check("Bang cua buoc 2 co lai", coBang("thu_b") === "1");

  // ---------- Buoc KHONG co duong lui: phai tu choi, khong lui nua voi ----------
  writeFileSync(path.join(thuMuc, "0003_ba.sql"), "CREATE TABLE IF NOT EXISTS thu_c (id int);");
  await apCacBuoc(query, thuMuc, () => {});
  check("Ap duoc buoc khong co duong lui", coBang("thu_c") === "1");
  daNem = false; loi = "";
  try { await luiVe(query, thuMuc, "0001", () => {}); } catch (e) { daNem = true; loi = e.message; }
  check("Lui qua buoc khong co .down.sql -> tu choi", daNem, loi.split("\n")[0] || "");
  // Lui duoc mot nua roi bao thanh cong la trang thai te nhat: luoc do khi ay khong
  // giong bat ky ban nao. Nen phai KHONG dung gi ca.
  check("Khong lui nua voi: bang cua 0002 van con", coBang("thu_b") === "1");
  check("Khong lui nua voi: bang cua 0003 van con", coBang("thu_c") === "1");
} finally {
  rmSync(thuMuc, { recursive: true, force: true });
  psql(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
}

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA SO MIGRATION TEST PASS" : `\n${failed.length} TEST THAT BAI`);
process.exit(failed.length === 0 ? 0 : 1);
