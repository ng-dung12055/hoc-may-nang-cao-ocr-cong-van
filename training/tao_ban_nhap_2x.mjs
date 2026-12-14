/** Tạo OCR nháp Tesseract 2x để đối chiếu khi gán nhãn, không làm nhãn chuẩn. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createWorker } from 'tesseract.js';

const root = path.join('data', 'test_ung_vien', 'scan_that');
const ds = JSON.parse(fs.readFileSync(path.join(root, 'danh_sach_uu_tien.json'), 'utf8'));
const ghiDe = process.argv.includes('--ghi-de');
const worker = await createWorker('vie');

try {
  for (const { ma_van_ban: ma } of ds) {
    const folder = path.join(root, ma);
    const originalPath = path.join(folder, 'ban_nhap_tesseract_CHUA_SOAT.json');
    const original = JSON.parse(fs.readFileSync(originalPath, 'utf8'));
    // Bản 07/2013 đã được OCR trên ảnh PNG 2x từ đầu.
    if (original.render_scale >= 2) {
      console.log(`${ma}: đã có OCR 2x, bỏ qua`);
      continue;
    }
    const pdfHash = crypto.createHash('sha256')
      .update(fs.readFileSync(path.join(folder, 'ban_quet.pdf'))).digest('hex');
    if (original.pdf_sha256 !== pdfHash) throw new Error(`${ma}: PDF đã đổi`);
    const outPath = path.join(folder, 'ban_nhap_tesseract_2x_CHUA_SOAT.json');
    if (fs.existsSync(outPath) && !ghiDe) {
      const cached = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      if (cached.pdf_sha256 !== pdfHash || cached.pages.length !== original.pages.length) {
        throw new Error(`${ma}: cache 2x không khớp; kiểm tra trước khi dùng --ghi-de`);
      }
      console.log(`${ma}: cache 2x hợp lệ, bỏ qua`);
      continue;
    }
    const pages = [];
    for (const old of original.pages) {
      const n = old.page;
      const image = path.join(root, 'anh_soat', ma,
        `trang_${String(n).padStart(4, '0')}.jpg`);
      if (!fs.existsSync(image)) throw new Error(`${ma}: thiếu ảnh ${image}`);
      const { data } = await worker.recognize(image);
      pages.push({ page: n, text: data.text, confidence: data.confidence,
        rotation_degrees_counterclockwise:
          ma === 'CDC-HN-2025-11-10' && n === 2 ? 270 : 0 });
      console.log(`${ma} trang ${n}: 1x=${old.confidence}% 2x=${data.confidence}%`);
    }
    const draft = { code: ma, pdf_sha256: pdfHash, ocr_engine: 'tesseract.js',
      language: 'vie', render_scale: 2, image_format: 'jpeg-quality-88',
      status: 'CHUA_SOAT_TAY_KHONG_PHAI_BAN_CHUAN', pages };
    fs.writeFileSync(outPath, JSON.stringify(draft, null, 2));
    fs.writeFileSync(path.join(folder, 'ban_nhap_tesseract_2x_CHUA_SOAT.txt'),
      pages.map(p => `=== TRANG ${p.page} ===\n${p.text}`).join('\n\n'));
  }
} finally {
  await worker.terminate();
}
