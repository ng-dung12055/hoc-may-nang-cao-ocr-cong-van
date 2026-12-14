// Kiểm tệp tải lên bằng NỘI DUNG THẬT.
//
// Lý do tồn tại: `req.file.mimetype` mà multer đưa ra chính là header Content-Type
// do phía gửi đặt — tức do người tải lên tự khai. Đặt tên "bao-cao.pdf" và khai
// "application/pdf" cho một tệp bất kỳ là chuyện gõ vài dòng.
//
// Dùng tệp THẬT trong kho làm mẫu hợp lệ, và tự dựng các tệp hỏng — cách đó vừa
// chứng minh bộ kiểm không chặn nhầm tệp bình thường, vừa chứng minh nó bắt được
// thứ cần bắt.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { kiemTepTaiLen, nhanDangKieuThat, KET_LUAN } from "../../services/api/src/kiemTep.js";

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const tep = ten => fs.readFileSync(path.join(GOC, "tests", "fixtures", "pdf", ten));

let hong = 0;
const kiem = (ten, dat, them = "") => {
  if (!dat) hong++;
  console.log(`${dat ? "PASS" : "FAIL"}: ${ten}${them ? ` — ${them}` : ""}`);
};

const pdfThat = tep("co-chu-ky-pades.pdf");

console.log("=== Tệp bình thường phải qua ===");
let r = kiemTepTaiLen(pdfThat, "cong-van.pdf");
kiem("PDF thật được nhận", r.ketLuan === KET_LUAN.SACH, r.lyDo);
kiem("nhận ra kiểu thật là pdf", r.kieuThat, "pdf");

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]);
kiem("PNG được nhận", kiemTepTaiLen(png, "anh.png").ketLuan === KET_LUAN.SACH);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]);
kiem("JPG được nhận", kiemTepTaiLen(jpg, "anh.jpg").ketLuan === KET_LUAN.SACH);
kiem("đuôi .jpeg cũng được nhận", kiemTepTaiLen(jpg, "anh.jpeg").ketLuan === KET_LUAN.SACH);

console.log("\n=== Đuôi tệp nói dối phải bị chặn ===");
// Ca đáng chặn nhất: tệp mang một thứ nhưng đội tên một thứ khác.
r = kiemTepTaiLen(png, "bao-cao.pdf");
kiem("PNG đội tên .pdf -> từ chối", r.ketLuan === KET_LUAN.TU_CHOI, r.lyDo);
kiem("lý do nói rõ nội dung thật là gì", /ảnh PNG/.test(r.lyDo), r.lyDo);
r = kiemTepTaiLen(pdfThat, "van-ban.docx");
kiem("PDF đội tên .docx -> từ chối", r.ketLuan === KET_LUAN.TU_CHOI, r.lyDo);

// Tệp thực thi đổi đuôi thành .pdf — thứ mà "kiểm tra đuôi tệp" bỏ lọt hoàn toàn
const exe = Buffer.concat([Buffer.from("MZ\x90\x00\x03\x00\x00\x00", "latin1"), Buffer.alloc(500)]);
r = kiemTepTaiLen(exe, "cong-van.pdf");
kiem("tệp thực thi đội tên .pdf -> từ chối", r.ketLuan === KET_LUAN.TU_CHOI, r.lyDo);

r = kiemTepTaiLen(pdfThat, "cong-van.exe");
kiem("đuôi không hỗ trợ -> từ chối", r.ketLuan === KET_LUAN.TU_CHOI, r.lyDo);
kiem("tệp rỗng -> từ chối", kiemTepTaiLen(Buffer.alloc(0), "a.pdf").ketLuan === KET_LUAN.TU_CHOI);

console.log("\n=== PDF hỏng, PDF khoá, PDF mang mã tự chạy ===");
// Cụt đuôi: thiếu %%EOF nghĩa là tải dở hoặc bị cắt. Nhận vào thì OCR sẽ hỏng ở
// tận bước sau với một thông báo chẳng liên quan gì tới nguyên nhân.
const cut = pdfThat.subarray(0, Math.floor(pdfThat.length / 2));
r = kiemTepTaiLen(cut, "cut.pdf");
kiem("PDF cụt -> từ chối", r.ketLuan === KET_LUAN.TU_CHOI, r.lyDo);

// PDF đặt mật khẩu: vẫn nhận vì đó là bản gốc hợp lệ, nhưng phải cảnh báo ngay —
// không thì người dùng bấm OCR, chờ, rồi nhận một lỗi không hiểu nổi.
const khoa = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(300), Buffer.from("\ntrailer<</Encrypt 9 0 R>>\n%%EOF")]);
r = kiemTepTaiLen(khoa, "khoa.pdf");
kiem("PDF đặt mật khẩu -> vẫn nhận", r.ketLuan === KET_LUAN.SACH, r.lyDo);
kiem("nhưng có cảnh báo không OCR được", r.canhBao.some(c => /mật khẩu/.test(c)), r.canhBao.join(" | "));

