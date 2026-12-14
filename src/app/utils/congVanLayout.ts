/**
 * Tách văn bản OCR phẳng thành các khối thể thức của công văn hành chính.
 *
 * Nghị định 30/2020/NĐ-CP (Phụ lục I) quy định vị trí từng thành phần trên trang:
 * ô 1 tên cơ quan (trái) và ô 2 quốc hiệu - tiêu ngữ (phải) nằm ngang hàng, ô 3
 * số ký hiệu (trái) ngang hàng ô 4 địa danh - ngày tháng (phải), cuối văn bản là
 * nơi nhận (trái) ngang hàng khối chữ ký (phải).
 *
 * OCR đọc theo dòng ngang nên hai cột bị gộp làm một ("BỘ TÀI CHÍNH CỘNG HOÀ XÃ
 * HỘI..."). Module này tách chúng ra lại bằng chính các dấu mốc cố định của thể
 * thức — quốc hiệu, tiêu ngữ, cụm "địa danh, ngày ... tháng ... năm", "Kính gửi",
 * "Nơi nhận", các cụm chức vụ ký — để dựng lại đúng hình dáng trang công văn.
 *
 * Trả về null khi không nhận ra đủ dấu mốc; nơi gọi sẽ hiển thị nguyên văn theo
 * dòng, thà thô còn hơn dựng sai hình dáng một văn bản hành chính.
 */

import type { OcrLayoutBlock } from "../services/ocrTypes";
import { suaNhanMoDau, suaQuocHieu, suaQuyenHanKy, suaTieuNgu } from "./thuatNguTheThuc";

const QUOC_HIEU = /C[ỘỘOÔ]NG\s*H(?:O[ÀA]|[ÒÓO]A)\s*X[ÃA]\s*H[ỘO]I\s*CH[ỦU]\s*NGH[ĨI]A\s*VI[ỆE]T\s*NAM/i;
const TIEU_NGU = /Đ[ộo]c\s*l[ậa]p\s*[-–]\s*T[ựu]\s*do\s*[-–]\s*H[ạa]nh\s*ph[úu]c/i;
/** Phần "ngày 12 tháng 5 năm 2017" tính từ dấu phẩy sau địa danh */
const NGAY_THANG = /,\s*ng[àa]y\s*[^\n]*n[ăa]m\s*\d{4}/u;
/** Từ trong địa danh: viết hoa chữ đầu ("Hà", "Nội") hoặc viết tắt ("TP.", "TX.") */
const TU_DIA_DANH = /^(?:[A-ZÀ-Ỹ][a-zà-ỹ]*|[A-ZÀ-Ỹ]{1,3}\.)$/u;
/** Địa danh trong công văn dài nhất cỡ "TP. Hồ Chí Minh" */
const MAX_TU_DIA_DANH = 5;
const SO_KY_HIEU = /^S[ốôo][:\s]/i;
const TRICH_YEU = /^V\/v/i;
const KINH_GUI = /^K[íi]nh\s*g[ửu]i/i;
const NOI_NHAN = /^N[ơo]i\s*nh[ậa]n\s*[:.]/i;
/** Quyền hạn, chức vụ người ký ở cột phải cuối văn bản (Nghị định 30, ô số 7a) */
const CHUC_VU_KY =
  /(TL\.|TM\.|KT\.|TUQ\.|TH[ỪU]A L[ỆE]NH|CH[ỦU] T[ỊI]CH|GI[ÁA]M Đ[ỐO]C|V[ỤU] TR[ƯU][ỞO]NG|TH[ỦU] TR[ƯU][ỞO]NG|B[ỘO] TR[ƯU][ỞO]NG|C[ỤU]C TR[ƯU][ỞO]NG|TR[ƯU][ỞO]NG PH[ÒO]NG|PH[ÓO] [A-ZÀ-Ỹ])/u;

