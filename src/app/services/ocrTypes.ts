// Chỉ chứa kiểu dữ liệu dùng chung của các dịch vụ OCR.
// Tách riêng để giao diện khai báo kiểu mà không kéo theo tesseract.js/pdfjs-dist
// vào gói tải lần đầu — phần mã thật được nạp trễ qua ./ocrLazy.
import type { OcrExtractedFields } from "./ocrFieldExtractor";

export interface OcrProgress {
  /** Nhãn giai đoạn hiển thị cho người dùng */
  label: string;
  /** 0..100 */
  percent: number;
}

/**
 * Khối thể thức công văn do máy chủ OCR phân vùng theo TOẠ ĐỘ khung chữ.
 *
 * Đây là cách duy nhất bền được: dò bố cục bằng các chuỗi mốc ("CỘNG HÒA...",
 * "Số:") sập ngay khi OCR đọc trượt mấy chữ đó, mà chuyện đó xảy ra thường
 * xuyên trên ảnh chụp. Toạ độ thì không biết đọc sai là gì.
 */
export interface OcrLayoutBlock {
  role:
    | "coQuanChuQuan" | "coQuanBanHanh" | "quocHieu" | "tieuNgu" | "soKyHieu"
    | "trichYeu" | "diaDanhNgayThang" | "kinhGui" | "noiDung" | "noiNhan"
    | "chucVuKy" | "hoTenKy" | "khac";
  column: "trai" | "phai" | "toanTrang";
  /** [x0, y0, x1, y1] chuẩn hoá 0..1 theo vùng chữ của trang */
  bbox: [number, number, number, number];
  conf: number | null;
  text: string;
  lines: { text: string; conf: number | null; bbox: [number, number, number, number] }[];
}

export interface OcrLayout {
  schema: number;
  pageWidth: number;
  pageHeight: number;
  lineHeight: number;
  skewDegrees: number;
  /** Máy chủ tự khẳng định đã dựng đủ hai cột thể thức hay chưa */
  complete: boolean;
  reason: string;
  blocks: OcrLayoutBlock[];
}

/**
 * Kết quả riêng của TỪNG TRANG — để đổi thứ tự trang sau khi nhận dạng mà không
 * phải chạy lại: ghép lại chữ, bố cục và trường nghiệp vụ theo thứ tự mới là xong.
 */
export interface KetQuaTrangOcr {
  text: string;
  /** Độ tin cậy trang này, 0..100; trang đọc thẳng lớp chữ là 100 */
  confidence?: number;
  layout?: OcrLayout;
  /** Trang lấy chữ thẳng từ lớp văn bản, không qua nhận dạng */
  docThang?: boolean;
}

/**
 * Một dòng chữ trên ảnh TRANG ĐẦU, toạ độ 0..1 theo ảnh — để tô chữ sai ngay trên
 * ảnh như Adobe Scan. `tu` có khi bộ nhận dạng trả toạ độ từng từ (Tesseract); máy
 * chủ chỉ trả khung dòng, khi đó vị trí từ được ước theo số ký tự.
 */
export interface DongTrenAnh {
  text: string;
  bbox: [number, number, number, number];
  tu?: { batDau: number; ketThuc: number; bbox: [number, number, number, number]; conf: number | null }[];
}

export interface OcrOutcome {
  text: string;
  /** Độ tin cậy trung bình do bộ nhận dạng trả về, 0..100 */
  confidence: number;
  fields: OcrExtractedFields;
  engine: string;
  /** Số trang đã nhận dạng — luôn bằng số trang của tệp, hệ thống không bỏ trang nào */
  pageCount: number;
  /** Tổng số trang trong tệp PDF */
  pageCountTotal: number;
  /**
   * Số trang lấy chữ THẲNG từ lớp văn bản của PDF, không qua nhận dạng.
   *
   * Cần cho màn đối soát: chữ đọc thẳng đúng từng ký tự nên không phải soi lại, còn
   * chữ do OCR đoán ra thì phải. Gộp chung một con số "độ tin cậy" là xoá mất khác
   * biệt ấy — 100% của trang đọc thẳng và 100% của OCR không cùng nghĩa.
   */
  soTrangDocThang?: number;
  durationMs: number;
  /** Có khi dùng OCR máy chủ và phân vùng thành công; đường Tesseract không có */
  layout?: OcrLayout;
  /** Kết quả từng trang (đường máy chủ). Không có thì đổi thứ tự trang phải chạy lại OCR. */
  trang?: KetQuaTrangOcr[];
  /** Dòng chữ kèm toạ độ trên trang đầu (đường Tesseract) — cho màn soát chính tả */
  dongTrangDau?: DongTrenAnh[];
}

export interface ServerOcrInfo {
  available: boolean;
  detector?: string;
  recognizer?: string;
}
