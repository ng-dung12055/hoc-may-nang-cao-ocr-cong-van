// Lưu trữ file đính kèm của công văn.
//
// Bản gốc (scan/PDF) là chứng cứ pháp lý nên phải tồn tại độc lập với trình duyệt:
// - Nội dung file ghi xuống đĩa trong volume Docker (`FILE_STORAGE_DIR`).
// - Metadata + checksum SHA-256 ghi vào bảng `document_files` đúng thiết kế mục 7.3.
//
// Checksum cho phép phát hiện file bị thay đổi sau khi tiếp nhận — điều kiện cần
// để bản gốc giữ được giá trị đối chứng khi tra cứu.

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const STORAGE_DIR = process.env.FILE_STORAGE_DIR || "/app/data/files";

export async function ensureStorage() {
  await fs.mkdir(STORAGE_DIR, { recursive: true });
}

/** Tên file trên đĩa: uuid + phần mở rộng gốc (tránh trùng và tránh ký tự lạ) */
function storageName(originalName) {
  const extension = path.extname(originalName || "").slice(0, 10).replace(/[^.\w]/g, "");
  return `${crypto.randomUUID()}${extension}`;
}

export async function writeFile(buffer, originalName) {
  await ensureStorage();
  const fileName = storageName(originalName);
  const fullPath = path.join(STORAGE_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  return { fileName, relativePath: fileName, checksum, size: buffer.length };
}

export function readFileStreamPath(relativePath) {
  return path.join(STORAGE_DIR, path.basename(relativePath));
}

export async function deleteFile(relativePath) {
  await fs.unlink(readFileStreamPath(relativePath)).catch(() => {});
}
