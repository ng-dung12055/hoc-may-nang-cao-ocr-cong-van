// Chạy lần lượt các bài kiểm thử đầu-cuối và tổng hợp kết quả.
// Yêu cầu: docker compose up -d postgres api  và  npm run dev đang chạy.
import { readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "e2e");
const API = process.env.VITE_API_URL || "http://localhost:4000";
const WEB = process.env.E2E_BASE_URL || "http://localhost:5173";

async function ensureRunning(url, label) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error(String(response.status));
  } catch {
    console.error(`[e2e] Chưa chạy ${label} tại ${url}.`);
    console.error("      Khởi động: docker compose up -d postgres api  &&  npm run dev");
    process.exit(1);
  }
}

/**
 * Bộ kiểm thử đăng nhập vài chục lần, mà API chặn 20 lần mỗi 15 phút cho mỗi địa
 * chỉ. Chạm trần thì mọi bài phía sau đổ hàng loạt với những câu vô nghĩa như
 * "không đăng nhập được tài khoản quản trị" hay "chỉ thấy 1 tài khoản" — trông y
 * như database hỏng, và đủ sức làm mất cả tiếng đi tìm một con bọ không tồn tại.
 * Dò trước rồi nói thẳng.
 */
const CACH_NANG_TRAN = "        LOGIN_RATE_LIMIT=500 docker compose up -d api";

async function kiemTraGioiHanDangNhap() {
  let tra;
  try {
    // Một lượt đăng nhập hỏng, chỉ để đọc phần còn lại của hạn mức. Bản thân nó
    // tiêu mất 1 lượt — đáng, vì đổi lại là một câu báo rõ thay vì cả bộ đổ mờ ám.
    tra = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "__do-han-muc__", password: "x" }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    return; // không gọi được thì để từng bài tự báo lỗi của nó
  }

  const conLai = Number(/remaining=(\d+)/.exec(tra.headers.get("ratelimit") || "")?.[1]);
  if (tra.status === 429) {
    console.error("[e2e] API đang CHẶN đăng nhập vì quá nhiều lần thử từ máy này.");
    console.error("      Mọi bài phía sau sẽ trượt, KHÔNG phải vì mã nguồn hỏng — triệu chứng");
    console.error('      hay gặp: "không đăng nhập được tài khoản quản trị", "chỉ thấy 1 tài khoản".');
    console.error("      Chạy lại API với trần cao hơn rồi thử lại:");
    console.error(CACH_NANG_TRAN);
    process.exit(1);
  }
  // Cả bộ tốn khoảng 20 lượt đăng nhập; còn ít hơn thế là chắc chắn đứt giữa chừng.
  if (Number.isFinite(conLai) && conLai < 25) {
    console.error(`[e2e] Hạn mức đăng nhập chỉ còn ${conLai} lượt, mà cả bộ cần khoảng 25.`);
    console.error("      Bộ kiểm thử sẽ đứt giữa chừng. Nâng trần rồi chạy lại:");
    console.error(CACH_NANG_TRAN);
    process.exit(1);
  }
}

await ensureRunning(`${API}/health`, "API service");
await ensureRunning(WEB, "web dev server");
await kiemTraGioiHanDangNhap();

const files = (await readdir(DIR)).filter(name => name.endsWith(".test.mjs")).sort();
const failed = [];

for (const file of files) {
  console.log(`\n──────── ${file} ────────`);
  const code = await new Promise(resolve => {
    const child = spawn(process.execPath, [path.join(DIR, file)], { stdio: "inherit" });
    child.on("close", resolve);
  });
  if (code !== 0) failed.push(file);
}

console.log("\n════════ TỔNG KẾT ════════");
console.log(`Đã chạy: ${files.length} bộ kiểm thử`);
if (failed.length === 0) {
  console.log("Kết quả: TẤT CẢ PASS");
} else {
  console.log(`Thất bại (${failed.length}): ${failed.join(", ")}`);
}
process.exit(failed.length === 0 ? 0 : 1);
