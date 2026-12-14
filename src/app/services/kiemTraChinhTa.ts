// Soát chữ OCR đọc ra: chỉ ra chữ nào sai, sai kiểu gì, nên sửa thành gì.
//
// Bốn tầng, từ chắc chắn đến ngờ ngợ:
//   1. ky_tu_la      ký tự không thể có trong văn bản: "|", "¬", số lẫn giữa chữ "ph0ng"
//   2. sai_am_tiet   không ghép thành âm tiết tiếng Việt: "Mớc", "nghành", "rnột"
//   3. ngoai_tu_dien âm tiết đúng luật nhưng chưa từng gặp trong corpus
//   4. ngu_canh      từ có thật nhưng đặt sai chỗ: "cộng hoà xã HỌ hội" — mô hình
//                    ngôn ngữ thấy một từ gần giống hợp ngữ cảnh hơn hẳn
//
// Mã số, ký hiệu văn bản ("2653/UBCK-QLCB"), chữ viết tắt ("UBND") được bỏ qua — đó
// không phải chữ để soát chính tả, báo đỏ chúng chỉ làm văn thư mất tin vào màu đỏ.
import { kiemAmTiet, laChuViet } from "./amTietTiengViet";
import type { MoHinhChinhTa } from "./moHinhChinhTa";

export type LoaiLoi = "ky_tu_la" | "sai_am_tiet" | "ngoai_tu_dien" | "ngu_canh";

export interface LoiChinhTa {
  /** Vị trí trong chuỗi gốc, [batDau, ketThuc) */
  batDau: number;
  ketThuc: number;
  tu: string;
  loai: LoaiLoi;
  /** "loi" tô đỏ — chắc là sai; "nghi" tô cam — nên soi lại */
  mucDo: "loi" | "nghi";
  lyDo: string;
  /** Tối đa 3 gợi ý, đã giữ kiểu hoa/thường của chữ gốc */
  goiY: string[];
}

export interface TuyChonKiemTra {
  /** Bật tầng 4 (từ có thật sai ngữ cảnh). Mặc định bật. */
  nguCanh?: boolean;
  /** Chữ (viết thường) người dùng đã bấm "bỏ qua" */
  boQua?: ReadonlySet<string>;
}

interface Tu { dau: number; cuoi: number; chu: string; chiSo: number; lienTruoc: boolean }

