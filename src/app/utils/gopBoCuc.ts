// Gộp bố cục thể thức của nhiều trang thành một văn bản.
//
// Để riêng ở utils và không phụ thuộc gì nặng: serverOcrService kéo theo tesseract.js
// và pdfjs-dist (hai thư viện chỉ chạy được trong trình duyệt), nên logic nằm trong
// đó thì không đóng gói ra để kiểm thử được.

import type { OcrLayout, OcrLayoutBlock } from "../services/ocrTypes";
import { gomDoanVan } from "./congVanLayout";

/** Ô chỉ có một lần trên toàn văn bản, lấy từ trang dựng đủ thể thức. */
const O_MOT_LAN = new Set(["quocHieu", "tieuNgu", "coQuanChuQuan", "coQuanBanHanh",
  "soKyHieu", "diaDanhNgayThang", "trichYeu", "kinhGui"]);
/** Chân văn bản: nơi nhận và khối ký. */
const O_CUOI = new Set(["noiNhan", "chucVuKy", "hoTenKy"]);

/**
 * Biến một khối bất kỳ của trang sau thành các khối THÂN BÀI, gom dòng thành đoạn
 * bằng đúng luật của bộ dò văn bản phẳng (dấu câu kết đoạn, chữ hoa mở đoạn).
 *
 * Không bỏ khối "khac": máy chủ phân vùng theo hình học của MỘT trang, nên với trang
 * không có thể thức đầu (trang 2 trở đi, phụ lục, mẫu kèm) nó hay xếp nội dung vào
 * "khac" hoặc "noiNhan" — bỏ những khối ấy là mất chữ trên màn hình đối soát, và
 * lấy "noiNhan" của trang phụ lục làm nơi nhận của cả công văn là bày sai chỗ.
 */
function thanhThanBai(b: OcrLayoutBlock): OcrLayoutBlock[] {
  if (b.role === "noiDung") return [b];
  const dong = b.lines.map(l => l.text.trim()).filter(Boolean);
  const doan = dong.length > 0 ? gomDoanVan(dong) : [b.text.trim()].filter(Boolean);
  return doan.map(text => ({ ...b, role: "noiDung", text, lines: [{ text, conf: b.conf, bbox: b.bbox }] }));
}

/**
 * Gộp bố cục của MỌI trang thành một, thay vì chỉ lấy trang đầu.
 *
 * LỖI ĐÃ GẶP: trước đây chỗ này là `layouts.find(l => l?.complete)` — lấy trang
 * ĐẦU TIÊN dựng đủ thể thức rồi bỏ hết phần còn lại. Mà giao diện lại ưu tiên bố
 * cục khối hơn văn bản thuần, nên với công văn PDF nhiều trang, người dùng chỉ
 * nhìn thấy nội dung MỘT TRANG. Toàn văn vẫn được lưu đủ vào hồ sơ, chỉ màn hình
 * đối soát là thiếu — nên nhìn qua rất dễ tưởng OCR đọc sót.
 *
 * LỖI THỨ HAI, gặp với ảnh chụp hai trang (công văn kèm mẫu ở trang 2): bản gộp
 * trước chỉ nối khối "noiDung" của trang sau và lấy nơi nhận từ trang CUỐI có nó.
 * Trang mẫu không có thể thức nên máy chủ xếp cả trang vào "khac"/"noiNhan": phần
 * "khac" biến mất, phần "noiNhan" thành nơi nhận của công văn, còn chữ ký thật ở
 * trang 1 đứng cạnh nơi nhận của trang 2 — "nội dung hai trang không nối với nhau".
 *
 * Cách gộp bám thể thức Nghị định 30 và đọc theo trình tự trang: ô đầu văn bản lấy
 * từ trang dựng đủ thể thức; khối ký lấy từ TRANG CUỐI CÙNG CÓ CHỮ KÝ (chức vụ hay
 * họ tên người ký), vì đó mới là chân của văn bản; mọi thứ còn lại — thân bài, phần
 * máy chủ không xếp được, và cả nơi nhận/khối ký của những trang không phải trang
 * ký — nối vào thân bài theo đúng thứ tự trang. Trang phụ lục đứng sau trang ký thì
 * chữ của nó vẫn ở thân bài, trước khối ký khi hiển thị: chưa đúng vị trí, nhưng đủ
 * chữ và đúng thứ tự trong nhau — còn hơn mất.
 */
export function gopBoCucNhieuTrang(layouts: (OcrLayout | undefined)[]): OcrLayout | undefined {
  const co = layouts.filter((l): l is OcrLayout => !!l);
  const dau = co.find(l => l.complete);
  if (!dau) return undefined;
  if (co.length === 1) return dau;

  const trangKy = [...co].reverse()
    .find(l => l.blocks.some(b => b.role === "chucVuKy" || b.role === "hoTenKy")) ?? null;

  const khoi: OcrLayoutBlock[] = [
    ...dau.blocks.filter(b => O_MOT_LAN.has(b.role)),
    ...co.flatMap(l => l.blocks
      .filter(b => !(l === dau && O_MOT_LAN.has(b.role)) && !(l === trangKy && O_CUOI.has(b.role)))
      .flatMap(thanhThanBai)),
    ...(trangKy ? trangKy.blocks.filter(b => O_CUOI.has(b.role)) : []),
  ];
  return { ...dau, blocks: khoi };
}
