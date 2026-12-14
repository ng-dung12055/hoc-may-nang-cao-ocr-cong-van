// Đọc thẳng lớp chữ có sẵn trong PDF, thay vì dựng ảnh rồi OCR.
//
// PDF sinh từ Word rồi ký số (nhóm ELECTRONIC_SIGNED) mang sẵn đúng ký tự tác giả
// đã gõ. Đem đi OCR là tự chuốc sai số vào một thứ vốn đã chính xác tuyệt đối, lại
// tốn 30-80 giây CPU máy chủ cho mỗi trang.
//
// NHƯNG KHÔNG ĐƯỢC TIN LỚP CHỮ MỘT CÁCH MÙ QUÁNG. Đo trên 16 cặp PDF ↔ bản gõ tay
// trong data/OCR: 5 tệp có lớp chữ, và 3 trong 5 tệp ấy chứa lớp chữ RÁC do chính
// máy quét OCR sẵn rồi nhét vào tệp. Lấy thẳng thì CER trung bình 31,61% — tệ hơn
// ba lần so với 9,06% của đường OCR hiện nay.
//
//     Thông tư 10:  NGAIIEAIYG NEA NT'dC     đáng ra là "NGÂN HÀNG NHÀ NƯỚC"
//     Thông tư 15:  NGAN HANG NHA NILJoC     mất sạch dấu
//     QĐ-TTg 20:    CỘNG HÒA XÃ HỘI CHỦ...   chữ gốc thật
//
// May là hai loại tách nhau rất sạch, xem `dungDuocKhong` bên dưới.
//
// Tệp này CỐ Ý không nhập pdfjs: phần quyết định có tin lớp chữ hay không là phần
// đáng kiểm thử nhất, mà kéo theo pdfjs thì không chạy được bằng Node trần. Việc
// móc chữ ra khỏi trang PDF nằm ở ocrService.ts, nơi vốn đã có pdfjs.

/** Một dòng chữ lấy từ lớp chữ, toạ độ tính theo điểm ảnh của trang ở scale 1. */
export interface DongLopChu {
  text: string;
  bbox: [number, number, number, number];
}

export interface LopChuTrang {
  dong: DongLopChu[];
  chu: string;
  rongTrang: number;
  caoTrang: number;
}

/** Nguyên âm và phụ âm mang dấu riêng của chữ quốc ngữ. */
const CHU_CO_DAU = new Set(
  "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ",
);

/** Tỉ lệ chữ cái mang dấu, 0..1. */
export function matDoDau(s: string): number {
  const chuCai = [...s.toLowerCase()].filter(c => /\p{L}/u.test(c));
  if (!chuCai.length) return 0;
  return chuCai.filter(c => CHU_CO_DAU.has(c)).length / chuCai.length;
}

// Ba ngưỡng của cổng chặn, đặt theo số đo chứ không theo cảm tính.
//
// MAT_DO_DAU_TOI_THIEU: đo được chữ gốc nằm trong khoảng 26,5-30,6%, còn lớp chữ
// rác 0,0-0,7%. Giữa hai cụm là một khoảng trống 25 điểm phần trăm không có gì.
// Đặt 8% nên lệch cỡ nào cũng không chạm mép.
const MAT_DO_DAU_TOI_THIEU = 0.08;

// KY_TU_TOI_THIEU: con dấu chữ ký số cũng là lớp chữ, cũng đủ dấu tiếng Việt, nên
// một mình mật độ dấu KHÔNG chặn nổi nó. Công văn mẫu 6696/VPCP-CN có đúng 148 ký
// tự lớp chữ và toàn bộ là con dấu; nếu tin thì nhận về mỗi dòng "Thời gian ký".
const KY_TU_TOI_THIEU = 400;

// TI_LE_PHU_DOC_TOI_THIEU: chốt chắc nhất. Con dấu nằm gọn một góc, còn chữ của
// một trang công văn thật thì trải dọc gần hết trang. Bản quét kèm dấu vì thế
// trượt ở đây kể cả khi con dấu dài bất thường.
const TI_LE_PHU_DOC_TOI_THIEU = 0.4;

export interface KetQuaCong {
  dungDuoc: boolean;
  lyDo: string;
  matDoDau: number;
  soKyTu: number;
  tiLePhuDoc: number;
}

/**
 * Lớp chữ này dùng thẳng được hay phải OCR?
 *
 * Trả về cả số đo chứ không chỉ có/không, để khi một tệp bị đẩy sang đường OCR còn
 * biết nó trượt ở ngưỡng nào. Ba ngưỡng phải qua HẾT: sai một cái là rơi về OCR,
 * vì OCR sai vài phần trăm còn hơn lấy nhầm lớp chữ rác sai một phần ba.
 */
export function dungDuocKhong(lop: LopChuTrang): KetQuaCong {
  const soKyTu = lop.chu.replace(/\s+/g, " ").trim().length;
  const mat = matDoDau(lop.chu);

  let tiLePhuDoc = 0;
  if (lop.dong.length && lop.caoTrang > 0) {
    const tren = Math.min(...lop.dong.map(d => d.bbox[1]));
    const duoi = Math.max(...lop.dong.map(d => d.bbox[3]));
    tiLePhuDoc = (duoi - tren) / lop.caoTrang;
  }

  const so = { matDoDau: mat, soKyTu, tiLePhuDoc };
  if (soKyTu < KY_TU_TOI_THIEU) {
    return { dungDuoc: false, lyDo: `lớp chữ chỉ ${soKyTu} ký tự, nhiều khả năng chỉ là con dấu chữ ký số`, ...so };
  }
  if (mat < MAT_DO_DAU_TOI_THIEU) {
    return { dungDuoc: false, lyDo: `mật độ dấu tiếng Việt ${(mat * 100).toFixed(1)}% — lớp chữ do máy quét OCR sẵn, không phải chữ gốc`, ...so };
  }
  if (tiLePhuDoc < TI_LE_PHU_DOC_TOI_THIEU) {
    return { dungDuoc: false, lyDo: `chữ chỉ phủ ${(tiLePhuDoc * 100).toFixed(0)}% chiều dọc trang`, ...so };
  }
  return { dungDuoc: true, lyDo: "lớp chữ gốc", ...so };
}

