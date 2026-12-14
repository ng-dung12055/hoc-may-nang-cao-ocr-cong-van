// Bản RỖNG của chế độ OCR demo, dùng thay ocrDemo.ts khi ĐÓNG GÓI PHÁT HÀNH.
//
// vite.config.ts trỏ ./ocrDemo sang tệp này ở chế độ build, nên công văn dựng sẵn
// KHÔNG có mặt trong gói phát hành — không phải "có mà không chạy tới", mà là
// không tồn tại.
//
// Vì sao phải tới mức đó: ocrLazy.ts đã gài `import.meta.env.DEV` nên nhánh demo là
// mã chết trong bản dựng, nhưng Rollup vẫn phát ra chunk cho lệnh import() động —
// đo được, gói dựng ra vẫn có tệp ocrDemo-*.js chứa nguyên văn công văn bịa. Một
// tệp như vậy nằm trong bản phát hành của cơ quan nhà nước không có lý do gì tồn
// tại, dù không ai gọi tới.
//
// Hàm ở đây NÉM LỖI thay vì trả về gì đó: nếu có đường nào thật sự gọi tới thì phải
// hỏng ngay và hỏng to, chứ không được lặng lẽ đưa ra nội dung dựng sẵn.
import type { OcrOutcome } from "./ocrTypes";

export const OCR_DEMO_BAT = false;

export const NHAN_ENGINE_DEMO = "";

export function chayOcrDemo(): Promise<OcrOutcome> {
  throw new Error("Chế độ OCR demo không tồn tại trong bản phát hành — đây là lỗi cấu hình.");
}
