// Sổ migration: ghi lại lược đồ đang chạy là bản nào, và cho lùi lại được.
//
// Cách cũ vẫn giữ nguyên và vẫn đúng: `02_nang_cap.sql` là một tệp LŨY ĐẲNG chạy lại
// ở mọi lần API khởi động, nên bản cài đã có dữ liệu luôn bắt kịp mã nguồn. Nhưng nó
// không trả lời được hai câu hỏi vận hành:
//
//   1. "Máy chủ đang chạy lược đồ bản nào?" — không có gì để so, chỉ có thể đọc từng
//      bảng ra rồi đoán.
//   2. "Bản nâng cấp hôm qua hỏng, lùi lại thế nào?" — không có đường lùi nào cả.
//
// Nên thêm một SỔ, không thay cách cũ. Tệp lũy đẳng vẫn là lưới an toàn; sổ này ghi
// mốc và giữ các bước lùi.
//
// Các bước nằm ở `database/migrations/NNNN_ten.sql`, và bước nào lùi được thì có tệp
// `NNNN_ten.down.sql` đi kèm. Bước KHÔNG có tệp `.down.sql` được ghi rõ là không lùi
// được, chứ không im lặng bỏ qua lúc lùi — im lặng ở đây nghĩa là người vận hành
// tưởng đã lùi xong trong khi lược đồ vẫn nguyên.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { tachCauLenh } from "./sqlNangCap.js";

