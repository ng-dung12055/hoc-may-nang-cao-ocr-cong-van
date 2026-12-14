// Trần cho toàn văn và bố cục OCR đi cùng hồ sơ.
//
// LỖI THẬT (19/10/2026): văn thư bấm "Ghi sổ cấp 1 & Chuyển phòng" và nhận "Payload
// Too Large" — 17 lần trong một ngày, kèm 6 lần ở bước lưu lượt OCR. Toàn văn lấy
// thẳng từ tệp (Word, lớp chữ PDF) đi nguyên khối trong JSON: một tệp mẫu "9 MB"
// toàn chữ giải nén ra hàng chục MB văn bản, cộng bản thô và bố cục từng dòng là
// vượt trần 50 MB của API. Văn bản không vào được sổ chỉ vì phần phụ quá dài.
//
// Toàn văn lưu trong hồ sơ là để TRA CỨU và XEM NHANH; bản có giá trị là TỆP GỐC,
// vẫn tải lên đầy đủ bằng đường riêng. Nên phần phụ được cắt có báo, không để nó
// chặn việc ghi sổ. Công văn thật lớn nhất đang có là 107 nghìn ký tự (41 trang),
// trần dưới đây gấp gần mười lần.

import type { OcrLayout } from "../services/ocrTypes";

/** Số ký tự toàn văn tối đa lưu cùng hồ sơ. */
export const TOAN_VAN_TOI_DA = 1_000_000;

/** Kích thước JSON tối đa của bố cục OCR (ký tự). Vượt thì bỏ bố cục, giữ chữ. */
export const BO_CUC_TOI_DA = 8_000_000;

export interface KetQuaCatToanVan {
  text: string | undefined;
  doDaiGoc: number;
  daCat: boolean;
}

/** Toàn văn trong trần thì giữ nguyên; vượt thì giữ phần đầu kèm dòng báo đã cắt. */
export function catToanVan(text: string | undefined): KetQuaCatToanVan {
  const doDaiGoc = text?.length ?? 0;
  if (!text || doDaiGoc <= TOAN_VAN_TOI_DA) return { text, doDaiGoc, daCat: false };
  return {
    text: `${text.slice(0, TOAN_VAN_TOI_DA)}\n…[đã cắt: toàn văn dài ${doDaiGoc.toLocaleString("vi-VN")} ký tự, `
      + `chỉ lưu ${TOAN_VAN_TOI_DA.toLocaleString("vi-VN")} ký tự đầu — bản đầy đủ là tệp gốc đính kèm]`,
    doDaiGoc,
    daCat: true,
  };
}

/** Bố cục trong trần thì gửi; vượt thì bỏ — màn hình dựng lại văn bản từ chữ như hồ sơ không có bố cục. */
export function boCucGuiDuoc(layout: OcrLayout | undefined): { layout: OcrLayout | undefined; daBo: boolean } {
  if (!layout) return { layout, daBo: false };
  let doDai: number;
  try {
    doDai = JSON.stringify(layout).length;
  } catch {
    return { layout: undefined, daBo: true };
  }
  return doDai > BO_CUC_TOI_DA ? { layout: undefined, daBo: true } : { layout, daBo: false };
}

/** Câu báo cho văn thư và cho lịch sử xử lý; null khi không cắt gì. */
export function moTaGioiHan(toanVan: KetQuaCatToanVan, boCucDaBo: boolean): string | null {
  const phan: string[] = [];
  if (toanVan.daCat) {
    phan.push(`toàn văn dài ${toanVan.doDaiGoc.toLocaleString("vi-VN")} ký tự, chỉ lưu `
      + `${TOAN_VAN_TOI_DA.toLocaleString("vi-VN")} ký tự đầu để tra cứu`);
  }
  if (boCucDaBo) phan.push("bố cục chi tiết quá lớn nên không lưu kèm");
  if (phan.length === 0) return null;
  return `Văn bản rất dài: ${phan.join("; ")}. Tệp gốc vẫn được lưu đầy đủ.`;
}
