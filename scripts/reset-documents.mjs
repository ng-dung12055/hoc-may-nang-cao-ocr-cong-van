// Xóa toàn bộ dữ liệu nghiệp vụ để hệ thống trở về trạng thái của một đơn vị
// mới triển khai: không công văn, không nhật ký, không thông báo, không tệp.
//
// GIỮ NGUYÊN: tài khoản người dùng, phòng ban, phân quyền và cấu hình hệ thống.
//
// Dùng khi muốn gỡ bộ công văn trình diễn khỏi database đã chạy:
//   npm run db:reset-documents
import { execSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const CONTAINER = process.env.POSTGRES_CONTAINER || "qlcv_postgres";
const DB_USER = process.env.POSTGRES_USER || "qlcv_user";
const DB_NAME = process.env.POSTGRES_DB || "qlcv_ocr_cks";

const psql = statement =>
  execSync(`docker exec ${CONTAINER} psql -U ${DB_USER} -d ${DB_NAME} -tAc "${statement}"`,
    { encoding: "utf-8" }).trim();

let before;
try {
  before = {
    documents: psql("SELECT count(*) FROM qlcv.documents;"),
    audit: psql("SELECT count(*) FROM qlcv.audit_logs;"),
    files: psql("SELECT count(*) FROM qlcv.document_files;"),
  };
} catch (error) {
  console.error(`[reset] Không kết nối được database trong container "${CONTAINER}".`);
  console.error("        Khởi động trước: docker compose up -d postgres");
  console.error(`        Chi tiết: ${error.message.split("\n")[0]}`);
  process.exit(1);
}

console.log("Sẽ XÓA toàn bộ dữ liệu nghiệp vụ trong database:");
console.log(`  · ${before.documents} công văn (kèm lịch sử xử lý)`);
console.log(`  · ${before.audit} bản ghi nhật ký`);
console.log(`  · ${before.files} tệp đính kèm (metadata)`);
console.log("Giữ nguyên: tài khoản, phòng ban, phân quyền, cấu hình hệ thống.\n");

const readline = createInterface({ input: process.stdin, output: process.stdout });
const answer = (await readline.question('Gõ "XOA" để xác nhận: ')).trim();
readline.close();

if (answer !== "XOA") {
  console.log("Đã hủy, không thay đổi gì.");
  process.exit(0);
}

psql(`TRUNCATE qlcv.documents, qlcv.document_workflow_history, qlcv.document_files,
       qlcv.audit_logs, qlcv.notifications, qlcv.ocr_jobs CASCADE;`);

console.log("\nĐã xóa xong. Hệ thống trở về trạng thái khởi đầu.");
console.log("Đặt VITE_SEED_DEMO_DATA=false trong .env để lần đăng nhập sau không nạp lại bộ trình diễn.");
console.log("Tệp đã tải lên vẫn nằm trong volume Docker api_files; xóa hẳn bằng:");
console.log("  docker compose down && docker volume rm nckh-project2-qlcv-ocr-cks_api_files");