// Ranh giới CÁCH LY / CẢNH BÁO đặt theo SỐ ĐO trên 70 công văn thật trong
// data/OCR, không theo cảm tính:
//
//   /EmbeddedFile   2 tệp — thông tư đính kèm biểu mẫu, hoàn toàn bình thường
//   /JavaScript     1 tệp — Adobe tự thêm cho biểu mẫu điền được
//   /Launch         0 tệp
//
// Bản đầu tôi cách ly cả ba và nó chặn nhầm 3 trên 70 công văn hợp lệ — tỉ lệ đủ
// để văn thư mất lòng tin vào cảnh báo rồi bỏ qua tất, kể cả cái đúng. Chỉ
// /Launch mới cách ly: nó mở chương trình khác trên máy người đọc và không có lý
// do chính đáng nào trong một công văn.
const pdfCo = mo => Buffer.concat([Buffer.from(`%PDF-1.7\n${mo} 1 0 R\n`), Buffer.alloc(200), Buffer.from("\n%%EOF")]);

let kq = kiemTepTaiLen(pdfCo("/Launch"), "xau.pdf");
kiem("PDF chứa /Launch -> cách ly", kq.ketLuan === KET_LUAN.NGHI_NGO, kq.lyDo.slice(0, 66));

for (const [mo, nhan] of [["/JavaScript", "JavaScript"], ["/EmbeddedFile", "đính kèm"]]) {
  kq = kiemTepTaiLen(pdfCo(mo), "thuong.pdf");
  kiem(`PDF chứa ${mo} -> VẪN NHẬN, chỉ cảnh báo`, kq.ketLuan === KET_LUAN.SACH, kq.ketLuan);
  kiem(`  cảnh báo nêu đúng ${nhan}`, kq.canhBao.some(c => c.includes(nhan)), kq.canhBao.join(" | ") || "(không có)");
}

console.log("\n=== Tệp nén ===");
const soNho = n => Buffer.from([n & 255, (n >> 8) & 255]);
const soLon = n => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]);
/** Dựng một ZIP tối thiểu chỉ có mục lục — đủ để bộ kiểm đọc số khai. */
const dungZip = (ten, coNen, giaiNen) => {
  const t = Buffer.from(ten, "latin1");
  const cuc = Buffer.concat([soLon(0x04034b50), soNho(20), soNho(0), soNho(8), soNho(0), soNho(0),
    soLon(0), soLon(coNen), soLon(giaiNen), soNho(t.length), soNho(0), t, Buffer.alloc(coNen)]);
  const muc = Buffer.concat([soLon(0x02014b50), soNho(20), soNho(20), soNho(0), soNho(8), soNho(0), soNho(0),
    soLon(0), soLon(coNen), soLon(giaiNen), soNho(t.length), soNho(0), soNho(0), soNho(0), soNho(0),
    soLon(0), soLon(0), t]);
  const cuoi = Buffer.concat([soLon(0x06054b50), soNho(0), soNho(0), soNho(1), soNho(1),
    soLon(muc.length), soLon(cuc.length), soNho(0)]);
  return Buffer.concat([cuc, muc, cuoi]);
};

kiem("DOCX hợp lệ được nhận",
  kiemTepTaiLen(dungZip("word/document.xml", 500, 4000), "a.docx").ketLuan === KET_LUAN.SACH);
r = kiemTepTaiLen(dungZip("anh/mo.txt", 500, 4000), "a.docx");
kiem("ZIP không có word/document.xml đội tên .docx -> từ chối", r.ketLuan === KET_LUAN.TU_CHOI, r.lyDo);

// Tệp nén phồng: khai giải nén ra hàng trăm lần kích thước gốc. Chặn TRƯỚC khi
// giải nén, dựa vào chính con số tệp tự khai trong mục lục.
r = kiemTepTaiLen(dungZip("word/document.xml", 1000, 900 * 1000 * 1000), "bom.docx");
kiem("tệp nén phồng bất thường -> cách ly", r.ketLuan === KET_LUAN.NGHI_NGO, r.lyDo.slice(0, 70));

console.log("\n=== Nhận dạng kiểu thật ===");
kiem("nhận ra PDF", nhanDangKieuThat(pdfThat)?.kieu, "pdf");
kiem("nhận ra PNG", nhanDangKieuThat(png)?.kieu, "png");
kiem("dữ liệu rác -> null", nhanDangKieuThat(Buffer.alloc(64)) === null);
kiem("buffer quá ngắn -> null, không ném lỗi", nhanDangKieuThat(Buffer.from([1, 2])) === null);

console.log(hong === 0 ? "\nTẤT CẢ TEST KIỂM TỆP PASS" : `\n${hong} TEST THẤT BẠI`);
process.exit(hong === 0 ? 0 : 1);
