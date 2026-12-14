// Dau xuong dong khong duoc lam API dung; sua NOI DUNG migration da ap thi van phai dung.
//
// LOI THAT (18/10/2026): phat hanh API tu mot ban checkout CRLF (git tren Windows,
// core.autocrlf=true). So migration tren production ghi ma bam 0001/0002/0005 theo
// LF, 0003/0004 theo CRLF; ma bam tinh tren nguyen byte nen 0001 "da bi sua", API
// dung ngay luc khoi dong va trang tra 502. Ban clone LF sach (Linux, Mac, CI) cung
// vap — lech 0003/0004.
//
// Do: (1) so ghi LF, tep CRLF -> chay duoc; (2) so ghi CRLF, tep LF -> chay duoc;
// (3) sua mot cau SQL -> van DUNG, cau loi cu; (4) buoc moi ghi ma bam cua ban LF,
// du tep tren dia la CRLF — de may nao checkout cung khop.
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { apCacBuoc } from "../../services/api/src/soMigration.js";

const results = [];
const check = (ten, ok, them = "") => {
  results.push([ten, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}: ${ten}${them ? " — " + them : ""}`);
};

const bam = s => createHash("sha256").update(s, "utf8").digest("hex");
const LF = "ALTER TABLE a ADD COLUMN IF NOT EXISTS b text;\nCREATE INDEX IF NOT EXISTS i ON a (b);\n";
const CRLF = LF.replace(/\n/g, "\r\n");

/** Thu muc tam chua mot buoc 0001; tra ve duong dan. */
const thuMucVoi = noiDung => {
  const d = mkdtempSync(join(tmpdir(), "mig-"));
  writeFileSync(join(d, "0001_thu.sql"), noiDung);
  return d;
};

/** Query gia: so da ghi `daGhi` (hoac rong); moi lenh khac duoc ghi lai. */
const taoQuery = daGhi => {
  const lenh = [];
  const query = async (sql, thamSo) => {
    if (/CREATE TABLE IF NOT EXISTS schema_migrations/.test(sql)) return { rows: [] };
    if (/^SELECT version, checksum, ten FROM schema_migrations/.test(sql)) {
      return { rows: daGhi ? [{ version: "0001", checksum: daGhi, ten: "thu" }] : [] };
    }
    lenh.push({ sql, thamSo });
    return { rows: [] };
  };
  return { query, lenh };
};

const chay = async (noiDungTep, daGhi) => {
  const d = thuMucVoi(noiDungTep);
  const { query, lenh } = taoQuery(daGhi);
  try {
    const kq = await apCacBuoc(query, d, () => {});
    return { loi: null, kq, lenh };
  } catch (e) {
    return { loi: e.message, kq: null, lenh };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
};

// (1) So ghi theo LF, tep tren dia la CRLF (checkout Windows)
let r = await chay(CRLF, bam(LF));
check("So LF, tep CRLF: khoi dong duoc, khong ap lai", r.loi === null && r.kq.daAp.length === 0 && r.lenh.length === 0, r.loi || "");

// (2) So ghi theo CRLF, tep tren dia la LF (clone Linux/Mac/CI)
r = await chay(LF, bam(CRLF));
check("So CRLF, tep LF: khoi dong duoc, khong ap lai", r.loi === null && r.kq.daAp.length === 0 && r.lenh.length === 0, r.loi || "");

// (3) Sua noi dung that: van phai dung, du khac ca xuong dong
const SUA = LF.replace("b text", "b integer");
r = await chay(SUA, bam(LF));
check("Sua mot cau SQL (LF): van DUNG", /đã áp lúc trước nhưng nội dung tệp nay khác/.test(r.loi || ""), r.loi || "khong loi");
r = await chay(SUA.replace(/\n/g, "\r\n"), bam(LF));
check("Sua mot cau SQL (CRLF): van DUNG", /đã áp lúc trước nhưng nội dung tệp nay khác/.test(r.loi || ""), r.loi || "khong loi");

// (4) Buoc moi: ghi ma bam ban LF du tep la CRLF
r = await chay(CRLF, null);
const ghi = r.lenh.find(l => /INSERT INTO schema_migrations/.test(l.sql));
check("Buoc moi tren tep CRLF: ap va ghi ma bam ban LF", r.loi === null && r.kq.daAp.includes("0001") && ghi?.thamSo?.[2] === bam(LF),
  ghi ? String(ghi.thamSo[2]).slice(0, 12) : String(r.loi));

const hong = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - hong.length}/${results.length} PASS`);
process.exitCode = hong.length ? 1 : 0;
