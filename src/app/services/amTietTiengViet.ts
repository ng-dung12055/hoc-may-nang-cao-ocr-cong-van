// Cấu tạo âm tiết tiếng Việt: âm đầu + vần + thanh.
//
// Dùng để biết một chữ OCR đọc ra có THỂ là tiếng Việt hay không, trước cả khi tra
// từ điển. "Mớc", "nghành", "lạn", "cúng" đều sai, nhưng sai theo hai kiểu khác nhau:
// - "Mớc", "nghành": vi phạm luật ghép (vần "ơc" không tồn tại; "ngh" không đứng trước
//   "a") → chắc chắn sai, không cần ngữ cảnh.
// - "cúng" (đúng ra "cùng"): âm tiết hợp lệ, có trong từ điển → chỉ bắt được nhờ ngữ
//   cảnh, phần đó nằm ở kiemTraChinhTa.ts.
//
// Khoá tra từ điển phải TRÙNG KHỚP với hàm `khoa` của
// training/chinh_ta/huan_luyen_chinh_ta.py.

/** Dấu thanh dạng tổ hợp (NFD) → số thanh: 1 sắc, 2 huyền, 3 hỏi, 4 ngã, 5 nặng. */
const DAU_THANH: Record<string, number> = {
  "́": 1, "̀": 2, "̉": 3, "̃": 4, "̣": 5,
};

const CHU_VIET = /^[a-zđ]+$/;

export interface PhanTachThanh {
  /** Âm tiết đã bỏ dấu thanh, giữ dấu mũ/móc: "việt" → "viêt" */
  goc: string;
  thanh: number;
}

/** Tách dấu thanh. Trả null nếu có hơn một dấu thanh — chắc chắn là chữ hỏng. */
export function tachThanh(amTiet: string): PhanTachThanh | null {
  let thanh = 0;
  let con = "";
  for (const ch of amTiet.normalize("NFD")) {
    const t = DAU_THANH[ch];
    if (t) {
      if (thanh) return null;
      thanh = t;
    } else con += ch;
  }
  return { goc: con.normalize("NFC"), thanh };
}

/** Khoá từ điển: "Hoà" và "hòa" → cùng "hoa2". */
export function khoaAmTiet(amTiet: string): string | null {
  const t = tachThanh(amTiet.toLowerCase());
  return t ? `${t.goc}${t.thanh}` : null;
}

/** Bộ khung không dấu: "Đường" → "duong". */
export function boDau(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/đ/g, "d").replace(/[̀-ͯ]/g, "");
}

/** Chỉ gồm chữ cái tiếng Việt (kể cả f, j, w, z của từ mượn). */
export function laChuViet(tu: string): boolean {
  return CHU_VIET.test(boDau(tu));
}

// Âm đầu, xếp dài trước để "ngh" được thử trước "ng" trước "n"
const AM_DAU = [
  "ngh", "ng", "nh", "ch", "gh", "gi", "kh", "ph", "qu", "th", "tr",
  "b", "c", "d", "đ", "g", "h", "k", "l", "m", "n", "p", "r", "s", "t", "v", "x", "",
];

