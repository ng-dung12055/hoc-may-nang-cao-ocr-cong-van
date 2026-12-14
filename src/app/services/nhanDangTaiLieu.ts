// Nhận dạng tài liệu TRƯỚC khi xử lý, để văn thư biết công văn sẽ đi vào luồng nào
// và vì sao.
//
// Không có bước này thì mọi tệp trông như nhau ở màn tiếp nhận: bấm "Bắt đầu OCR"
// rồi chờ, và không biết hệ thống sắp đọc thẳng lớp chữ hay sắp dựng ảnh ra OCR —
// hai đường cho độ chính xác và thời gian chênh nhau rất xa. Khi kết quả có chỗ
// sai, cũng không biết nên ngờ khâu nào.
//
// Đây là NHẬN DẠNG, không phải xác minh. Riêng chữ ký số: hàm này chỉ trả lời "tệp
// có chữ ký nhúng hay không", tuyệt đối không kết luận chữ ký đó hợp lệ. Muốn biết
// hợp lệ phải kiểm toàn vẹn tài liệu, chứng thư, thời hạn và chuỗi tin cậy — chưa
// làm, nên giao diện phải nói rõ là "chưa xác minh" chứ không được ngầm hiểu là đạt.
import { moTaiLieuPdf } from "./ocrService";
import { dungDuocKhong } from "./lopChuPdf";

export type LoaiTaiLieu =
  | "pdfCoLopChu"   // PDF sinh từ máy, chữ nằm sẵn trong tệp — đọc thẳng
  | "pdfQuet"       // PDF là ảnh quét — phải OCR
  | "pdfHonHop"     // vừa có trang đọc thẳng được vừa có trang phải OCR
  | "anh"           // JPG/PNG — phải OCR
  | "vanBanWord"    // DOC/DOCX
  | "khongHoTro";

export interface KetQuaNhanDang {
  loai: LoaiTaiLieu;
  /** Tên hiển thị cho người dùng */
  ten: string;
  /** Vì sao xếp vào loại này — luôn nói được, không để người dùng phải đoán */
  lyDo: string;
  soTrang: number;
  /** Số trang đã soi để phân loại; có thể nhỏ hơn soTrang với tệp dài */
  soTrangDaSoi: number;
  soTrangDocThang: number;
  soKyTuLopChu: number;
  /** Có chữ ký số nhúng trong PDF hay không. CHƯA xác minh tính hợp lệ. */
  coChuKyNhung: boolean;
  soChuKyNhung: number;
}

/**
 * Số trang soi để phân loại.
 *
 * Đây KHÔNG phải giới hạn xử lý — mọi trang vẫn được đọc hoặc OCR đầy đủ, quyết
 * định đọc thẳng hay OCR vẫn xét lại cho TỪNG trang lúc chạy. Chỗ này chỉ để đoán
 * nhanh loại tài liệu mà báo cho người dùng, nên soi cả tệp phụ lục 284 trang là
 * phí. Giao diện có ghi rõ đã soi bao nhiêu trang.
 */
const SO_TRANG_SOI = 3;

/**
 * Đếm chữ ký số nhúng bằng cách tìm khoá /ByteRange trong byte thô của PDF.
 *
 * Mỗi chữ ký PAdES bắt buộc có một /ByteRange trỏ tới vùng byte được ký, nên đếm
 * nó là cách rẻ và chắc để biết tệp CÓ chữ ký. Không dùng danh sách trường chú
 * thích của pdfjs vì trường chữ ký có thể tồn tại mà bỏ trống — đó là ô chờ ký,
 * không phải chữ ký.
 *
 * Quét byte thô nên về lý thuyết có thể trúng chuỗi "/ByteRange" nằm trong nội
 * dung tệp. Chấp nhận được: hậu quả duy nhất là giao diện hiện "có chữ ký nhúng,
 * chưa xác minh" cho một tệp không ký, mà dòng đó vốn đã không khẳng định điều gì.
 */