/** Một mảnh chữ do PDF vẽ ra — thường là một phần của từ, không phải cả dòng. */
export interface ManhChu {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// Khoảng hở giữa hai mảnh, tính theo bội số chiều cao chữ.
//   dưới KHE_CHEN_CACH  : cùng một từ, nối thẳng
//   tới KHE_TACH_KHOI   : cùng một dòng, ngăn bằng dấu cách
//   trên KHE_TACH_KHOI  : hai khối riêng, dù nằm ngang nhau
//
// Hai mốc này đo trên 4 công văn born-digital trong data/OCR chứ không đoán, vì đặt
// hụt là hỏng chữ ngay: để 0,25 thì "THỦ TƯỚNG" ra "THỦTƯỚNG".
//
//   khe trong cùng một từ    0,00 - 0,05    "20" + "/2026/"
//   (không có khe nào ở đây) 0,05 - 0,15
//   dấu cách thật            0,15 - 1,56    "THỦ" + "TƯỚNG", ", ngày" + "tháng"
//   (không có khe nào ở đây) 1,56 - 2,24
//   ranh giới hai cột        2,24 trở lên   "PHỦ" + "CỘNG"
//
// Mỗi mốc đặt vào GIỮA khoảng trống, để lệch cỡ nào cũng còn biên an toàn hai phía.
//
// Chỗ dễ đặt hụt nhất là mốc trên: "Hà Nội, ngày ... tháng ... năm" chừa sẵn chỗ
// trống để điền tay, khe rộng tới 1,56 lần chiều cao chữ mà vẫn phải nằm CÙNG một
// khối địa danh ngày tháng.
const KHE_CHEN_CACH = 0.1;
const KHE_TACH_KHOI = 1.9;

/** Gom mảnh chữ cùng hàng thành dòng, và tách ra khi khoảng hở đủ rộng. */
export function gomThanhDong(manh: readonly ManhChu[]): DongLopChu[] {
  if (!manh.length) return [];
  const caoTB = manh.reduce((t, m) => t + (m.y1 - m.y0), 0) / manh.length;
  const nguongCungHang = Math.max(caoTB * 0.6, 1);

  const conLai = [...manh].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const hang: (typeof conLai)[] = [];
  for (const m of conLai) {
    const cuoi = hang.at(-1);
    const tamCuoi = cuoi ? cuoi.reduce((t, x) => t + (x.y0 + x.y1) / 2, 0) / cuoi.length : 0;
    if (cuoi && Math.abs((m.y0 + m.y1) / 2 - tamCuoi) <= nguongCungHang) cuoi.push(m);
    else hang.push([m]);
  }

  const ra: DongLopChu[] = [];
  for (const h of hang) {
    // Cùng hàng nhưng cách nhau một khoảng rộng thì đó là HAI KHỐI khác nhau, không
    // phải một dòng. Thể thức công văn đặt "VĂN PHÒNG CHÍNH PHỦ" và "CỘNG HOÀ XÃ
    // HỘI..." ngang nhau ở đầu trang, rồi "Số: ..." ngang với "Hà Nội, ngày...".
    // Gộp chúng lại là xoá mất ranh giới hai cột, mà phân vùng thể thức thì sống
    // bằng đúng ranh giới ấy — gộp xong máy chủ báo "không nhận ra dải thân bài".
    //
    // Bộ dò của OCR vốn cũng trả về hai khung riêng cho hai cột, nên tách ở đây là
    // để lớp chữ có cùng hình dáng dữ liệu với đường ảnh.
    const theoX = [...h].sort((a, b) => a.x0 - b.x0);
    let cum: ManhChu[] = [];
    const xong = () => {
      if (!cum.length) return;
      let text = "";
      let truoc: ManhChu | null = null;
      for (const m of cum) {
        // Một từ thường bị PDF vẽ thành nhiều mảnh liền nhau; chèn dấu cách vào
        // giữa mọi mảnh thì "Chính phủ" thành "C h í n h p h ủ".
        if (truoc && m.x0 - truoc.x1 > caoTB * KHE_CHEN_CACH) text += " ";
        text += m.text;
        truoc = m;
      }
      const goc = cum;
      cum = [];
      const sach = text.replace(/\s+/g, " ").trim();
      if (!sach) return;
      ra.push({
        text: sach,
        bbox: [
          Math.min(...goc.map(m => m.x0)), Math.min(...goc.map(m => m.y0)),
          Math.max(...goc.map(m => m.x1)), Math.max(...goc.map(m => m.y1)),
        ],
      });
    };
    for (const m of theoX) {
      const truoc = cum.at(-1);
      if (truoc && m.x0 - truoc.x1 > caoTB * KHE_TACH_KHOI) xong();
      cum.push(m);
    }
    xong();
  }
  return ra;
}

/** Dựng kết quả từ các mảnh chữ đã quy về hệ toạ độ ảnh trang. */
export function lopChuTuManh(manh: readonly ManhChu[], rongTrang: number, caoTrang: number): LopChuTrang {
  const dong = gomThanhDong(manh);
  return {
    dong,
    chu: dong.map(d => d.text).join("\n"),
    rongTrang: Math.round(rongTrang),
    caoTrang: Math.round(caoTrang),
  };
}
