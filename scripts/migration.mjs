#!/usr/bin/env node
// Công cụ dòng lệnh cho sổ migration.
//
//   node scripts/migration.mjs trang-thai      xem lược đồ đang chạy bản nào
//   node scripts/migration.mjs ap              áp các bước chưa chạy
//   node scripts/migration.mjs lui 0003        lùi về sau bước 0003
//
// Chạy qua psql trong container để không phải thêm phụ thuộc `pg` vào gói ứng dụng
// chỉ để vận hành. Lùi migration là thao tác KHÔNG quay lại được nếu bước đó xoá dữ
// liệu, nên lệnh `lui` hỏi xác nhận trừ khi có cờ --toi-chac.
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { apCacBuoc, luiVe, banDangChay, docCacBuoc } from "../services/api/src/soMigration.js";

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const THU_MUC = path.join(GOC, "database", "migrations");
const CONTAINER = process.env.PG_CONTAINER || "qlcv_postgres";
const DB = process.env.POSTGRES_DB || "qlcv_ocr_cks";
const NGUOI_DUNG = process.env.POSTGRES_USER || "qlcv_user";
const SCHEMA = process.env.PG_SCHEMA || "qlcv";

const chay = (q, csv = false) => execSync(
  `docker exec -e PGOPTIONS="--search_path=${SCHEMA},public" ${CONTAINER} `
  + `psql -U ${NGUOI_DUNG} -d ${DB} -v ON_ERROR_STOP=1 ${csv ? "--csv" : "-tA"} `
  + `-c "${q.replace(/"/g, '\\"').replace(/\s+/g, " ")}"`,
  { encoding: "utf-8" },
).trim();

const query = async (text, params = []) => {
  let sql = text;
  [...params].forEach((_, i) => {
    const n = params.length - i;
    const v = params[n - 1];
    const gia = v === null || v === undefined ? "NULL"
      : typeof v === "boolean" || typeof v === "number" ? String(v)
        : `'${String(v).replace(/'/g, "''")}'`;
    sql = sql.replaceAll(`$${n}`, gia);
  });
  if (!/^\s*(SELECT|.*RETURNING)/is.test(sql)) {
    chay(sql);
    return { rows: [], rowCount: 0 };
  }
  const dong = chay(sql, true).split("\n").filter(Boolean);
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

const [lenh, thamSo] = process.argv.slice(2);

if (lenh === "trang-thai" || !lenh) {
  const ban = await banDangChay(query);
  const buoc = docCacBuoc(THU_MUC);
  const daCo = await query("SELECT version FROM schema_migrations ORDER BY version");
  const daApSet = new Set(daCo.rows.map(r => r.version));
  console.log(`Lược đồ đang chạy: bản ${ban.banMoiNhat || "(chưa có)"} `
    + `${ban.tenBan ? `(${ban.tenBan}) ` : ""}· ${ban.soBuocDaAp} bước đã áp`);
  console.log("");
  for (const b of buoc) {
    const da = daApSet.has(b.version);
    console.log(`  ${da ? "✓" : "·"} ${b.version}_${b.ten}`
      + `${b.duongLui === null ? "   [KHÔNG có đường lùi]" : ""}`);
  }
  const chuaAp = buoc.filter(b => !daApSet.has(b.version));
  if (chuaAp.length) console.log(`\n${chuaAp.length} bước chưa áp. Chạy: npm run db:migrate`);
} else if (lenh === "ap") {
  const kq = await apCacBuoc(query, THU_MUC);
  console.log(kq.daAp.length ? `Đã áp ${kq.daAp.length} bước: ${kq.daAp.join(", ")}`
    : "Không có bước nào chưa áp.");
} else if (lenh === "lui") {
  if (!thamSo) {
    console.error("Thiếu mốc. Ví dụ: node scripts/migration.mjs lui 0003");
    process.exit(1);
  }
  const sau = await query(
    "SELECT version, ten FROM schema_migrations WHERE version > $1 ORDER BY version DESC", [thamSo]);
  if (sau.rows.length === 0) {
    console.log(`Không có bước nào sau ${thamSo}.`);
    process.exit(0);
  }
  console.log(`Sẽ lùi ${sau.rows.length} bước: ${sau.rows.map(r => `${r.version}_${r.ten}`).join(", ")}`);
  // Hỏi xác nhận: lùi một bước có DROP COLUMN là mất dữ liệu cột đó, không lấy lại
  // được bằng cách áp lại bước ấy.
  if (!process.argv.includes("--toi-chac")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const traLoi = await rl.question("Bước lùi có thể XOÁ DỮ LIỆU. Gõ 'lui' để xác nhận: ");
    rl.close();
    if (traLoi.trim() !== "lui") {
      console.log("Đã huỷ.");
      process.exit(0);
    }
  }
  const kq = await luiVe(query, THU_MUC, thamSo);
  console.log(`Đã lùi: ${kq.daLui.join(", ")}`);
} else {
  console.error(`Lệnh lạ "${lenh}". Dùng: trang-thai | ap | lui <mốc>`);
  process.exit(1);
}