const MAU_TU = /[\p{L}\p{M}]+/gu;
// Ký hiệu rác OCR hay sinh ra từ vết bẩn, gáy sách, đường kẻ
const KY_HIEU_RAC = /[|¦~^`¬{}\\©®¢£¥«»•¤�]/gu;
// Chữ số kẹp giữa chữ thường: "ph0ng", "nh1ệm"
const SO_GIUA_CHU = /\p{Ll}[\p{M}]*\d+\p{Ll}/u;
// Chữ cái lọt vào giữa số: "2O21", "1l"
const CHU_GIUA_SO = /\d[OolI|]\d|\d[OolI]$/;
const SO_GIONG_CHU: Record<string, string> = { "0": "o", "1": "l", "5": "s", "6": "b", "8": "b" };

function giuHoaThuong(mau: string, tu: string): string {
  if (mau.length > 1 && mau === mau.toUpperCase()) return tu.toUpperCase();
  if (mau[0] && mau[0] !== mau[0].toLowerCase()) return tu[0].toUpperCase() + tu.slice(1);
  return tu;
}

/** Cụm không khoảng trắng chứa vị trí [dau, cuoi) */
function cumQuanh(text: string, dau: number, cuoi: number): { tu: number; den: number; chu: string } {
  let tu = dau, den = cuoi;
  while (tu > 0 && !/\s/.test(text[tu - 1])) tu--;
  while (den < text.length && !/\s/.test(text[den])) den++;
  return { tu, den, chu: text.slice(tu, den) };
}

/**
 * UBND, HĐND, TTg, QLCB: từ hai chữ hoa trở lên và KHÔNG mang dấu thanh/mũ/móc
 * (Đ thì được). "HIẸN" có dấu nặng nên là chữ in hoa đọc sai, không phải viết tắt.
 */
function laVietTat(chu: string): boolean {
  const hoa = [...chu].filter(c => c !== c.toLowerCase()).length;
  return hoa >= 2 && !/[̀-ͯ]/.test(chu.normalize("NFD"));
}

/** "Hoàng", "Xuân" — viết hoa chữ đầu, phần còn lại thường */
function laVietHoaDau(chu: string): boolean {
  return chu[0] !== chu[0].toLowerCase() && chu.slice(1) === chu.slice(1).toLowerCase();
}

/** Chữ đứng đầu dòng hoặc đầu câu — viết hoa ở đây không nói lên đó là tên riêng */
function laDauCau(text: string, dau: number): boolean {
  const truoc = text.slice(Math.max(0, dau - 40), dau).replace(/[ \t"“(\-–]+$/u, "");
  return truoc === "" || /[.!?:;\n]$/.test(truoc);
}

function coDauTiengViet(chu: string): boolean {
  return /đ/i.test(chu) || /[̀-ͯ]/.test(chu.normalize("NFD"));
}

export function kiemTraVanBan(text: string, mh: MoHinhChinhTa, tuyChon: TuyChonKiemTra = {}): LoiChinhTa[] {
  const nguCanh = tuyChon.nguCanh ?? true;
  const boQua = tuyChon.boQua ?? new Set<string>();
  const loi: LoiChinhTa[] = [];
  const daBao = new Set<number>(); // vị trí đầu cụm đã báo ký tự lạ

  // 1a. Ký hiệu rác đứng riêng
  for (const m of text.matchAll(KY_HIEU_RAC)) {
    const i = m.index ?? 0;
    loi.push({ batDau: i, ketThuc: i + m[0].length, tu: m[0], loai: "ky_tu_la", mucDo: "loi",
      lyDo: "Ký hiệu lạ — thường do vết bẩn hoặc đường kẻ bị đọc thành chữ", goiY: [] });
  }

  const ds: Tu[] = [];
  let cuoiTruoc = -1;
  for (const m of text.matchAll(MAU_TU)) {
    const dau = m.index ?? 0;
    const chu = m[0];
    ds.push({ dau, cuoi: dau + chu.length, chu, chiSo: mh.tra(chu),
      lienTruoc: cuoiTruoc >= 0 && /^\s+$/.test(text.slice(cuoiTruoc, dau)) });
    cuoiTruoc = dau + chu.length;
  }
  // Số lẫn trong chữ / chữ lẫn trong số — soát theo cụm, cả cụm số thuần
  for (const m of text.matchAll(/\S+/g)) {
    const cum = m[0];
    const dau = m.index ?? 0;
    if (!/\d/.test(cum) || cum.includes("/")) continue;
    const loiSo = SO_GIUA_CHU.test(cum) ? "chu" : CHU_GIUA_SO.test(cum) ? "so" : null;
    if (!loiSo) continue;
    const goi = loiSo === "chu"
      ? cum.replace(/\d/g, d => SO_GIONG_CHU[d] ?? d).replace(/[^\p{L}\p{M}]+$/u, "")
      : cum.replace(/[OoIl|]/g, c => (c === "O" || c === "o" ? "0" : "1"));
    daBao.add(dau);
    loi.push({ batDau: dau, ketThuc: dau + cum.length, tu: cum, loai: "ky_tu_la", mucDo: "loi",
      lyDo: loiSo === "chu" ? "Chữ số lẫn giữa chữ cái — OCR nhầm o↔0, l↔1" : "Chữ cái lẫn trong dãy số — OCR nhầm 0↔O, 1↔l",
      goiY: goi !== cum ? [goi] : [] });
  }

  ds.forEach((t, k) => {
    const truoc = t.lienTruoc && k > 0 ? ds[k - 1].chiSo : -1;
    const sau = k + 1 < ds.length && ds[k + 1].lienTruoc ? ds[k + 1].chiSo : -1;
    const thap = t.chu.toLowerCase();
    if ([...t.chu].length < 2 || boQua.has(thap)) return;

    const cum = cumQuanh(text, t.dau, t.cuoi);
    if (daBao.has(cum.tu)) return;
    // Mã, số hiệu, địa chỉ: "2653/UBCK-QLCB", "15h30", "www.gov.vn"
    if (/[\d/@_]/.test(cum.chu) || /\p{L}\.\p{L}/u.test(cum.chu)) return;

    const ghiLoi = (loai: LoaiLoi, mucDo: "loi" | "nghi", lyDo: string, goiY: string[]) =>
      loi.push({ batDau: t.dau, ketThuc: t.cuoi, tu: t.chu, loai, mucDo, lyDo,
        goiY: goiY.map(g => giuHoaThuong(t.chu, g)) });
    const goiYTu = (ung: { chiSo: number }[]) =>
      [...new Set(ung.slice(0, 3).map(u => mh.beMatCua(u.chiSo)))];

    // Viết Hoa Đầu giữa câu: gần như chắc là tên người, địa danh, tên cơ quan
    // ("Quận Hoàng Mai", "ông Xuân"). Corpus văn bản quy phạm ít tên riêng nên mô
    // hình ngôn ngữ không có tư cách phán chúng — chỉ báo cam khi trông lạ.
    const tenRieng = laVietHoaDau(t.chu) && !laDauCau(text, t.dau);

    if (t.chiSo >= 0) {
      if (!nguCanh || tenRieng || (truoc < 0 && sau < 0)) return;
      // Có trong từ điển mà không phải âm tiết tiếng Việt: viết tắt (VN, MST, HĐ),
      // từ mượn — không có "từ gần giống" nào để mà thay
      if (!kiemAmTiet(t.chu).hopLe) return;
      // 4. Từ có thật nhưng ngữ cảnh chuộng một từ gần giống hơn hẳn
      const ung = mh.xepHang(mh.ungVienGan(t.chu, 1.5), truoc, sau)
        .filter(u => (truoc >= 0 && mh.demBigram(truoc, u.chiSo) > 0) || (sau >= 0 && mh.demBigram(u.chiSo, sau) > 0));
      if (!ung.length) return;
      const chenh = ung[0].diem - mh.diemNguCanh(t.chiSo, truoc, sau);
      if (chenh > mh.ts.theta) {
        ghiLoi("ngu_canh", "nghi", `Ngữ cảnh hợp với "${mh.beMatCua(ung[0].chiSo)}" hơn`, goiYTu(ung));
      }
      return;
    }

    if (!laChuViet(t.chu)) {
      ghiLoi("ky_tu_la", "loi", "Có ký tự không thuộc bảng chữ cái tiếng Việt", []);
      return;
    }
    const am = kiemAmTiet(t.chu);
    const ungXa = () => mh.xepHang(mh.ungVienXa(t.chu, 2), truoc, sau);
    if (!am.hopLe) {
      if (laVietTat(t.chu)) return; // UBND, HĐND, TTg
      // Không dấu + viết hoa đầu: có thể là tên riêng, từ nước ngoài ("Google")
      const coTheTenRieng = !coDauTiengViet(t.chu) && t.chu[0] !== t.chu[0].toLowerCase();
      ghiLoi("sai_am_tiet", coTheTenRieng ? "nghi" : "loi", am.lyDo ?? "Không phải âm tiết tiếng Việt", goiYTu(ungXa()));
      return;
    }
    // 3. Đúng luật ghép nhưng từ điển chưa gặp: đỏ nếu có từ quen cách 1 lần sửa
    const ung = ungXa();
    const gan = !tenRieng && ung.length > 0 && ung[0].chiPhi <= 1;
    ghiLoi("ngoai_tu_dien", gan ? "loi" : "nghi",
      gan ? "Không có trong từ điển, gần với một từ quen" : "Không có trong từ điển — có thể là tên riêng hoặc từ hiếm",
      goiYTu(ung));
  });

  return loi.sort((a, b) => a.batDau - b.batDau);
}

/** Thay đoạn [batDau, ketThuc) bằng chữ mới */
export function apDungSua(text: string, l: Pick<LoiChinhTa, "batDau" | "ketThuc">, chuMoi: string): string {
  return text.slice(0, l.batDau) + chuMoi + text.slice(l.ketThuc);
}