// Toàn bộ vần (không thanh) của tiếng Việt hiện đại
const VAN = new Set([
  // a ă â
  "a", "ai", "ao", "au", "ay", "am", "an", "ang", "anh", "ac", "ach", "ap", "at",
  "ăm", "ăn", "ăng", "ăc", "ăp", "ăt",
  "âm", "ân", "âng", "âc", "âp", "ât", "âu", "ây",
  // e ê
  "e", "eo", "em", "en", "eng", "ec", "ep", "et",
  "ê", "êu", "êm", "ên", "ênh", "êch", "êp", "êt",
  // i y iê yê
  "i", "ia", "iu", "im", "in", "inh", "ich", "ip", "it",
  "iêu", "iêm", "iên", "iêng", "iêc", "iêp", "iêt",
  "y", "yêu", "yêm", "yên", "yêng", "yêt",
  // o ô ơ
  "o", "oi", "om", "on", "ong", "oc", "op", "ot", "oong", "ooc",
  "ô", "ôi", "ôm", "ôn", "ông", "ôc", "ôp", "ôt",
  "ơ", "ơi", "ơm", "ơn", "ơp", "ơt",
  // u ư uô ươ
  "u", "ua", "ui", "um", "un", "ung", "uc", "up", "ut",
  "uôi", "uôm", "uôn", "uông", "uôc", "uôt",
  "ư", "ưa", "ưi", "ưu", "ưm", "ưn", "ưng", "ưc", "ưt",
  "ươi", "ươu", "ươm", "ươn", "ương", "ươc", "ươp", "ươt",
  // âm đệm o
  "oa", "oai", "oao", "oay", "oam", "oan", "oang", "oanh", "oac", "oach", "oap", "oat",
  "oăm", "oăn", "oăng", "oăc", "oăt",
  "oe", "oeo", "oen", "oet",
  // âm đệm u
  "uân", "uâng", "uât", "uây", "uê", "uêch", "uênh", "uơ",
  "uy", "uya", "uyu", "uyn", "uynh", "uych", "uyp", "uyt", "uyên", "uyêt",
]);

const TRUOC_E_I = /^[eêiy]/;

/** Luật chính tả giữa âm đầu và chữ đầu của vần (c/k, g/gh, ng/ngh, qu). */
function hopLuatGhep(dau: string, van: string): boolean {
  const eI = TRUOC_E_I.test(van);
  switch (dau) {
    case "c": return !eI;
    case "k": return eI;
    case "g": return !/^[eê]/.test(van);       // "gì", "gìn" vẫn đúng
    case "gh": case "ngh": return /^[eêi]/.test(van);
    case "ng": return !/^[eêi]/.test(van);
    case "gi": return !/^i/.test(van);
    case "qu": return van !== "" && !/^[uoư]/.test(van);
    default: return true;
  }
}

export interface KetQuaAmTiet {
  hopLe: boolean;
  /** Vì sao không hợp lệ — hiện cho văn thư đọc */
  lyDo?: string;
}

/** Kiểm một chữ (đã là chữ cái liền) có phải âm tiết tiếng Việt hợp lệ không. */
export function kiemAmTiet(tu: string): KetQuaAmTiet {
  const thap = tu.toLowerCase().normalize("NFC");
  if (!laChuViet(thap)) return { hopLe: false, lyDo: "Có ký tự không thuộc bảng chữ cái tiếng Việt" };
  const t = tachThanh(thap);
  if (!t) return { hopLe: false, lyDo: "Một chữ mang hai dấu thanh" };
  if (/[fjwz]/.test(t.goc)) return { hopLe: false, lyDo: "Có chữ f/j/w/z — không có trong âm tiết tiếng Việt" };

  let coVan = false;
  for (const dau of AM_DAU) {
    if (!t.goc.startsWith(dau)) continue;
    const van = t.goc.slice(dau.length);
    if (!VAN.has(van)) continue;
    coVan = true;
    if (/^y[êe]/.test(van) && dau !== "" && dau !== "qu") continue;
    if (!hopLuatGhep(dau, van)) continue;
    // Vần tắc (-c, -ch, -p, -t) chỉ đi với thanh sắc hoặc nặng
    if (/(c|ch|p|t)$/.test(van) && t.thanh !== 1 && t.thanh !== 5) {
      return { hopLe: false, lyDo: `Vần "-${van}" chỉ mang dấu sắc hoặc nặng` };
    }
    return { hopLe: true };
  }
  return {
    hopLe: false,
    lyDo: coVan ? "Sai luật ghép âm đầu với vần (c/k, g/gh, ng/ngh)" : "Không ghép thành âm tiết tiếng Việt",
  };
}