export interface CongVanLayout {
  /** Cơ quan chủ quản — dòng trên trong ô số 1, có thể không có */
  coQuanChuQuan?: string;
  /** Cơ quan ban hành văn bản — dòng dưới, in đậm và có gạch chân */
  coQuanBanHanh?: string;
  quocHieu?: string;
  tieuNgu?: string;
  soKyHieu?: string;
  diaDanhNgayThang?: string;
  /** Trích yếu "V/v ..." — với công văn thì đặt dưới số ký hiệu (ô số 5b) */
  trichYeu: string[];
  /** Nhãn "Kính gửi:" ở phần tử đầu, mỗi nơi nhận một phần tử tiếp theo */
  kinhGui: string[];
  /** Thân bài đã gom thành đoạn văn, không phải từng dòng vật lý trên giấy */
  noiDung: string[];
  noiNhan: string[];
  /** Khối chữ ký: quyền hạn, chức vụ rồi họ tên người ký */
  khoiKy: string[];
}

/** Cắt một dòng bị OCR gộp hai cột thành [phần trái, phần phải]. */
function tachCot(line: string, moc: RegExp): [string, string] | null {
  const found = moc.exec(line);
  if (!found) return null;
  return [line.slice(0, found.index).trim(), line.slice(found.index).trim()];
}

/**
 * Cắt dòng "Số: 2653/UBCK-QLCB Hà Nội, ngày 12 tháng 5 năm 2017" thành số ký hiệu
 * (cột trái) và địa danh - ngày tháng (cột phải).
 *
 * Không dò địa danh bằng một mẫu chung được: chuỗi "QLCB Hà Nội" cũng khớp mọi
 * mẫu "chữ hoa rồi tới dấu phẩy". Vì vậy bám vào mốc chắc chắn là cụm ngày tháng
 * rồi lùi ngược từng từ chừng nào còn dáng địa danh — "QLCB" viết hoa toàn bộ
 * nên dừng đúng chỗ.
 */
function tachNgayThang(line: string): [string, string] | null {
  const found = NGAY_THANG.exec(line);
  if (!found) return null;
  const words = line.slice(0, found.index).trim().split(/\s+/);
  let start = words.length;
  while (start > 0 && words.length - start < MAX_TU_DIA_DANH && TU_DIA_DANH.test(words[start - 1])) {
    start -= 1;
  }
  if (start === words.length) return null; // không thấy địa danh đứng trước
  return [words.slice(0, start).join(" ").trim(), `${words.slice(start).join(" ")}${line.slice(found.index)}`];
}

/**
 * Gom các dòng OCR của thân bài thành đoạn văn.
 *
 * OCR trả về từng dòng vật lý trên giấy. In thẳng ra thì mỗi dòng thành một thẻ
 * riêng, đọc như danh sách chứ không ra hình đoạn văn, và căn đều cũng vô tác
 * dụng vì dòng nào cũng ngắn hơn khung. Bản giấy đánh dấu đoạn mới bằng thụt đầu
 * dòng — thông tin đó mất khi OCR duỗi thành text, nên nhận diện lại qua hai dấu
 * hiệu còn giữ được: dòng mở đầu bằng gạch đầu dòng, hoặc câu trước đã kết thúc
 * (dấu chấm, hai chấm, chấm phẩy) mà dòng này lại mở đầu bằng chữ hoa.
 */
export function gomDoanVan(lines: string[]): string[] {
  const doan: string[] = [];
  for (const line of lines) {
    const truoc = doan.at(-1);
    const moDauDoan = !truoc
      || /^[-–—+•]/.test(line)
      || (/[.:;]$/.test(truoc) && /^[A-ZÀ-Ỹ0-9]/u.test(line));
    if (moDauDoan) doan.push(line);
    else doan[doan.length - 1] = `${truoc} ${line}`;
  }
  return doan;
}

/**
 * Tách các mục nơi nhận bị OCR gộp chung một dòng.
 *
 * Trên bản giấy "Nơi nhận:" đứng riêng một dòng rồi mới tới danh sách "- Như
 * trên;", "- HSX;"... Chữ "Nơi nhận:" ngắn nên nằm sát dòng đầu của danh sách,
 * bộ gom dòng theo toạ độ Y của OCR xếp cả hai vào cùng một dòng.
 */
