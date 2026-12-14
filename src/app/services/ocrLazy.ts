// Cổng nạp trễ cho bộ OCR.
//
// tesseract.js + pdfjs-dist nặng khoảng 1,5 MB. Nếu import tĩnh, mọi người dùng —
// kể cả Lãnh đạo chỉ vào ký duyệt — đều phải tải chỗ mã đó ngay lần mở đầu tiên.
// Ở đây chỉ khai báo kiểu (biến mất khi biên dịch) và nạp mã thật bằng import động
// đúng lúc người dùng bấm quét, nên gói tải lần đầu nhẹ hơn hẳn.
import type { OcrOutcome, OcrProgress, ServerOcrInfo } from "./ocrTypes";
import type { KetQuaNhanDang, LoaiTaiLieu } from "./nhanDangTaiLieu";

/**
 * Chế độ OCR demo CHỈ tồn tại ở máy phát triển.
 *
 * Hằng này phải là biểu thức mà Vite tính được LÚC ĐÓNG GÓI: `import.meta.env.DEV`
 * bị thay bằng `false`, nên mọi nhánh `if (OCR_DEMO_BAT)` thành mã chết và bộ rút
 * gọn bỏ luôn cả lệnh `import("./ocrDemo")` nằm bên trong.
 *
 * PHẢI nhập ĐỘNG bên trong nhánh, không được nhập tĩnh ở đầu tệp. Nhập tĩnh thì
 * công văn dựng sẵn vẫn nằm trong gói phát hành dù không có đường nào chạy tới —
 * đo được: gói dựng ra vẫn chứa chuỗi "CHẾ ĐỘ DEMO".
 */
export const OCR_DEMO_BAT = import.meta.env.DEV && import.meta.env.VITE_OCR_DEMO === "true";

export type { OcrOutcome, OcrProgress, ServerOcrInfo, KetQuaNhanDang, LoaiTaiLieu };

/** Quét OCR ngay trên trình duyệt (tesseract.js). */
export async function runOcrOnFile(
  file: File,
  onProgress?: (p: OcrProgress) => void,
  language = "vie",
): Promise<OcrOutcome> {
  // Chế độ demo chặn ở đây, TRƯỚC khi nạp tesseract/pdfjs: mục đích của nó là chạy
  // được luồng nghiệp vụ trên máy nhẹ, mà nạp 1,5 MB mã nhận dạng rồi không dùng
  // thì mất đúng cái lợi ấy.
  if (OCR_DEMO_BAT) {
    const { chayOcrDemo } = await import("./ocrDemo");
    return chayOcrDemo(file, onProgress);
  }
  const { runOcrOnFile: run } = await import("./ocrService");
  return run(file, onProgress, language);
}

/** Mở tệp PDF để dựng ảnh từng trang một (pdfjs-dist), không dựng sẵn cả tệp. */
export async function moTaiLieuPdf(file: File) {
  const { moTaiLieuPdf: mo } = await import("./ocrService");
  return mo(file);
}

/** Soi tệp trước khi xử lý để biết nó đi vào luồng nào (đọc thẳng hay OCR). */
export async function nhanDangTaiLieu(file: File): Promise<KetQuaNhanDang> {
  const { nhanDangTaiLieu: nhan } = await import("./nhanDangTaiLieu");
  return nhan(file);
}

/** Lấy nội dung .docx thẳng từ tệp, không qua OCR. */
export async function docVanBanWord(file: File) {
  const { docVanBanWord: doc } = await import("./vanBanWord");
  return doc(file);
}

/** Hỏi máy chủ OCR (PaddleOCR + VietOCR) còn sống không. */
export async function checkServerOcr(): Promise<ServerOcrInfo> {
  // Ở chế độ demo không hỏi máy chủ OCR: nó cố tình không chạy, và một dòng
  // "Chưa chạy" màu xám sẽ khiến người xem thử tưởng hệ thống đang hỏng.
  if (OCR_DEMO_BAT) return { available: true, detector: "DEMO", recognizer: "DEMO" };
  const { checkServerOcr: check } = await import("./serverOcrService");
  return check();
}

/** Quét OCR bằng máy chủ PaddleOCR + VietOCR. */
export async function runServerOcr(
  file: File,
  onProgress?: (p: OcrProgress) => void,
  signal?: AbortSignal,
): Promise<OcrOutcome> {
  if (OCR_DEMO_BAT) {
    const { chayOcrDemo } = await import("./ocrDemo");
    return chayOcrDemo(file, onProgress);
  }
  const { runServerOcr: run } = await import("./serverOcrService");
  return run(file, onProgress, signal);
}
