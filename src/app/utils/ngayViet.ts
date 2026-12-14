// Đọc và kiểm ngày kiểu Việt Nam (dd/mm/yyyy) ở các ô nhập tay.
//
// VÌ SAO CẦN: "Ngày ban hành" và "Ngày đến" ở màn tiếp nhận là ô chữ tự do. OCR điền
// "05/09/2026" thì đẹp, nhưng văn thư gõ tay "5/9/26", "31/02/2026" hay lỡ tay
// "05/09/2062" đều được nhận nguyên xi và đi thẳng vào sổ. Sổ công văn là bản ghi
// gốc: một ngày không có trong lịch thì không tra được, không tính hạn được, và về
// sau không ai biết đường sửa. Bên kiểm thử ghi nhận thành "Validation tại bước 2
// khi Metadata".
//
// KHÔNG dùng parseTimestamp của datetime.ts để KIỂM. Hàm đó cố ý dễ tính — đọc mọi
// định dạng cũ còn nằm trong dữ liệu lịch sử, kể cả thiếu năm — nên nhận "31/02/2026"
// rồi lăn sang tháng 3 mà không nói gì. Ở ô nhập tay thì phải khắt khe: đúng lịch, đủ
// bốn chữ số năm, và không ở tương lai.

export interface NgayDaDoc {
  ngay: number;
  thang: number;
  nam: number;
}

/** d/m/yyyy, chấp nhận "." hoặc "-" làm dấu phân cách và khoảng trắng thừa. */
const MAU_NGAY = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})\s*$/;

/** Năm nhỏ hơn mức này gần chắc là gõ nhầm ("0026" thay vì "2026"). */
const NAM_NHO_NHAT = 1900;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Đọc chuỗi ngày. Sai định dạng, hoặc không có trong lịch (31/02, 30/02/2025,
 * 29/02 năm không nhuận) thì trả null — không đoán, không lăn sang tháng sau.
 */
export function docNgayViet(chuoi: string | null | undefined): NgayDaDoc | null {
  if (!chuoi) return null;
  const m = MAU_NGAY.exec(chuoi);
  if (!m) return null;
  const ngay = Number(m[1]);
  const thang = Number(m[2]);
  const nam = Number(m[3]);
  if (nam < NAM_NHO_NHAT || thang < 1 || thang > 12 || ngay < 1) return null;
  // Ngày 0 của tháng sau chính là ngày cuối của tháng này
  if (ngay > new Date(nam, thang, 0).getDate()) return null;
  return { ngay, thang, nam };
}

/**
 * MẶT NẠ GÕ NGÀY dd/mm/yyyy cho ô chữ — gọi ở onChange.
 *
 * Bản cũ bắt người gõ tự thêm dấu "/": gõ "12052026" thì ô giữ nguyên tám chữ số và
 * báo sai định dạng. Nay chữ số tự rót vào ngày → tháng → năm, đủ hai chữ số thì
 * sang phần sau và dấu "/" tự hiện. Ai quen gõ "/" (kể cả "5/9/2026") vẫn gõ được:
 * dấu phân cách ("/", "." hoặc "-") chốt phần đang gõ. Năm dừng ở bốn chữ số.
 *
 * KHÔNG tự thêm "/" ở cuối khi một phần vừa đủ: thêm thì phím xoá lùi xoá dấu "/"
 * xong mặt nạ lại thêm vào, người dùng không xoá lùi qua được. Dấu "/" chỉ hiện khi
 * đã có chữ số của phần sau, hoặc khi chính người dùng gõ nó.
 *
 * Không pad "5" thành "05" ở đây: sửa giữa chừng ("12/05" xoá "5" thành "12/0") mà
 * bị pad thì thành "12/00". Việc chuẩn hoá để chuanHoaNgayViet làm lúc lưu.
 */
export function goNgayViet(raw: string): string {
  // Dán từ chỗ khác ở dạng yyyy-mm-dd (ô ngày của trình duyệt, bảng tính)
  const iso = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(raw);
  if (iso) return `${iso[3].padStart(2, "0")}/${iso[2].padStart(2, "0")}/${iso[1]}`;

  const phan = ["", "", ""];
  let i = 0;
  for (const kyTu of raw) {
    if (kyTu >= "0" && kyTu <= "9") {
      if (i < 2 && phan[i].length === 2) i += 1;
      if (i === 2 && phan[2].length === 4) break;
      phan[i] += kyTu;
    } else if ("/.-".includes(kyTu) && i < 2 && phan[i]) {
      i += 1;
    }
  }
  return phan.slice(0, i + 1).join("/");
}

/**
 * Trần cho ô <input type="date">. Không đặt `max` thì Chrome cho gõ năm tới sáu
 * chữ số (bên kiểm thử gõ được hạn xử lý "03/03/27777"). Có `max` bốn chữ số năm
 * thì ô năm chỉ nhận bốn chữ số.
 */
export const NGAY_LON_NHAT_O_DATE = "9999-12-31";

/** Về dạng chuẩn dd/mm/yyyy. Không đọc được thì trả nguyên chuỗi để người dùng thấy mình đã gõ gì. */
export function chuanHoaNgayViet(chuoi: string): string {
  const d = docNgayViet(chuoi);
  return d ? `${pad(d.ngay)}/${pad(d.thang)}/${d.nam}` : chuoi;
}

const dauNgay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const thanhMoc = (d: NgayDaDoc) => new Date(d.nam, d.thang - 1, d.ngay).getTime();

/**
 * Lỗi của một ô ngày; "" là ổn. Ô trống cũng là "" — bắt buộc hay không do nơi
 * gọi quyết định, vì cùng một ô có thể bắt buộc ở luồng này và tùy chọn ở luồng khác
 * (ngày ban hành: có với văn bản điện tử, có thể không đọc được ngoài bì mật).
 *
 * `homNay` truyền vào được để bài kiểm không phụ thuộc ngày chạy.
 */
export function loiNgay(chuoi: string, ten: string, homNay: Date = new Date()): string {
  if (!chuoi.trim()) return "";
  const d = docNgayViet(chuoi);
  if (!d) return `${ten} phải theo dạng dd/mm/yyyy và có trong lịch, ví dụ ${chuanHoaNgayViet(formatHomNay(homNay))}.`;
  if (thanhMoc(d) > dauNgay(homNay)) return `${ten} ${chuanHoaNgayViet(chuoi)} ở tương lai.`;
  return "";
}

export function loiNgayBanHanh(chuoi: string, homNay: Date = new Date()): string {
  return loiNgay(chuoi, "Ngày ban hành", homNay);
}

/**
 * Ngày đến: ngoài định dạng và không ở tương lai, còn không được SỚM HƠN ngày ban
 * hành — văn bản chưa ban hành thì chưa thể tới. Chỉ so khi cả hai đọc được; ngày
 * ban hành hỏng đã có lỗi riêng của nó, không báo hai lần cho một chỗ sai.
 */
export function loiNgayDen(ngayDen: string, ngayBanHanh: string, homNay: Date = new Date()): string {
  if (!ngayDen.trim()) return "Ngày đến không được để trống.";
  const loi = loiNgay(ngayDen, "Ngày đến", homNay);
  if (loi) return loi;
  const den = docNgayViet(ngayDen);
  const banHanh = docNgayViet(ngayBanHanh);
  if (den && banHanh && thanhMoc(den) < thanhMoc(banHanh)) {
    return `Ngày đến ${chuanHoaNgayViet(ngayDen)} sớm hơn ngày ban hành ${chuanHoaNgayViet(ngayBanHanh)}.`;
  }
  return "";
}

function formatHomNay(d: Date): string {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