function tachMucNoiNhan(lines: string[]): string[] {
  return lines
    .flatMap(line => line.split(/\s+(?=[-–—]\s)/))
    .map(part => part.trim())
    // Cạnh nhãn "Nơi nhận:" trên bản giấy thường có nét bút của văn thư (dấu tích,
    // ký nháy). Nhãn này do thể thức quy định cứng nên mọi thứ bám theo sau nó
    // trong cùng mẩu đều là ghi chú viết tay, không phải nội dung văn bản.
    .map(part => part.replace(/^(N[ơo]i\s*nh[ậa]n\s*[:.]).*$/iu, "$1"))
    // "Lưu: VT, <đơn vị>, (<số bản>)." là mục CUỐI CÙNG của nơi nhận theo thể thức
    // và luôn đóng bằng dấu chấm. Chữ bám sau nó là thứ ở cột phải bị OCR kéo sang
    // — thường là chữ trên con dấu đỏ đóng đè lên khu vực chữ ký.
    .map(part => part.replace(/^([-–—]\s*L[ưu]u\s*:[^.]*\.).+$/iu, "$1"))
    .filter(Boolean);
}

/** Dạng chuẩn của nhãn, đúng bằng chuỗi mà `suaNhanMoDau` nắn ra. */
const NHAN_KINH_GUI = "Kính gửi:";

/**
 * Dựng khối "Kính gửi" theo thể thức: nhãn riêng, mỗi nơi nhận một dòng.
 *
 * Nghị định 30 (Phụ lục I) phân biệt hai dạng: gửi MỘT nơi thì viết liền sau
 * nhãn ("Kính gửi: Công ty cổ phần Kỹ Nghệ Lạnh"), gửi NHIỀU nơi thì nhãn đứng
 * riêng một dòng rồi danh sách thụt vào dưới. Vì vậy chỉ bóc nhãn ra khi khối có
 * từ hai dòng trở lên — bóc ở khối một dòng là làm hỏng thể thức của dạng thứ nhất.
 *
 * Nhãn "Kính gửi:" ngắn nên trên bản giấy nó nằm cùng dải Y với nơi nhận đầu
 * tiên và bị bộ dò vùng chữ gộp chung một khung ("Kính gửi: - công an huyện")
 * — đúng hiện tượng đã xử lý ở "Nơi nhận". Cắt theo ĐỘ DÀI NHÃN chứ không cắt
 * theo gạch đầu dòng: tên địa phương có gạch nối ("- Đại diện cảng vụ khu vực
 * Cẩm Phả - Vân Đồn;") sẽ bị xé đôi nếu cắt theo gạch.
 */
function tachMucKinhGui(lines: readonly string[]): string[] {
  const muc = lines.map(line => line.trim()).filter(Boolean);
  if (muc.length === 0) return [];
  const dau = suaNhanMoDau(muc[0]); // "Kính gửi;" → "Kính gửi:"
  if (muc.length === 1 || !dau.startsWith(NHAN_KINH_GUI)) return [dau, ...muc.slice(1)];
  const sau = dau.slice(NHAN_KINH_GUI.length).trim();
  return [NHAN_KINH_GUI, ...(sau ? [sau] : []), ...muc.slice(1)];
}

/**
 * Dấu kết thúc văn bản "./." theo thể thức hành chính được viết liền nét nên
 * OCR đọc thành một chữ cái đơn ("k", "x", "l") dính sau dấu chấm cuối câu.
 * Trả lại đúng ký hiệu thay vì để lại một chữ vô nghĩa giữa văn bản.
 */
function chuanHoaDauKetThuc(doan: string): string {
  return doan.replace(/\.\s*[a-zA-Z]\s*$/u, "./.");
}

/** Dòng chỉ gồm 2-6 từ viết hoa chữ cái đầu — dáng một họ tên người ký. */
function laHoTen(line: string): boolean {
  const words = line.trim().split(/\s+/);
  if (words.length < 2 || words.length > 6) return false;
  return words.every(word => /^[A-ZÀ-Ỹ][a-zà-ỹ]*[.,]?$/u.test(word));
}

