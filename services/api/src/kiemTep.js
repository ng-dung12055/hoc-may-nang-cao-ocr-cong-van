// Kiểm tệp tải lên bằng NỘI DUNG THẬT, không tin đuôi tệp và không tin kiểu do
// trình duyệt khai.
//
// `req.file.mimetype` mà multer đưa ra chính là header Content-Type do phía gửi
// đặt — tức là do người tải lên tự khai. Đặt tên "bao-cao.pdf" và khai
// "application/pdf" cho một tệp bất kỳ là chuyện gõ vài dòng, nên hai thứ đó không
// dùng làm căn cứ kiểm tra được.
//
// Ở đây đọc mấy byte đầu để biết tệp THẬT SỰ là gì, rồi đối chiếu với đuôi tệp.
//
// PHẠM VI — nói rõ để không ai tưởng là đã đủ:
//   LÀM   nhận dạng kiểu thật, phát hiện đuôi tệp nói dối, PDF hỏng, PDF đặt mật
//         khẩu, PDF mang mã tự chạy, và tệp nén phồng bất thường.
//   CHƯA  quét mã độc bằng bộ dò chữ ký (ClamAV hoặc tương đương). Việc đó cần
//         một dịch vụ riêng và cơ sở dữ liệu mẫu cập nhật hằng ngày; giả vờ làm
//         bằng vài biểu thức chính quy còn tệ hơn là không làm, vì nó tạo cảm
//         giác an toàn sai.
import { createHash } from "node:crypto";

