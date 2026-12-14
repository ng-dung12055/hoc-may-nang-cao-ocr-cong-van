// Ghép kết quả từng trang thành kết quả của cả tài liệu.
//
// Tách ra một mô-đun NHẸ (chỉ kéo theo bộ tách trường và bộ gộp bố cục) vì màn tiếp
// nhận cần gọi lại nó khi văn thư đổi thứ tự trang sau khi OCR xong — mà nhập thẳng
// serverOcrService là kéo cả pdfjs và bộ dựng ảnh trang vào gói chính.
import type { KetQuaTrangOcr, OcrLayout } from "./ocrTypes";
import { extractDocumentFields, type OcrExtractedFields } from "./ocrFieldExtractor";
import { layoutTuKhoi, truongTuKhoi } from "../utils/congVanLayout";
import { gopBoCucNhieuTrang } from "../utils/gopBoCuc";

/** Trường nghiệp vụ lấy từ khối thể thức, nếu máy chủ dựng được đủ khối. */
function truongTuKhoiOcr(danhSach: (OcrLayout | undefined)[]): Record<string, string> {
  const dayDu = danhSach.find((l) => l?.complete);
  if (!dayDu) return {};
  const boCuc = layoutTuKhoi(dayDu.blocks);
  return boCuc ? truongTuKhoi(boCuc) : {};
}

export interface KetQuaGop {
  text: string;
  layout?: OcrLayout;
  confidence: number;
  fields: OcrExtractedFields;
}

/**
 * Ghép theo ĐÚNG THỨ TỰ của mảng: đổi thứ tự mảng rồi gọi lại là có kết quả của
 * thứ tự mới. Trường nghiệp vụ bóc từ KHỐI được ưu tiên hơn trường dò theo mốc chữ:
 * khối do toạ độ quyết định nên miễn nhiễm với lỗi nhận dạng ở chính các chữ mốc.
 */
export function gopKetQuaTrang(trang: readonly KetQuaTrangOcr[]): KetQuaGop {
  const text = trang.map((t) => t.text).join("\n\n").trim();
  const layouts = trang.map((t) => t.layout);
  const coTinCay = trang.filter((t) => typeof t.confidence === "number") as { confidence: number }[];
  const confidence = coTinCay.length
    ? Math.round((coTinCay.reduce((s, t) => s + t.confidence, 0) / coTinCay.length) * 10) / 10
    : 0;
  return {
    text,
    // Chỉ nhận bố cục khi máy chủ tự khẳng định đã dựng đủ hai cột thể thức. Phân
    // vùng dở dang thì thà để giao diện dò theo mốc chữ như cũ, còn hơn vẽ ra một
    // công văn thiếu quốc hiệu hoặc lệch vai trò.
    layout: gopBoCucNhieuTrang(layouts),
    confidence,
    fields: { ...extractDocumentFields(text), ...truongTuKhoiOcr(layouts) },
  };
}

/** Đổi chỗ một phần tử trong mảng, trả về mảng mới. */
export function doiViTri<T>(mang: readonly T[], tu: number, den: number): T[] {
  const moi = [...mang];
  if (tu < 0 || tu >= moi.length || den < 0 || den >= moi.length) return moi;
  const [x] = moi.splice(tu, 1);
  moi.splice(den, 0, x);
  return moi;
}