/**
 * Dựng bố cục từ các khối mà máy chủ OCR đã phân vùng theo toạ độ.
 *
 * Đây là đường ưu tiên. Nó không đọc một chữ mốc nào nên miễn nhiễm với lỗi nhận
 * dạng: đo trên bộ mẫu thật, cách này vẫn dựng đúng khối kể cả khi OCR trả về
 * "CỘNG HÒA XÃ HAi HỘI" hay "- Số: 60VPCP-KGVX" (thừa gạch đầu dòng) — hai chuỗi
 * làm sập hoàn toàn cách dò theo mốc chữ bên dưới.
 */
/**
 * Nắn một ô thể thức về ĐÚNG MỘT trong hai dạng viết hợp lệ, không bao giờ để lẫn.
 *
 *     HỌC VIỆN NÔNG NGHIỆP VIỆT NAM      (viết hoa toàn bộ)
 *     Học Viện Nông Nghiệp Việt Nam      (viết hoa chữ đầu mỗi từ)
 *
 * Bộ nhận dạng thỉnh thoảng trả về dạng thứ ba, lẫn lộn giữa hai dạng trên:
 * "Học Viện Nông NGHIỆP Việt Nam". Trên khung toàn văn không nhìn ra vì CSS đã in
 * hoa sẵn, nhưng ô "Cơ quan gửi" lấy thẳng chuỗi nên hiện ra nguyên xi.
 *
 * CHỌN DẠNG NÀO: mọi từ đều bắt đầu bằng chữ hoa thì đó vốn là dòng viết hoa toàn
 * bộ bị hạ thấp một phần — trả về chữ hoa. Ngược lại thì viết hoa chữ đầu mỗi từ.
 *
 * Đã thử đếm tỉ lệ chữ hoa và đặt ngưỡng, nhưng mọi ngưỡng nghe hợp lý đều trượt:
 * chính dòng gặp trong thực tế chỉ có 11 trên 24 chữ cái là hoa, tức 46%. Xét chữ
 * cái ĐẦU TỪ thì nó đạt 6/6 — dấu hiệu rõ hơn hẳn.
 *
 * Chỉ đụng tới CHỮ HOA CHỮ THƯỜNG, không đụng tới bản thân các chữ cái. Bộ nhận
 * dạng đọc sai chữ nào thì chữ đó vẫn sai nguyên, vẫn hiện ra để văn thư đối soát —
 * hàm này không có cách nào che giấu một lỗi đọc.
 */
function chuanHoaVietHoa(dong: string): string {
  const coChuCai = (t: string) => [...t].some(c => c.toLocaleLowerCase("vi") !== c.toLocaleUpperCase("vi"));
  const dauLaHoa = (t: string) => {
    const dau = [...t].find(c => c.toLocaleLowerCase("vi") !== c.toLocaleUpperCase("vi"));
    return dau !== undefined && dau === dau.toLocaleUpperCase("vi");
  };
  const tu = dong.split(/\s+/).filter(Boolean);
  const tuCoChu = tu.filter(coChuCai);
  if (tuCoChu.length === 0) return dong;
  if (tuCoChu.every(dauLaHoa)) return dong.toLocaleUpperCase("vi");
  return tu
    .map(t => {
      const thuong = t.toLocaleLowerCase("vi");
      const viTri = [...thuong].findIndex(c => c.toLocaleLowerCase("vi") !== c.toLocaleUpperCase("vi"));
      if (viTri < 0) return thuong;
      return thuong.slice(0, viTri) + thuong[viTri].toLocaleUpperCase("vi") + thuong.slice(viTri + 1);
    })
    .join(" ");
}

