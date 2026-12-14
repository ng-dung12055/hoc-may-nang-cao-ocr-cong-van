/**
 * Sửa lỗi nhận dạng ở các cụm từ CỐ ĐỊNH của thể thức văn bản hành chính.
 *
 * Quốc hiệu, tiêu ngữ, "Kính gửi:", "Nơi nhận:" là tập ĐÓNG do Nghị định
 * 30/2020/NĐ-CP quy định — mọi công văn đều dùng đúng những chuỗi đó, không có
 * biến thể. Vì vậy khi OCR trả về một chuỗi chỉ sai vài ký tự so với dạng chuẩn,
 * ta biết chắc nó định đọc cái gì. Đo trên 7 công văn thật, 4 trong 5 tệp có
 * quốc hiệu đều bị đọc sai theo những kiểu khác nhau:
 *
 *   CỘNG HÒA XÃ HAi HỘI CHỦ NGHĨA VIỆT NAM 20
 *   CỘNG HOÀ XÃ HỌ NỘI CHỦ NGHĨA VIỆT NAM
 *   CỘNG HOÀ XÃ HỘI NỘI CHỦ NGHĨA VIỆT NAM 19
 *   CỘNG HÒA XÃ HỌ HỘI CHỦ NGHĨA VIỆT NAM
 *
 * Chỉ đụng vào cụm cố định, KHÔNG đụng vào phần nội dung riêng của từng văn bản.
 * Tên cơ quan, số hiệu, trích yếu, thân bài đều là dữ liệu riêng — sửa chúng
 * bằng từ điển là bịa nội dung, nên tuyệt đối không làm.
 *
 * Bản OCR thô vẫn được giữ nguyên trong bảng ocr_results để hậu kiểm; ở đây chỉ
 * sửa bản dùng để hiển thị và tra cứu.
 */

/** Khoảng cách Levenshtein giữa hai chuỗi. */
function khoangCach(a: string, b: string): number {
  let truoc = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const hienTai = [i];
    for (let j = 1; j <= b.length; j++) {
      hienTai[j] = Math.min(
        truoc[j] + 1,
        hienTai[j - 1] + 1,
        truoc[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    truoc = hienTai;
  }
  return truoc[b.length];
}

/**
 * Các dạng chuẩn của quốc hiệu.
 *
 * Giữ cả "CỘNG HÒA" lẫn "CỘNG HOÀ": bản giấy thật dùng cả hai, đây là biến thể
 * chính tả hợp lệ chứ không phải lỗi đọc. Ghép về dạng GẦN NHẤT nên tệp in
 * "CỘNG HOÀ" vẫn giữ "CỘNG HOÀ" — sửa nó thành dạng kia là sửa nội dung văn bản,
 * không phải sửa lỗi máy.
 */
const QUOC_HIEU_CHUAN = [
  "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM",
  "ĐẢNG CỘNG SẢN VIỆT NAM",
];

const TIEU_NGU_CHUAN = ["Độc lập - Tự do - Hạnh phúc"];

/**
 * Sai lệch tối đa cho phép, tính theo tỉ lệ độ dài cụm chuẩn.
 *
 * Đo trên bộ mẫu thật: chuỗi sai nặng nhất lệch 0,21 lần độ dài, còn chuỗi KHÔNG
 * phải quốc hiệu gần nhất ("Hà Nội, ngày 18tháng 3 năm 2021" bị xếp nhầm ô tiêu
 * ngữ ở một công văn của Đảng) lệch tới 0,89. Hai nhóm cách rất xa nên ngưỡng
 * 0,32 vừa bắt hết lỗi thật vừa không sửa bừa vào chuỗi không liên quan.
 */
const NGUONG_LECH = 0.32;

/** Ghép một chuỗi về dạng chuẩn gần nhất, hoặc trả nguyên nếu không đủ giống. */
function ghepVeChuan(chuoi: string, danhSach: readonly string[]): string {
  const goc = chuoi.trim();
  if (!goc) return chuoi;
  let tot = goc;
  let lechTot = Number.POSITIVE_INFINITY;
  for (const chuan of danhSach) {
    const lech = khoangCach(goc, chuan) / chuan.length;
    if (lech < lechTot) {
      lechTot = lech;
      tot = chuan;
    }
  }
  return lechTot <= NGUONG_LECH ? tot : goc;
}

export function suaQuocHieu(chuoi: string): string {
  return ghepVeChuan(chuoi, QUOC_HIEU_CHUAN);
}

export function suaTieuNgu(chuoi: string): string {
  return ghepVeChuan(chuoi, TIEU_NGU_CHUAN);
}

/**
 * Sửa nhãn mở đầu, giữ nguyên phần nội dung phía sau.
 *
 * Khác với quốc hiệu, những dòng này chỉ có NHÃN là cố định còn phần sau là dữ
 * liệu riêng của văn bản ("Kính gửi: Công ty cổ phần Kỹ Nghệ Lạnh"). Vì vậy chỉ
 * nắn đúng nhãn: dấu chấm phẩy thành hai chấm, bỏ gạch đầu dòng thừa mà bộ dò
 * vùng chữ bắt nhầm từ lề trái.
 */
const NHAN_MO_DAU: readonly [RegExp, string][] = [
  [/^[-–—\s]*K[íi]nh\s*g[ửu]i\s*[:;.,]?\s*/iu, "Kính gửi: "],
  [/^[-–—\s]*N[ơo]i\s*nh[ậa]n\s*[:;.,]?\s*/iu, "Nơi nhận: "],
  [/^[-–—\s]*S[ốôo]\s*[:;.,]?\s*/iu, "Số: "],
];

export function suaNhanMoDau(chuoi: string): string {
  for (const [mau, chuan] of NHAN_MO_DAU) {
    const khop = mau.exec(chuoi);
    if (khop) return (chuan + chuoi.slice(khop[0].length)).trimEnd();
  }
  return chuoi;
}

/**
 * Chuẩn hoá ký hiệu quyền hạn ký. Nghị định 30 quy định đúng bốn dạng viết tắt,
 * mà OCR hay đọc dấu chấm thành gạch chéo ("K/T" thay vì "KT.").
 */
const QUYEN_HAN_KY = new Set(["TL", "TM", "KT", "TUQ"]);

export function suaQuyenHanKy(chuoi: string): string {
  const khop = /^\s*(\S+)\s+/u.exec(chuoi);
  if (!khop) return chuoi;
  // Bỏ hết dấu ngăn rồi mới đối chiếu: OCR đọc dấu chấm thành gạch chéo nên
  // "KT." ra "K/T", khớp thẳng theo mẫu chữ sẽ trượt.
  const viet = khop[1].replace(/[^A-Za-z]/g, "").toUpperCase();
  if (!QUYEN_HAN_KY.has(viet)) return chuoi;
  return `${viet}. ${chuoi.slice(khop[0].length)}`;
}