export const BANG_SO = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     varchar(20) PRIMARY KEY,
  ten         varchar(200) NOT NULL,
  checksum    char(64) NOT NULL,
  so_cau_lenh integer NOT NULL,
  co_duong_lui boolean NOT NULL DEFAULT false,
  applied_at  timestamptz NOT NULL DEFAULT now()
)`;

const bam = chuoi => createHash("sha256").update(chuoi, "utf8").digest("hex");

/**
 * Các mã băm được coi là CÙNG MỘT nội dung migration.
 *
 * Mã băm từng tính trên nguyên byte của tệp, nên dấu xuống dòng cũng tính. Git trên
 * Windows (core.autocrlf=true) checkout ra CRLF, máy Linux/Mac hay CI ra LF — CÙNG
 * MỘT commit mà hai mã băm. Đo được trên production: sổ ghi 0001/0002/0005 theo LF,
 * 0003/0004 theo CRLF (tuỳ lúc tệp được checkout trên máy phát hành); phát hành từ
 * một bản checkout CRLF là 0001 "đã bị sửa", API dừng ngay lúc khởi động và trả 502.
 *
 * Khác biệt xuống dòng không đổi một câu SQL nào, nên chấp nhận cả bản LF, bản CRLF
 * và nguyên byte của tệp. Sửa NỘI DUNG thì vẫn lệch mọi dạng — chốt cũ còn nguyên.
 */
export function cacMaBamHopLe(noiDung) {
  const lf = noiDung.replace(/\r\n/g, "\n");
  return [bam(lf), bam(lf.replace(/\n/g, "\r\n")), bam(noiDung)];
}

/** Đọc các bước trong thư mục, sắp theo số hiệu. */
export function docCacBuoc(thuMuc) {
  if (!existsSync(thuMuc)) return [];
  return readdirSync(thuMuc)
    .filter(t => /^\d{4}_.+\.sql$/.test(t) && !t.endsWith(".down.sql"))
    .sort()
    .map(tep => {
      const version = tep.slice(0, 4);
      const noiDung = readFileSync(path.join(thuMuc, tep), "utf8");
      const tepLui = path.join(thuMuc, tep.replace(/\.sql$/, ".down.sql"));
      const maBam = cacMaBamHopLe(noiDung);
      return {
        version,
        ten: tep.slice(5, -4),
        tep,
        noiDung,
        // Bước mới ghi mã của bản LF — dạng git lưu, máy nào checkout cũng ra được
        checksum: maBam[0],
        cacMaBam: maBam,
        duongLui: existsSync(tepLui) ? readFileSync(tepLui, "utf8") : null,
      };
    });
}

/**
 * Áp các bước chưa chạy.
 *
 * Bước ĐÃ chạy mà nội dung đổi thì DỪNG HẲN chứ không chạy lại: sửa một migration đã
 * áp là cách chắc chắn nhất để hai máy chủ có hai lược đồ khác nhau mà cùng khai là
 * cùng một bản. Muốn đổi thì thêm bước mới.
 */
export async function apCacBuoc(query, thuMuc, ghiLog = console.log) {
  await query(BANG_SO);
  const daCo = await query("SELECT version, checksum, ten FROM schema_migrations");
  const soCu = new Map(daCo.rows.map(r => [r.version, r]));
  const buoc = docCacBuoc(thuMuc);
  const daAp = [];

  for (const b of buoc) {
    const cu = soCu.get(b.version);
    if (cu) {
      if (!b.cacMaBam.includes(cu.checksum)) {
        throw new Error(
          `Migration ${b.version}_${b.ten} đã áp lúc trước nhưng nội dung tệp nay khác.\n`
          + "Sửa một migration đã áp là cách chắc chắn nhất để hai máy chủ có hai lược đồ\n"
          + "khác nhau mà cùng khai là cùng một bản. Hãy thêm một bước mới thay vì sửa bước cũ.");
      }
      continue;
    }
    const cauLenh = tachCauLenh(b.noiDung);
    for (const cau of cauLenh) await query(cau);
    await query(
      `INSERT INTO schema_migrations (version, ten, checksum, so_cau_lenh, co_duong_lui)
       VALUES ($1, $2, $3, $4, $5)`,
      [b.version, b.ten, b.checksum, cauLenh.length, b.duongLui !== null]);
    daAp.push(b.version);
    ghiLog(`[migration] đã áp ${b.version}_${b.ten} (${cauLenh.length} câu lệnh`
      + `${b.duongLui === null ? ", KHÔNG có đường lùi" : ""})`);
  }
  return { daAp, tongSo: buoc.length };
}

/**
 * Lùi về một mốc: chạy tệp `.down.sql` của các bước SAU mốc đó, theo thứ tự ngược.
 *
 * Bước không có đường lùi thì DỪNG và nói rõ bước nào — lùi được một nửa rồi báo
 * thành công là trạng thái tệ nhất, vì lược đồ khi ấy không giống bất kỳ bản nào.
 */
export async function luiVe(query, thuMuc, mocVersion, ghiLog = console.log) {
  await query(BANG_SO);
  const daCo = await query(
    "SELECT version, ten FROM schema_migrations WHERE version > $1 ORDER BY version DESC",
    [mocVersion]);
  if (daCo.rows.length === 0) return { daLui: [], ghiChu: "Không có bước nào sau mốc này" };

  const buoc = new Map(docCacBuoc(thuMuc).map(b => [b.version, b]));
  const thieu = daCo.rows.filter(r => !buoc.get(r.version)?.duongLui);
  if (thieu.length > 0) {
    throw new Error(
      `Không lùi được: ${thieu.map(t => `${t.version}_${t.ten}`).join(", ")} không có tệp .down.sql.\n`
      + "Lùi được một nửa rồi báo thành công là trạng thái tệ nhất — lược đồ khi ấy không\n"
      + "giống bất kỳ bản nào. Hãy khôi phục từ bản sao lưu.");
  }

  const daLui = [];
  for (const r of daCo.rows) {
    const b = buoc.get(r.version);
    for (const cau of tachCauLenh(b.duongLui)) await query(cau);
    await query("DELETE FROM schema_migrations WHERE version = $1", [r.version]);
    daLui.push(r.version);
    ghiLog(`[migration] đã lùi ${r.version}_${r.ten}`);
  }
  return { daLui, ghiChu: null };
}

/** Lược đồ đang chạy là bản nào — để `/health` và người vận hành trả lời được. */
export async function banDangChay(query) {
  await query(BANG_SO);
  const r = await query(
    "SELECT version, ten, applied_at FROM schema_migrations ORDER BY version DESC LIMIT 1");
  const dem = await query("SELECT count(*)::int AS n FROM schema_migrations");
  return {
    banMoiNhat: r.rows[0]?.version || null,
    tenBan: r.rows[0]?.ten || null,
    apLuc: r.rows[0]?.applied_at || null,
    soBuocDaAp: dem.rows[0].n,
  };
}
