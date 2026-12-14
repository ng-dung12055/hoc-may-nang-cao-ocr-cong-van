// Đặt lại mật khẩu các tài khoản trên MÁY PHÁT TRIỂN, lấy từ .env.
//
//     npm run dat-mat-khau
//
// Dùng khi muốn máy ở nhà đăng nhập bằng đúng bộ mật khẩu của bản chạy thật, để cả
// nhóm chỉ phải nhớ một bộ.
//
// VÌ SAO KHÔNG GHI THẲNG VÀO TỆP SEED
//
// `database/init/01_schema.sql` nằm trong kho mã, mà kho này công khai trên GitHub.
// Ghi mật khẩu của bản chạy thật vào đó là công bố chúng ra internet — và tệ hơn,
// git giữ lại mãi: xoá ở lần commit sau vẫn còn nguyên trong lịch sử, muốn gỡ phải
// viết lại toàn bộ lịch sử nhánh. Một lần lỡ tay là phải đổi hết mật khẩu thật.
//
// Nên mật khẩu ở `.env` (đã gitignore) và lệnh này đọc từ đó. Mỗi người trong nhóm
// tự điền `.env` của máy mình, lấy từ kênh nội bộ vẫn đang dùng.
//
// KHÔNG BAO GIỜ chạy lệnh này trỏ vào database của bản chạy thật. Nó chỉ nối tới
// container postgres cục bộ, và từ chối chạy nếu DATABASE_URL trỏ ra máy khác.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const TAI_KHOAN = ["admin", "vtdv", "vtpb", "truongphong", "lanhdao", "chuyenvien"];
/** Tên biến trong .env cho từng tài khoản: MK_ADMIN, MK_VTDV, ... */
const bien = ten => `MK_${ten.toUpperCase()}`;

function docEnv() {
  if (!existsSync(".env")) return {};
  const ra = {};
  for (const dong of readFileSync(".env", "utf-8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(dong);
    if (!m) continue;
    ra[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return ra;
}

const env = { ...docEnv(), ...process.env };

// Chốt an toàn: chỉ cho chạy trên database cục bộ.
const url = env.DATABASE_URL || "";
if (url && !/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(url)) {
  console.error("[dat-mat-khau] DATABASE_URL trỏ ra máy khác — từ chối chạy.");
  console.error(`               ${url.replace(/:\/\/[^@]*@/, "://***@")}`);
  console.error("               Lệnh này CHỈ dành cho database trên máy phát triển.");
  process.exit(1);
}

const canDat = TAI_KHOAN.filter(t => (env[bien(t)] || "").trim());
if (canDat.length === 0) {
  console.log("[dat-mat-khau] Chưa có mật khẩu nào trong .env — không đổi gì cả.");
  console.log("               Thêm vào .env những dòng bạn cần, ví dụ:");
  for (const t of TAI_KHOAN) console.log(`                 ${bien(t)}=...`);
  console.log("               Bỏ trống tài khoản nào thì tài khoản đó giữ mật khẩu cũ.");
  process.exit(0);
}

let doi = 0;
for (const ten of canDat) {
  const matKhau = env[bien(ten)].trim();
  if (matKhau.length < 6) {
    console.error(`[dat-mat-khau] ${bien(ten)} ngắn hơn 6 ký tự — bỏ qua ${ten}.`);
    continue;
  }
  // Băm NGAY TRONG container api: nó đã có bcryptjs, còn kho gốc thì không —
  // thêm một phụ thuộc chỉ để chạy một lệnh phụ trợ là cái giá không đáng.
  const bam = execFileSync("docker", [
    "exec", "-i", "qlcv_api",
    "node", "-e", "process.stdout.write(require('bcryptjs').hashSync(process.argv[1], 10))",
    matKhau,
  ], { encoding: "utf-8" }).trim();
  // Truyền hash qua BIẾN của psql, không nhúng vào chuỗi SQL: hash bcrypt có ký tự
  // `$` và `/`, nhúng thẳng là hỏng câu lệnh hoặc tệ hơn.
  //
  // Và phải đưa câu lệnh qua ĐẦU VÀO CHUẨN chứ không qua `-c`: psql KHÔNG thay biến
  // `:'ten'` trong chuỗi của `-c`, nó để nguyên dấu hai chấm rồi báo "syntax error at
  // or near :". Đo được — bản đầu của lệnh này đổ đúng vào đó.
  const ra = execFileSync("docker", [
    "exec", "-i", "qlcv_postgres",
    "psql", "-U", "qlcv_user", "-d", "qlcv_ocr_cks", "-tA",
    "-v", `hash=${bam}`, "-v", `ten=${ten}`,
  ], {
    encoding: "utf-8",
    input: "UPDATE qlcv.users SET password_hash = :'hash', failed_login_count = 0, "
      + "locked_until = NULL, updated_at = now() WHERE username = :'ten' RETURNING username;",
  }).trim();
  // psql trả HAI dòng: tên tài khoản do RETURNING, rồi "UPDATE 1". So bằng dấu `===`
  // với cả khối thì không bao giờ khớp — bản đầu báo "KHÔNG thấy tài khoản" trong khi
  // mật khẩu đã đổi xong, tức nói ngược hẳn việc vừa làm.
  // psql tra HAI dong: ten tai khoan do RETURNING, roi "UPDATE 1". Khong tim thay
  // tai khoan thi chi co "UPDATE 0", khong chua ten — nen phep do nay phan biet duoc.
  if (ra.includes(ten)) { doi += 1; console.log(`[dat-mat-khau] ${ten}: da doi`); }
  else console.error(`[dat-mat-khau] ${ten}: KHONG thay tai khoan nay trong database`);
}

console.log(`[dat-mat-khau] Xong — đổi ${doi}/${canDat.length} tài khoản.`);
console.log("               Mật khẩu chỉ nằm trong .env của máy này, không vào kho mã.");