export function layoutTuKhoi(blocks: readonly OcrLayoutBlock[]): CongVanLayout | null {
  if (!blocks?.length) return null;
  const lay = (role: string) => blocks.filter(b => b.role === role);
  const noi = (role: string) => lay(role).map(b => b.text).join(" ").trim() || undefined;

  const quocHieu = noi("quocHieu");
  const tieuNgu = noi("tieuNgu");
  const soKyHieu = noi("soKyHieu");
  const layout: CongVanLayout = {
    coQuanChuQuan: noi("coQuanChuQuan") && chuanHoaVietHoa(noi("coQuanChuQuan")!),
    coQuanBanHanh: noi("coQuanBanHanh") && chuanHoaVietHoa(noi("coQuanBanHanh")!),
    // Chỉ nắn những cụm CỐ ĐỊNH theo thể thức. Tên cơ quan, số hiệu, trích yếu,
    // thân bài là dữ liệu riêng của từng văn bản nên không đụng tới.
    quocHieu: quocHieu && chuanHoaVietHoa(suaQuocHieu(quocHieu)),
    tieuNgu: tieuNgu && suaTieuNgu(tieuNgu),
    soKyHieu: soKyHieu && suaNhanMoDau(soKyHieu),
    diaDanhNgayThang: noi("diaDanhNgayThang"),
    trichYeu: lay("trichYeu").flatMap(b => b.lines.map(l => l.text)),
    // Đọc `b.lines` chứ KHÔNG đọc `b.text`: máy chủ nối sẵn các dòng bằng dấu
    // cách trong `b.text`, dùng nó là mất ranh giới giữa các nơi nhận.
    kinhGui: tachMucKinhGui(lay("kinhGui").flatMap(b => b.lines.map(l => l.text))),
    noiDung: lay("noiDung").map(b => b.text),
    noiNhan: lay("noiNhan").flatMap(b => b.lines.map(l => l.text)),
    // Chức vụ viết hoa theo thể thức; HỌ TÊN người ký thì KHÔNG — đó là chữ hoa
    // đầu từ, nắn hoa hết là sai thể thức.
    khoiKy: [...lay("chucVuKy").flatMap(b => b.lines.map(l => chuanHoaVietHoa(suaQuyenHanKy(l.text)))),
             ...lay("hoTenKy").flatMap(b => b.lines.map(l => suaQuyenHanKy(l.text)))],
  };
  if (!layout.quocHieu && !layout.soKyHieu) return null;

  layout.noiNhan = tachMucNoiNhan(layout.noiNhan);
  if (layout.noiDung.length > 0) {
    layout.noiDung[layout.noiDung.length - 1] = chuanHoaDauKetThuc(layout.noiDung.at(-1)!);
  }
  return layout;
}

/**
 * Bóc các trường nghiệp vụ thẳng từ khối máy chủ đã phân vùng.
 *
 * Bền hơn hẳn dò theo mốc chữ: khối `soKyHieu` là khối nào thì do TOẠ ĐỘ quyết
 * định, nên chuỗi "- Số: 60VPCP-KGVX" (thừa gạch đầu dòng do bộ dò vùng bắt lẫn
 * lề trái) vẫn ra đúng số hiệu, trong khi mẫu neo đầu dòng `^Số` trượt hoàn toàn
 * và để trống ô Số hiệu văn bản.
 */
export function truongTuKhoi(layout: CongVanLayout): Record<string, string> {
  const truong: Record<string, string> = {};

  if (layout.soKyHieu) {
    // Bỏ nhãn "Số:" và mọi ký tự dẫn, giữ lại phần mã hiệu
    const ma = layout.soKyHieu.replace(/^[^\p{L}\p{N}]*S[ốôo]\s*[:.]?\s*/iu, "").trim();
    if (ma) truong.docNo = ma;
  }
  if (layout.diaDanhNgayThang) {
    const ngay = /ng[àa]y\s*(\d{1,2})\s*th[áa]ng\s*(\d{1,2})\s*n[ăa]m\s*(\d{4})/iu.exec(layout.diaDanhNgayThang);
    if (ngay) truong.issueDate = `${ngay[1].padStart(2, "0")}/${ngay[2].padStart(2, "0")}/${ngay[3]}`;
  }
  if (layout.coQuanBanHanh) truong.from = layout.coQuanBanHanh;
  if (layout.trichYeu.length > 0) {
    const trich = layout.trichYeu.join(" ").replace(/^V[.\/]?\s*v[:.\s]*/iu, "").trim();
    if (trich) truong.subject = trich.charAt(0).toLocaleUpperCase("vi") + trich.slice(1);
  }
  return truong;
}

