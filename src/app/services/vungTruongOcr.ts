// Tìm VÙNG TRÊN ẢNH tương ứng với từng trường metadata đã bóc tách.
//
// Văn thư nhìn ô "Số hiệu: 212/QĐ-UBND" thì không biết máy lấy con số ấy ở đâu trên
// trang. Muốn kiểm phải tự dò bằng mắt giữa ảnh gốc và ô nhập — đúng việc mà máy nên
// làm hộ. Nối được trường với vùng thì bấm vào ô là thấy ngay chỗ nó đọc ra.
//
// Bộ phân vùng của máy chủ trả về từng DÒNG kèm khung bao đã chuẩn hoá 0..1, nên phủ
// khung lên bất kỳ cỡ ảnh nào cũng đúng — không phụ thuộc độ phân giải lúc dựng ảnh.
//
// NGUYÊN TẮC: thà KHÔNG chỉ còn hơn chỉ nhầm. Một khung vẽ sai chỗ khiến văn thư đối
// chiếu nhầm dòng rồi xác nhận một giá trị sai — tệ hơn hẳn việc không có khung nào
// và họ tự dò. Nên mọi ca không chắc đều trả về null.
import type { OcrLayout } from "./ocrTypes";

export interface VungTruong {
  /** Khung bao đã chuẩn hoá 0..1: [x0, y0, x1, y1] */
  bbox: [number, number, number, number];
  /** Nguyên văn dòng chứa giá trị — để văn thư đối chiếu cả dòng, không chỉ ô nhập */
  dong: string;
  /** Vai trò khối theo thể thức, nếu bộ phân vùng khẳng định được */
  vaiTro?: string;
}

/** Bỏ dấu, bỏ khoảng trắng thừa, về chữ thường — để so khớp chịu được sai lệch nhỏ. */
function chuanHoa(s: string) {
  return (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Vai trò khối mà mỗi trường NÊN nằm trong, theo thể thức Nghị định 30.
 *
 * Dùng để ưu tiên chứ không để loại trừ: bộ phân vùng có thể không khẳng định được
 * vai trò (trả "khac"), và khi ấy vẫn phải tìm được vùng.
 */
const VAI_TRO_UU_TIEN: Record<string, string[]> = {
  docNo: ["soKyHieu"],
  issueDate: ["diaDanhNgayThang"],
  subject: ["trichYeu"],
  from: ["coQuanBanHanh", "coQuanChuQuan"],
};

/**
 * Tìm dòng chứa `giaTri`.
 *
 * Ba mức, dừng ở mức đầu tiên tìm thấy:
 *   1. Dòng chứa nguyên văn giá trị.
 *   2. Dòng chứa giá trị sau khi bỏ dấu (OCR đọc mất dấu là chuyện thường).
 *   3. Dòng chứa phần lõi của giá trị — chỉ với trường có cấu trúc như số hiệu,
 *      vì cắt bớt một trích yếu dài rồi so khớp là mời gọi khớp nhầm.
 */
function timDong(layout: OcrLayout, giaTri: string, uuTien: string[]) {
  const can = chuanHoa(giaTri);
  if (can.length < 3) return null;

  const ungVien: { bbox: [number, number, number, number]; dong: string; vaiTro: string; diem: number }[] = [];
  for (const khoi of layout.blocks || []) {
    for (const d of khoi.lines || []) {
      const chuan = chuanHoa(d.text);
      if (!chuan.includes(can)) continue;
      // Điểm ưu tiên: đúng vai trò thể thức thì tin hơn; dòng ngắn hơn thì khít hơn.
      const diem = (uuTien.includes(khoi.role) ? 1000 : 0) + Math.max(0, 200 - chuan.length);
      ungVien.push({ bbox: d.bbox, dong: d.text, vaiTro: khoi.role, diem });
    }
  }
  if (!ungVien.length) return null;
  ungVien.sort((a, b) => b.diem - a.diem);
  return ungVien[0];
}

/**
 * Ánh xạ từng trường sang vùng trên trang.
 *
 * Trường nào không tìm được thì KHÔNG có mặt trong kết quả — giao diện đọc thấy
 * thiếu thì không vẽ khung, chứ không vẽ một khung mặc định ở đâu đó.
 */
export function timVungChoTruong(
  truong: Record<string, string | undefined>,
  layout: OcrLayout | undefined,
): Record<string, VungTruong> {
  const ra: Record<string, VungTruong> = {};
  if (!layout?.blocks?.length) return ra;

  for (const [ten, giaTri] of Object.entries(truong)) {
    if (!giaTri || !giaTri.trim()) continue;
    const tim = timDong(layout, giaTri, VAI_TRO_UU_TIEN[ten] || []);
    if (tim) ra[ten] = { bbox: tim.bbox, dong: tim.dong, vaiTro: tim.vaiTro };
  }
  return ra;
}

/** Đổi khung 0..1 sang thuộc tính CSS phần trăm, để phủ lên ảnh ở mọi cỡ. */
export function khungCss(bbox: [number, number, number, number]) {
  const [x0, y0, x1, y1] = bbox;
  return {
    left: `${x0 * 100}%`,
    top: `${y0 * 100}%`,
    width: `${Math.max(0, x1 - x0) * 100}%`,
    height: `${Math.max(0, y1 - y0) * 100}%`,
  };
}