/** Kiểu tệp nhận ra từ mấy byte đầu. */
const CHU_KY = [
  { kieu: "pdf", mime: "application/pdf", bat: b => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { kieu: "png", mime: "image/png", bat: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { kieu: "jpg", mime: "image/jpeg", bat: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  // .docx là ZIP; phân biệt với ZIP thường ở bước sau bằng cách tìm word/document.xml
  { kieu: "zip", mime: "application/zip", bat: b => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5 || b[2] === 7) },
  // .doc đời cũ là tệp OLE Compound File
  { kieu: "doc", mime: "application/msword", bat: b => b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
];

/** Đuôi tệp nào chấp nhận kiểu thật nào. */
const HOP_LE = {
  ".pdf": ["pdf"],
  ".png": ["png"],
  ".jpg": ["jpg"],
  ".jpeg": ["jpg"],
  ".docx": ["zip"],
  ".doc": ["doc", "zip"], // Word đời mới hay lưu .docx nhưng người dùng đổi tên thành .doc
};

const TEN_KIEU = { pdf: "PDF", png: "ảnh PNG", jpg: "ảnh JPEG", zip: "tệp nén ZIP/DOCX", doc: "Word đời cũ (.doc)" };

export function nhanDangKieuThat(buf) {
  if (!buf || buf.length < 8) return null;
  return CHU_KY.find(c => c.bat(buf)) || null;
}

const duoiCua = ten => {
  const m = /\.[a-z0-9]+$/i.exec(String(ten || "").trim());
  return m ? m[0].toLowerCase() : "";
};

/**
 * PDF có đặt mật khẩu mở không.
 *
 * Tìm khoá /Encrypt trong phần đuôi tệp (trailer). PDF mã hoá vẫn mở được bằng
 * Acrobat nếu biết mật khẩu, nhưng hệ thống thì KHÔNG dựng ảnh và KHÔNG OCR được
 * — nên phải báo ngay lúc tải lên. Không báo thì người dùng bấm OCR, chờ, rồi
 * nhận một lỗi khó hiểu và không biết phải làm gì.
 */
function pdfCoMatKhau(buf) {
  const duoi = buf.subarray(Math.max(0, buf.length - 4096)).toString("latin1");
  return /\/Encrypt\b/.test(duoi) || /\/Encrypt\b/.test(buf.subarray(0, 2048).toString("latin1"));
}

/**
 * PDF có mang mã tự chạy hoặc tệp nhúng không.
 *
 * Chia làm HAI mức, và ranh giới này đặt theo SỐ ĐO chứ không theo cảm tính. Quét
 * 70 công văn thật trong data/OCR:
 *
 *   /EmbeddedFile   2 tệp — thông tư đính kèm biểu mẫu. Hoàn toàn bình thường.
 *   /JavaScript     1 tệp — Adobe tự thêm cho biểu mẫu điền được.
 *   /Launch         0 tệp
 *
 * Bản đầu tôi cách ly cả ba, và nó chặn nhầm 3 trên 70 công văn hợp lệ — tỉ lệ đủ
 * để văn thư mất lòng tin vào cảnh báo rồi bỏ qua tất, kể cả cái đúng.
 *
 * Nên: chỉ /Launch mới cách ly, vì nó mở chương trình khác trên máy người đọc và
 * không có lý do chính đáng nào trong một công văn. Hai thứ kia chỉ ghi cảnh báo.
 */
function pdfCoMaTuChay(buf) {
  const chuoi = buf.toString("latin1");
  const cachLy = [];
  const canhBao = [];
  if (/\/Launch\b/.test(chuoi)) cachLy.push("lệnh mở chương trình khác (/Launch)");
  if (/\/JavaScript\b/.test(chuoi) || /\/JS\s*[(<]/.test(chuoi)) canhBao.push("mã JavaScript nhúng");
  if (/\/EmbeddedFile\b/.test(chuoi)) canhBao.push("tệp đính kèm bên trong PDF");
  return { cachLy, canhBao };
}

/** PDF phải có đủ đầu %PDF- và đuôi %%EOF; thiếu là tệp cụt hoặc hỏng. */
function pdfCut(buf) {
  return !/%%EOF/.test(buf.subarray(Math.max(0, buf.length - 2048)).toString("latin1"));
}

// Tỉ lệ phồng tối đa của tệp nén. Văn bản nén rất tốt nên tỉ lệ 50-100 lần là bình
// thường với .docx toàn chữ; ngưỡng đặt cao hơn hẳn mức đó để chỉ bắt loại cố tình
// dựng ra cho phình bộ nhớ khi giải nén.
const TI_LE_PHONG_TOI_DA = 400;

/**
 * Đọc kích thước sau giải nén khai trong mục lục ZIP.
 *
 * Chỉ ĐỌC SỐ KHAI, không giải nén — mục đích là chặn trước khi tốn bộ nhớ. Số khai
 * có thể nói dối, nhưng tệp nén phồng thì chính chỗ khai ấy đã lộ ra rồi.
 */
function zipPhongBatThuong(buf) {
  let cuoi = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { cuoi = i; break; }
  }
  if (cuoi < 0) return null;
  let vt = buf.readUInt32LE(cuoi + 16);
  const soMuc = buf.readUInt16LE(cuoi + 10);
  let tongGiaiNen = 0;
  let coDocumentXml = false;
  for (let i = 0; i < soMuc && vt + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(vt) !== 0x02014b50) break;
    tongGiaiNen += buf.readUInt32LE(vt + 24);
    const daiTen = buf.readUInt16LE(vt + 28);
    const ten = buf.subarray(vt + 46, vt + 46 + daiTen).toString("latin1");
    if (ten === "word/document.xml") coDocumentXml = true;
    vt += 46 + daiTen + buf.readUInt16LE(vt + 30) + buf.readUInt16LE(vt + 32);
  }
  return { tongGiaiNen, coDocumentXml, tiLe: buf.length ? tongGiaiNen / buf.length : 0 };
}

export const KET_LUAN = {
  SACH: "SACH",           // dùng được bình thường
  NGHI_NGO: "NGHI_NGO",   // lưu nhưng cách ly, không cho mở thẳng
  TU_CHOI: "TU_CHOI",     // không nhận
};

/**
 * Kiểm một tệp tải lên.
 *
 * Trả về { ketLuan, kieuThat, mime, lyDo, canhBao[] }. TU_CHOI dành cho những thứ
 * chắc chắn sai (đuôi tệp nói dối, PDF cụt); NGHI_NGO dành cho thứ đáng ngờ nhưng
 * vẫn có thể là tệp thật (PDF mang mã tự chạy) — vẫn lưu để không mất bản gốc,
 * nhưng không cho mở thẳng.
 */
export function kiemTepTaiLen(buf, tenTep) {
  const canhBao = [];
  const duoi = duoiCua(tenTep);
  const that = nhanDangKieuThat(buf);

  if (!that) {
    return {
      ketLuan: KET_LUAN.TU_CHOI,
      kieuThat: null, mime: null, canhBao,
      lyDo: "Không nhận ra định dạng tệp. Hệ thống chỉ nhận PDF, DOCX, JPG và PNG.",
    };
  }

  const chapNhan = HOP_LE[duoi];
  if (!chapNhan) {
    return {
      ketLuan: KET_LUAN.TU_CHOI, kieuThat: that.kieu, mime: that.mime, canhBao,
      lyDo: `Đuôi tệp "${duoi || "(không có)"}" không được hỗ trợ.`,
    };
  }
  if (!chapNhan.includes(that.kieu)) {
    // Đây là ca đáng chặn nhất: tệp mang một thứ nhưng đội tên một thứ khác.
    return {
      ketLuan: KET_LUAN.TU_CHOI, kieuThat: that.kieu, mime: that.mime, canhBao,
      lyDo: `Tệp đặt tên "${duoi}" nhưng nội dung thật là ${TEN_KIEU[that.kieu] || that.kieu}. Không nhận tệp sai định dạng.`,
    };
  }

  if (that.kieu === "pdf") {
    if (pdfCut(buf)) {
      return {
        ketLuan: KET_LUAN.TU_CHOI, kieuThat: "pdf", mime: that.mime, canhBao,
        lyDo: "Tệp PDF bị cụt hoặc hỏng (thiếu dấu kết thúc %%EOF). Hãy tải lại bản đầy đủ.",
      };
    }
    if (pdfCoMatKhau(buf)) {
      canhBao.push("PDF có đặt mật khẩu — hệ thống không dựng ảnh và không OCR được nội dung");
    }
    const { cachLy, canhBao: canhBaoPdf } = pdfCoMaTuChay(buf);
    canhBao.push(...canhBaoPdf);
    if (cachLy.length) {
      return {
        ketLuan: KET_LUAN.NGHI_NGO, kieuThat: "pdf", mime: that.mime,
        canhBao: [...canhBao, ...cachLy],
        lyDo: `PDF chứa ${cachLy.join(", ")}. Công văn hành chính không có lý do chính đáng nào cần tới thứ này — tệp được lưu nhưng tạm cách ly.`,
      };
    }
  }

  if (that.kieu === "zip") {
    const zip = zipPhongBatThuong(buf);
    if (!zip) {
      return {
        ketLuan: KET_LUAN.TU_CHOI, kieuThat: "zip", mime: that.mime, canhBao,
        lyDo: "Tệp DOCX hỏng — không đọc được mục lục bên trong.",
      };
    }
    if (duoi === ".docx" && !zip.coDocumentXml) {
      return {
        ketLuan: KET_LUAN.TU_CHOI, kieuThat: "zip", mime: that.mime, canhBao,
        lyDo: "Tệp đặt tên .docx nhưng bên trong không phải văn bản Word.",
      };
    }
    if (zip.tiLe > TI_LE_PHONG_TOI_DA) {
      return {
        ketLuan: KET_LUAN.NGHI_NGO, kieuThat: "zip", mime: that.mime, canhBao,
        lyDo: `Tệp nén phồng bất thường: ${Math.round(zip.tiLe)} lần sau giải nén (${Math.round(zip.tongGiaiNen / 1024 / 1024)} MB). Tạm cách ly.`,
      };
    }
  }

  return { ketLuan: KET_LUAN.SACH, kieuThat: that.kieu, mime: that.mime, lyDo: "", canhBao };
}

export const bamTep = buf => createHash("sha256").update(buf).digest("hex");