export function parseCongVanLayout(text: string): CongVanLayout | null {
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  if (lines.length < 4) return null;

  const layout: CongVanLayout = { trichYeu: [], kinhGui: [], noiDung: [], noiNhan: [], khoiKy: [] };
  const coQuan: string[] = [];
  let index = 0;

  // ---- Khối thể thức đầu văn bản ----
  // Dừng ngay khi gặp "Kính gửi" hoặc một dòng thân bài, không quét quá 8 dòng:
  // mọi thành phần thể thức của Nghị định 30 đều nằm gọn trong khoảng đó.
  const tranKhoiDau = Math.min(lines.length, 8);
  while (index < tranKhoiDau) {
    const line = lines[index];
    if (KINH_GUI.test(line)) break;

    const theoQuocHieu = tachCot(line, QUOC_HIEU);
    const theoTieuNgu = tachCot(line, TIEU_NGU);
    const theoNgay = tachNgayThang(line);

    if (theoQuocHieu) {
      if (theoQuocHieu[0]) coQuan.push(theoQuocHieu[0]);
      layout.quocHieu = theoQuocHieu[1];
    } else if (theoTieuNgu) {
      if (theoTieuNgu[0]) coQuan.push(theoTieuNgu[0]);
      layout.tieuNgu = theoTieuNgu[1];
    } else if (theoNgay && SO_KY_HIEU.test(line)) {
      layout.soKyHieu = theoNgay[0];
      layout.diaDanhNgayThang = theoNgay[1];
    } else if (SO_KY_HIEU.test(line)) {
      layout.soKyHieu = line;
    } else if (theoNgay && !theoNgay[0]) {
      layout.diaDanhNgayThang = theoNgay[1];
    } else if (TRICH_YEU.test(line) || layout.trichYeu.length > 0) {
      // Trích yếu công văn thường xuống 2-3 dòng, các dòng sau không có "V/v"
      layout.trichYeu.push(line);
    } else if (!layout.soKyHieu) {
      coQuan.push(line);
    } else {
      break; // đã sang thân bài
    }
    index += 1;
  }

  // Không thấy quốc hiệu lẫn số ký hiệu ⇒ không phải thể thức công văn, trả nguyên văn
  if (!layout.quocHieu && !layout.soKyHieu) return null;

  if (coQuan.length === 1) {
    layout.coQuanBanHanh = coQuan[0];
  } else if (coQuan.length >= 2) {
    // Cơ quan chủ quản ở dòng trên, cơ quan ban hành ở dòng dưới
    layout.coQuanChuQuan = coQuan.slice(0, -1).join(" ");
    layout.coQuanBanHanh = coQuan.at(-1);
  }

  // ---- Kính gửi ----
  if (index < lines.length && KINH_GUI.test(lines[index])) {
    const khoi = [lines[index]];
    index += 1;
    // Nhãn đứng RIÊNG một dòng ("Kính gửi:") là dạng gửi nhiều nơi của Nghị định 30:
    // các dòng gạch đầu dòng ngay sau là danh sách nơi nhận, không phải thân bài.
    // CHỈ khi nhãn đứng riêng — "Kính gửi: UBND tỉnh" rồi "- Căn cứ..." thì gạch
    // đầu dòng ấy mở đầu thân bài, không được nuốt. Cần cho việc dựng ngược văn bản
    // từ bố cục đã sửa (layoutThanhVanBan) đọc lại đúng danh sách nơi nhận.
    if (/^K[íi]nh\s*g[ửu]i\s*[:;.]?\s*$/iu.test(khoi[0])) {
      while (index < lines.length && /^[-–—]\s/u.test(lines[index])) {
        khoi.push(lines[index]);
        index += 1;
      }
    }
    layout.kinhGui = tachMucKinhGui(khoi);
  }

  // ---- Thân bài, dừng ở "Nơi nhận" ----
  const dongThanBai: string[] = [];
  while (index < lines.length && !NOI_NHAN.test(lines[index])) {
    dongThanBai.push(lines[index]);
    index += 1;
  }
  layout.noiDung = gomDoanVan(dongThanBai);
  if (layout.noiDung.length > 0) {
    layout.noiDung[layout.noiDung.length - 1] = chuanHoaDauKetThuc(layout.noiDung.at(-1)!);
  }

  // ---- Nơi nhận (trái) ngang hàng khối chữ ký (phải) ----
  let daThayChucVu = false;
  while (index < lines.length) {
    const line = lines[index];
    const theoChucVu = tachCot(line, CHUC_VU_KY);
    if (theoChucVu) {
      if (theoChucVu[0]) layout.noiNhan.push(theoChucVu[0]);
      layout.khoiKy.push(theoChucVu[1]);
      daThayChucVu = true;
    } else if (daThayChucVu && laHoTen(line)) {
      layout.khoiKy.push(line); // họ tên người ký, đứng sau chức vụ
    } else {
      layout.noiNhan.push(line);
    }
    index += 1;
  }

  layout.noiNhan = tachMucNoiNhan(layout.noiNhan).map(suaNhanMoDau);
  if (layout.quocHieu) layout.quocHieu = suaQuocHieu(layout.quocHieu);
  if (layout.tieuNgu) layout.tieuNgu = suaTieuNgu(layout.tieuNgu);
  if (layout.soKyHieu) layout.soKyHieu = suaNhanMoDau(layout.soKyHieu);
  // Không nắn lại `kinhGui` ở đây: `tachMucKinhGui` đã gọi `suaNhanMoDau` bên trong.
  layout.khoiKy = layout.khoiKy.map(suaQuyenHanKy);
  return layout;
}