function demChuKyNhung(byte: Uint8Array): number {
  const MOC = "/ByteRange";
  let dem = 0;
  // So sánh trực tiếp trên byte, không dựng chuỗi cho cả tệp vài chục MB
  const moc = Array.from(MOC, c => c.charCodeAt(0));
  for (let i = 0; i + moc.length <= byte.length; i++) {
    let khop = true;
    for (let j = 0; j < moc.length; j++) {
      if (byte[i + j] !== moc[j]) { khop = false; break; }
    }
    if (khop) { dem++; i += moc.length - 1; }
  }
  return dem;
}

const laPdf = (f: File) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";
const laAnh = (f: File) => /\.(jpe?g|png)$/i.test(f.name) || /^image\/(jpeg|png)$/.test(f.type);
const laWord = (f: File) => /\.(docx?|rtf)$/i.test(f.name);

const RONG: Omit<KetQuaNhanDang, "loai" | "ten" | "lyDo"> = {
  soTrang: 0, soTrangDaSoi: 0, soTrangDocThang: 0, soKyTuLopChu: 0,
  coChuKyNhung: false, soChuKyNhung: 0,
};

/** Soi tệp và cho biết nó sẽ đi vào luồng nào. */
export async function nhanDangTaiLieu(file: File): Promise<KetQuaNhanDang> {
  if (laAnh(file)) {
    return { loai: "anh", ten: "Ảnh chụp / ảnh quét", lyDo: "Tệp ảnh nên bắt buộc phải nhận dạng bằng OCR.", ...RONG, soTrang: 1 };
  }
  if (laWord(file)) {
    return { loai: "vanBanWord", ten: "Văn bản Word", lyDo: "Nội dung lấy thẳng từ tệp, không cần OCR.", ...RONG };
  }
  if (!laPdf(file)) {
    return { loai: "khongHoTro", ten: "Định dạng không hỗ trợ", lyDo: "Chỉ nhận PDF, DOC/DOCX, JPG và PNG.", ...RONG };
  }

  const byte = new Uint8Array(await file.arrayBuffer());
  const soChuKyNhung = demChuKyNhung(byte);

  const taiLieu = await moTaiLieuPdf(file);
  const soTrang = taiLieu.tongSoTrang;
  const soTrangDaSoi = Math.min(soTrang, SO_TRANG_SOI);
  let soTrangDocThang = 0;
  let soKyTuLopChu = 0;
  let lyDoTruot = "";
  for (let i = 1; i <= soTrangDaSoi; i++) {
    const lop = await taiLieu.docLopChu(i);
    const cong = dungDuocKhong(lop);
    soKyTuLopChu += lop.chu.replace(/\s+/g, " ").trim().length;
    if (cong.dungDuoc) soTrangDocThang++;
    else if (!lyDoTruot) lyDoTruot = cong.lyDo;
  }

  const chung = { soTrang, soTrangDaSoi, soTrangDocThang, soKyTuLopChu, coChuKyNhung: soChuKyNhung > 0, soChuKyNhung };
  const pham = soTrangDaSoi < soTrang ? ` (soi ${soTrangDaSoi} trang đầu)` : "";

  if (soTrangDocThang === soTrangDaSoi) {
    return {
      loai: "pdfCoLopChu", ten: "PDF điện tử có lớp văn bản",
      lyDo: `Chữ nằm sẵn trong tệp nên đọc thẳng, chính xác từng ký tự và không tốn thời gian OCR${pham}.`,
      ...chung,
    };
  }
  if (soTrangDocThang === 0) {
    return {
      loai: "pdfQuet", ten: "Bản scan cần OCR",
      lyDo: `${lyDoTruot ? `Lớp chữ không dùng được: ${lyDoTruot}. ` : ""}Nội dung sẽ được nhận dạng bằng OCR${pham}.`,
      ...chung,
    };
  }
  return {
    loai: "pdfHonHop", ten: "PDF hỗn hợp — vừa có lớp văn bản vừa có trang scan",
    lyDo: `Mỗi trang được xét riêng: trang nào có lớp chữ gốc thì đọc thẳng, còn lại chuyển sang OCR${pham}.`,
    ...chung,
  };
}
