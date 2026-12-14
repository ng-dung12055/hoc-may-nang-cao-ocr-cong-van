// Kiem tra luu tru file dinh kem THAT:
//  - Upload qua API -> ghi dia + metadata/checksum vao bang document_files
//  - Tai lai bang trinh duyet KHAC (localStorage rong) van mo duoc file
//  - Khong co token -> khong tai duoc file
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const API = "http://localhost:4000";
const results = [];
const check = (name, ok, extra = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}: ${name}${extra ? " — " + extra : ""}`); };

const login = (u, p) => fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: u, password: p }),
}).then(r => r.json());

const vtdv = await login("vtdv", "vtdv123");
const docs = await fetch(`${API}/documents`, { headers: { Authorization: `Bearer ${vtdv.token}` } }).then(r => r.json());
const target = docs.inbound[0];
check("Có công văn để đính kèm", !!target, target?.refNo || "");

// Tao mot file thu co noi dung xac dinh.
//
// Phai la PDF THAT (co %PDF- o dau va %%EOF o cuoi): may chu kiem tep bang NOI
// DUNG chu khong tin duoi tep hay Content-Type do phia gui khai. Truoc day cho nay
// la mot khoi chu thuong doi ten .pdf va no bi tu choi dung nhu thiet ke.
const content = Buffer.concat([
  Buffer.from(`%PDF-1.7\n% Ban goc cong van ${target?.refNo} — thu nghiem luu tru file\n`, "utf-8"),
  Buffer.from("x".repeat(5000), "utf-8"),
  Buffer.from("\n%%EOF", "utf-8"),
]);
const expectedHash = createHash("sha256").update(content).digest("hex");

const form = new FormData();
form.append("file", new Blob([content], { type: "application/pdf" }), "ban-goc-thu-nghiem.pdf");
const uploadRes = await fetch(`${API}/documents/inbound/${target.id}/files`, {
  method: "POST", headers: { Authorization: `Bearer ${vtdv.token}` }, body: form,
});
const uploaded = await uploadRes.json();
check("Upload file thành công", uploadRes.status === 200 && !!uploaded.id, uploaded.id || uploaded.error);
check("Checksum SHA-256 server tính khớp với file gốc", uploaded.checksum === expectedHash, (uploaded.checksum || "").slice(0, 16) + "...");
check("Kích thước lưu đúng", uploaded.size === content.length, `${uploaded.size} bytes`);

// Tai lai noi dung
const download = await fetch(`${API}/files/${uploaded.id}`, { headers: { Authorization: `Bearer ${vtdv.token}` } });
const downloaded = Buffer.from(await download.arrayBuffer());
check("Tải lại được đúng nội dung file", downloaded.equals(content), `${downloaded.length} bytes`);
check("Header xác nhận checksum khớp", download.headers.get("x-checksum-match") === "true");

// Khong co token
const noAuth = await fetch(`${API}/files/${uploaded.id}`);
check("Không có token → không tải được file (401)", noAuth.status === 401, String(noAuth.status));

// Danh sach file cua cong van
const list = await fetch(`${API}/documents/inbound/${target.id}/files`, { headers: { Authorization: `Bearer ${vtdv.token}` } }).then(r => r.json());
check("Liệt kê được file đính kèm của công văn", Array.isArray(list) && list.length > 0, `${list.length} tệp`);

// File nam that tren dia trong container
const { execSync } = await import("node:child_process");
const onDisk = execSync('docker exec qlcv_api ls -1 /app/data/files', { encoding: "utf-8" }).trim().split("\n").filter(Boolean);
check("File tồn tại thật trên đĩa trong volume Docker", onDisk.length > 0, `${onDisk.length} tệp trong /app/data/files`);

// Metadata nam trong bang document_files
const dbRows = execSync(`docker exec qlcv_postgres psql -U qlcv_user -d qlcv_ocr_cks -tAc "SELECT count(*) FROM qlcv.document_files;"`, { encoding: "utf-8" }).trim();
check("Metadata ghi vào bảng document_files", Number(dbRows) > 0, `${dbRows} bản ghi`);

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "\nTAT CA FILE TEST PASS" : `\n${failed.length} TEST FAIL`);
process.exit(failed.length === 0 ? 0 : 1);
