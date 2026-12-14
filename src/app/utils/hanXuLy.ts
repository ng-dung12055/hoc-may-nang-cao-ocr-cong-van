// Hạn xử lý công văn đến: còn hạn, sắp đến hạn, hay đã quá hạn.
//
// Gom về một chỗ vì luật này quyết định màu sắc và hàng đợi ở nhiều màn hình, mà
// mỗi nơi tự viết lại thì sớm muộn cũng lệch nhau — lúc đó bảng điều khiển đếm ra
// một con số, sổ công văn lọc ra một con số khác, và không ai biết bên nào đúng.
// Nhập thẳng từ datetime — module lá, không kéo theo apiClient. reportData cũng
// chỉ gói lại đúng hàm này, mà nó thì lôi theo cả tầng gọi API, khiến module luật
// nghiệp vụ không kiểm thử được bằng Node trần.
import { parseTimestamp as parseVietnameseDate } from "./datetime";

export type TinhTrangHan = "khongCoHan" | "conHan" | "sapDenHan" | "quaHan" | "daXong";

/**
 * Bao nhiêu ngày trước hạn thì coi là "sắp đến hạn".
 *
 * Ba ngày làm việc là khoảng đủ để một chuyên viên còn xoay xở: đọc lại hồ sơ, hỏi
 * thêm nếu thiếu thông tin, rồi trình ký. Cảnh báo sát quá thì thành thông báo vô
 * dụng — biết cũng không kịp làm gì.
 */
export const SO_NGAY_SAP_DEN_HAN = 3;

/** Trạng thái coi như đã xong, không tính hạn nữa. */
const DA_XONG = new Set(["HOAN_TAT", "LUU_TRU", "TU_CHOI"]);

const dauNgay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export interface CoHan {
  deadline?: string;
  current_status?: string;
}

/**
 * Xét tình trạng hạn của một hồ sơ.
 *
 * `homNay` truyền vào được để kiểm thử không phụ thuộc ngày chạy — một bài kiểm thử
 * dùng ngày thật sẽ đổi kết quả theo thời điểm chạy, và hỏng vào một hôm nào đó mà
 * không ai đụng gì tới mã.
 */
export function tinhTrangHan(doc: CoHan, homNay: Date = new Date()): TinhTrangHan {
  if (DA_XONG.has(doc.current_status || "")) return "daXong";
  const han = parseVietnameseDate(doc.deadline);
  if (!han) return "khongCoHan";

  const moc = dauNgay(homNay);
  const hanDau = dauNgay(han);
  if (hanDau < moc) return "quaHan";

  const conLai = Math.round((hanDau.getTime() - moc.getTime()) / 86400000);
  return conLai <= SO_NGAY_SAP_DEN_HAN ? "sapDenHan" : "conHan";
}

/** Số ngày còn lại tới hạn; âm là đã quá hạn bấy nhiêu ngày. Không có hạn thì null. */
export function soNgayConLai(doc: CoHan, homNay: Date = new Date()): number | null {
  const han = parseVietnameseDate(doc.deadline);
  if (!han) return null;
  return Math.round((dauNgay(han).getTime() - dauNgay(homNay).getTime()) / 86400000);
}

export const quaHan = (doc: CoHan, homNay?: Date) => tinhTrangHan(doc, homNay) === "quaHan";
export const sapDenHan = (doc: CoHan, homNay?: Date) => tinhTrangHan(doc, homNay) === "sapDenHan";

/** Nhãn ngắn để hiện trên sổ công văn. Trả null khi không cần hiện gì. */
export function nhanHan(doc: CoHan, homNay?: Date): { chu: string; lop: string; tiTip: string } | null {
  const tinh = tinhTrangHan(doc, homNay);
  const con = soNgayConLai(doc, homNay);
  if (tinh === "quaHan") {
    return {
      chu: con === null ? "Quá hạn" : `Quá hạn ${Math.abs(con)} ngày`,
      lop: "bg-red-50 text-red-700 border-red-200",
      tiTip: `Hạn xử lý ${doc.deadline} đã qua mà hồ sơ chưa hoàn tất.`,
    };
  }
  if (tinh === "sapDenHan") {
    return {
      chu: con === 0 ? "Hạn hôm nay" : `Còn ${con} ngày`,
      lop: "bg-amber-50 text-amber-700 border-amber-200",
      tiTip: `Hạn xử lý ${doc.deadline}.`,
    };
  }
  // Còn hạn thoải mái thì KHÔNG hiện nhãn: sổ công văn nào cũng đầy nhãn xanh thì
  // mắt thôi để ý, và đúng lúc cần chú ý tới hai màu kia thì lại không thấy.
  return null;
}