/**
 * Dựng ngược VĂN BẢN PHẲNG từ bố cục — để sửa ngay trên bố cục rồi lưu về `contentText`.
 *
 * VÌ SAO: ô sửa chữ OCR là một textarea phẳng, mất hết hình dáng công văn (List bug
 * P2 #4). Sửa trên bố cục thì lúc lưu vẫn phải ra văn bản phẳng, vì mọi nơi khác đọc
 * `contentText`, không đọc bố cục — và bố cục ấy phải được parseCongVanLayout đọc
 * lại ra đúng như trước khi dựng. Bài kiểm bo-cuc-vong-tron đo điều kiện đó.
 *
 * Viết theo đúng dạng bộ dò đọc: hai cột thể thức đầu văn bản GỘP trên một dòng
 * (như OCR trả về từ ảnh chụp), vì khối thể thức chỉ được quét trong 8 dòng đầu.
 * Gửi nhiều nơi thì nhãn đứng riêng và mỗi nơi nhận một dòng gạch đầu dòng. Nơi
 * nhận trước, khối ký sau: dòng chức vụ tự nhận ra, họ tên chỉ vào khối ký khi đứng
 * sau chức vụ.
 *
 * Giới hạn có chủ ý: hai đoạn thân bài liền nhau mà đoạn trước không kết thúc bằng
 * dấu câu sẽ bị gom lại — đó là luật của gomDoanVan, và đoạn văn hành chính hầu như
 * luôn kết thúc bằng dấu chấm.
 */
export function layoutThanhVanBan(layout: CongVanLayout): string {
  const ghep = (trai?: string, phai?: string) =>
    [trai, phai].map(x => x?.trim()).filter(Boolean).join(" ");
  const dong: string[] = [];
  dong.push(ghep(layout.coQuanChuQuan, layout.quocHieu));
  dong.push(ghep(layout.coQuanBanHanh, layout.tieuNgu));
  dong.push(ghep(layout.soKyHieu, layout.diaDanhNgayThang));
  dong.push(...layout.trichYeu);
  if (layout.kinhGui.length === 1) {
    dong.push(layout.kinhGui[0]);
  } else if (layout.kinhGui.length > 1) {
    dong.push(layout.kinhGui[0]);
    dong.push(...layout.kinhGui.slice(1).map(m => (/^[-–—]\s/u.test(m) ? m : `- ${m}`)));
  }
  dong.push(...layout.noiDung, ...layout.noiNhan, ...layout.khoiKy);
  return dong.map(d => d.trim()).filter(Boolean).join("\n");
}
