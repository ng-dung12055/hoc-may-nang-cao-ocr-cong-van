// Bóc tách trường nghiệp vụ từ text OCR của công văn tiếng Việt (RQ1).
// Tách riêng khỏi ocrService để có thể unit test độc lập (không kéo theo tesseract/pdfjs).
//
// Các tình huống thực tế đã xử lý:
// - Bố cục 2 cột bị OCR gộp thành một dòng: "VĂN PHÒNG CHÍNH PHỦ CỘNG HÒA XÃ HỘI..."
//   → cắt phần bên trái trước quốc hiệu để lấy tên cơ quan.
// - Số hiệu chỉ lấy ở phần đầu văn bản (dòng "Số: ..."); số văn bản KHÁC được nhắc
//   trong nội dung ("Thông báo số 253/TB-VPCP...", "Nghị định số 30/2020/NĐ-CP...")
//   không được lấy nhầm. Không nhận dạng được thì để trống cho văn thư nhập tay —
//   trống an toàn hơn sai.
// - Số viết tay OCR nhầm ký tự: sửa các nhầm lẫn phổ biến O→0, l/I→1 trong phần số.

export interface OcrExtractedFields {
  docNo?: string;
  issueDate?: string;
  from?: string;
  subject?: string;
  type?: string;
}

/** Giới hạn dự phòng cho "phần tiêu đề" khi không tìm thấy mốc "Kính gửi" */
const HEADER_LINE_COUNT = 15;
/** Chặn trên tuyệt đối phòng OCR sinh nhiều dòng nhiễu trước "Kính gửi" */
const HEADER_LINE_MAX = 20;

/**
 * Phần tiêu đề công văn theo ngữ nghĩa: mọi dòng đứng TRƯỚC "Kính gửi" —
 * nơi chứa cơ quan ban hành, số hiệu và ngày; ngày/số của văn bản tham chiếu
 * luôn nằm sau "Kính gửi" nên không lọt vào đây.
 */
function getHeaderLines(lines: string[]): string[] {
  // Tìm dòng CHỨA "Kính gửi" (không bắt buộc đầu dòng — dấu HỎA TỐC/độ khẩn
  // có thể bị OCR ghép vào trước: "HỎA TỐC Kính gửi:")
  const kinhGuiIndex = lines.findIndex(line => /K[íi]nh\s*g[ửu]i/i.test(line));
  const end = kinhGuiIndex > 0 ? Math.min(kinhGuiIndex, HEADER_LINE_MAX) : HEADER_LINE_COUNT;
  return lines.slice(0, end);
}

/** Phần lõi của số hiệu: "6082/VPCP-KGVX", "128/2026/CV-SKHCN"...
 * Cho phép các ký tự hay bị OCR nhầm thành chữ trong PHẦN SỐ:
 * O↔0, I/l/|↔1, G↔6, S↔5, B↔8, Z↔2 */
const DOC_NO_CORE = "([0-9OoIl|GgSsBbZz]{1,6}\\s?\\/[A-Za-zÀ-ỹ0-9._\\/-]{2,40})";

/** "Số" sau khi qua OCR: dấu bị đọc nhầm, hoặc "ố" bị đọc thành 0/6 */
const SO_TOKEN = "S[ốồổỗộôơóòõoO06]";

/** Từ khóa cho biết ngày đứng sau thuộc về văn bản THAM CHIẾU ("Thông báo ... ngày ...", "Căn cứ ... ngày ...") */
const REFERENCE_DATE_KEYWORDS = /(th[ôo]ng\s*b[áa]o|ngh[ịi]\s*[đd][ịi]nh|quy[ếe]t\s*[đd][ịi]nh|c[ôo]ng\s*v[ăa]n|ch[ỉi]\s*th[ịi]|c[ăa]n\s*c[ứu])[^\n]*$/i;

/** Số hiệu văn bản khác đứng ngay trước ngày ("253/TB-VPCP ngày 25...") */
const DOC_NO_BEFORE_DATE = /\/[A-ZĐ][A-ZĐ0-9._-]+[^\n]*$/;

/**
 * Ngày trên dòng này có phải ngày của văn bản THAM CHIẾU không?
 * Ngoại lệ quan trọng: dòng bắt đầu bằng "Số:" là số hiệu của CHÍNH văn bản
 * ("Số: 6082/VPCP-KGVX Hà Nội, ngày 26...") — ngày đó là ngày ban hành, không loại.
 */
function isReferenceDate(line: string, matchIndex: number): boolean {
  const before = line.slice(0, matchIndex);
  if (REFERENCE_DATE_KEYWORDS.test(before)) return true;
  // Lưu ý: không dùng \b sau "Số" — \b của JS không hoạt động với ký tự ngoài ASCII ("ố")
  return DOC_NO_BEFORE_DATE.test(before) && !/^\s*S[ốoó](\s|[:.])/i.test(line);
}

// Chấp nhận cả các biến thể OCR đọc sai dấu: CỘNG/CỌNG/CÔNG HÒA/HOÀ...
const QUOC_HIEU = /C[ỘỌÔO]NG\s*H[ÒÓO][AÀ]/i;

const TYPE_PATTERNS: [RegExp, string][] = [
  [/^\s*C[ÔO]NG V[ĂA]N\b/im, "Công văn"],
  [/^\s*QUY[ẾE]T [ĐD][ỊI]NH\b/im, "Quyết định"],
  [/^\s*TH[ÔO]NG B[ÁA]O\b/im, "Thông báo"],
  [/^\s*B[ÁA]O C[ÁA]O\b/im, "Báo cáo"],
  [/^\s*K[ẾE] HO[ẠA]CH\b/im, "Kế hoạch"],
  [/^\s*T[ỜO] TR[ÌI]NH\b/im, "Tờ trình"],
  [/^\s*GI[ẤA]Y M[ỜO]I\b/im, "Giấy mời"],
];

const TYPE_LINE = /^(C[ÔO]NG V[ĂA]N|QUY[ẾE]T [ĐD][ỊI]NH|TH[ÔO]NG B[ÁA]O|B[ÁA]O C[ÁA]O|K[ẾE] HO[ẠA]CH|T[ỜO] TR[ÌI]NH|GI[ẤA]Y M[ỜO]I)\b/i;

/**
 * Chuẩn hóa số hiệu sau OCR:
 * - Phần số: sửa ký tự bị nhầm (O→0, l/I/|→1).
 * - Phần ký hiệu: theo thể thức Nghị định 30 chỉ dùng chữ in hoa, "-" và "/" —
 *   dấu "." do OCR đọc nhầm từ "-" được sửa lại ("VPCP.KGVX" → "VPCP-KGVX").
 */
function normalizeDocNo(raw: string): string {
  const cleaned = raw.replace(/\s+/g, "").replace(/[.,;]+$/, "");
  const match = cleaned.match(/^([0-9OoIl|GgSsBbZz]{1,6})\/(.+)$/);
  if (!match) return cleaned;
  const number = match[1]
    .replace(/[Oo]/g, "0")
    .replace(/[Il|]/g, "1")
    .replace(/[Gg]/g, "6")
    .replace(/[Ss]/g, "5")
    .replace(/[Bb]/g, "8")
    .replace(/[Zz]/g, "2");
  const symbol = match[2].replace(/\./g, "-");
  return `${number}/${symbol}`;
}

function extractDocNo(headerLines: string[]): string | undefined {
  // Ưu tiên tuyệt đối: dòng "Số: ..." trong phần tiêu đề
  const headerPattern = new RegExp(`${SO_TOKEN}\\s*[:.]?\\s*${DOC_NO_CORE}`, "i");
  for (const line of headerLines) {
    if (!new RegExp(`^${SO_TOKEN}(\s|[:.])`, "i").test(line)) continue;
    const match = headerPattern.exec(line);
    if (match?.[1] && /\d|[OoIl|]/.test(match[1].split("/")[0])) {
      return normalizeDocNo(match[1]);
    }
  }
  // KHONG quet tiep phan than van ban. So hieu cua chinh van ban luon nam o khoi
  // tieu de; so nao xuat hien trong than la cua van ban duoc NHAC TOI ("Can cu Bien
  // ban so 12/BB-HD", "Hop dong so 88/HD-KT"). Danh sach tu dan khong bao gio liet ke
  // du, nen de trong cho van thu nhap tay an toan hon la ghi so sai so hieu.
  return undefined;
}

/** "ngày X tháng Y năm Z" — ngày/tháng cho phép ký tự số bị OCR nhầm (O, l, I, |) */
const DATE_WORDS = "ng[àa]y\\s+([0-9OoIl|]{1,2})\\s+th[áa]ng\\s+([0-9OoIl|]{1,2})\\s+n[ăa]m\\s+(\\d{4})";

function normalizeDigits(raw: string): string {
  return raw.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1");
}

function formatDate(day: string, month: string, year: string): string {
  return `${normalizeDigits(day).padStart(2, "0")}/${normalizeDigits(month).padStart(2, "0")}/${year}`;
}

function extractIssueDate(normalized: string, headerLines: string[]): string | undefined {
  // 1) Dạng chuẩn thể thức Nghị định 30: "<Địa danh>, ngày ... tháng ... năm ..."
  //    (có dấu phẩy ngay trước "ngày" — ngày tham chiếu trong nội dung không có dạng này)
  const commaForm = new RegExp(`,\\s*${DATE_WORDS}`, "i").exec(normalized);
  if (commaForm) return formatDate(commaForm[1], commaForm[2], commaForm[3]);

  // 2) Trong phần tiêu đề: chấp nhận thiếu dấu phẩy nhưng LOẠI ngày đi liền số hiệu
  //    văn bản tham chiếu ("...253/TB-VPCP ngày 25 tháng 7...", "Căn cứ ... ngày ...")
  const headerPattern = new RegExp(DATE_WORDS, "i");
  for (const line of headerLines) {
    const match = headerPattern.exec(line);
    if (!match) continue;
    if (isReferenceDate(line, match.index)) continue;
    return formatDate(match[1], match[2], match[3]);
  }

  // 3) Dạng dd/mm/yyyy — chỉ tin ở phần tiêu đề
  for (const line of headerLines) {
    const match = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(line);
    if (match && !isReferenceDate(line, match.index)) {
      return formatDate(match[1], match[2], match[3]);
    }
  }

  // Không đọc được ngày ban hành → để trống cho văn thư nhập tay, tránh điền sai
  return undefined;
}

function extractSubject(normalized: string): string | undefined {
  // `[:.\s]*` chứ không phải `+`: VietOCR hay nuốt khoảng trắng sau "V/v"
  // ("V/vhướng dẫn..."), mẫu cũ đòi ít nhất một ký tự phân cách nên trả về rỗng.
  //
  // Dòng nối tiếp bị loại nếu CHỨA "Kính gửi" ở bất kỳ đâu, không chỉ ở đầu dòng.
  // Mẫu cũ chỉ bỏ qua khoảng trắng đầu dòng nên khi OCR chèn dấu nháy ('"Kính gửi:')
  // thì backtracking cho phép lookahead lọt và trích yếu nuốt luôn cả dòng đó.
  // Trích yếu công văn thường xuống 2-3 dòng ("V/v tài liệu báo cáo phát hành cổ
  // phiếu để / tăng vốn cổ phần từ nguồn vốn chủ sở hữu / của CTCP Kỹ Nghệ Lạnh").
  // Nhận tối đa 2 dòng nối tiếp — đủ cho thể thức Nghị định 30 mà không nuốt sang
  // phần thân khi bản OCR thiếu dòng "Kính gửi".
  const subjectMatch = normalized.match(
    /(?:V\/v|V[ềe] vi[ệe]c)[:.\s]*([^\n]+(?:\n(?![^\n]*K[íi]nh\s*g[ửu]i)[^\n]+){0,2})/i,
  );
  if (!subjectMatch) return undefined;
  const subject = subjectMatch[1]
    .replace(/\s+/g, " ")
    // Bố cục 2 cột bị OCR gộp dòng: cắt cụm "<Địa danh>, ngày ... năm ..." của cột
    // phải lọt vào giữa trích yếu (chỉ cắt khi có địa danh — trích yếu thật có
    // chữ "ngày" nhưng không có "Hà Nội," đứng trước sẽ được giữ nguyên)
    .replace(/\s*(?:H[àa]\s*N[ộo]i|TP[.\s][^,]*|Th[àa]nh ph[ốo][^,]*),?\s*ng[àa]y\s+[0-9OoIl|]{1,2}\s+th[áa]ng\s+[0-9OoIl|]{1,2}\s+n[ăa]m\s+\d{4}\s*/i, " ")
    .replace(/\s+/g, " ")
    .replace(/[\s.,;]+$/, "")
    .trim();
  if (!subject) return undefined;
  return subject.charAt(0).toLocaleUpperCase("vi") + subject.slice(1);
}

/**
 * Từ mở đầu một dòng chỉ là phần đuôi địa danh của tên cơ quan ở dòng trên
 * ("ỦY BAN NHÂN DÂN" / "THÀNH PHỐ HÀ NỘI") chứ không phải một cơ quan độc lập.
 */
// `\b` của JavaScript chỉ tính ký tự ASCII nên nó KHÔNG nhận ranh giới sau chữ
// có dấu ("PHỐ", "XÃ") — phải tự kiểm tra khoảng trắng/cuối chuỗi.
const DIA_DANH_NOI_TIEP = /^(TH[ÀA]NH PH[ỐO]|T[ỈI]NH|QU[ẬA]N|HUY[ỆE]N|TH[ỊI] X[ÃA]|PH[ƯU][ỜO]NG|X[ÃA])(?=\s|$)/i;

function extractFrom(headerLines: string[]): string | undefined {
  const candidates: string[] = [];
  for (const rawLine of headerLines) {
    let line = rawLine.trim();
    if (!line || line.length < 6) continue;
    // Bố cục 2 cột gộp dòng: lấy phần bên trái trước quốc hiệu
    const quocHieuAt = line.search(QUOC_HIEU);
    if (quocHieuAt === 0) continue; // cả dòng là quốc hiệu
    if (quocHieuAt > 0) line = line.slice(0, quocHieuAt).trim();
    // Tiêu ngữ "Độc lập - Tự do - Hạnh phúc" nằm ngay dưới quốc hiệu ở cột phải,
    // OCR gộp chung dòng với TÊN CƠ QUAN BAN HÀNH ở cột trái. Phải cắt bỏ phần
    // tiêu ngữ chứ không được bỏ cả dòng — bỏ cả dòng là mất chính cơ quan cần lấy.
    const tieuNguAt = line.search(/[ĐD][ộo]c l[ậa]p|H[ạa]nh ph[úu]c/i);
    if (tieuNguAt === 0) continue; // cả dòng là tiêu ngữ
    if (tieuNguAt > 0) line = line.slice(0, tieuNguAt).trim();
    // "Số: ..." mở đầu khối thân văn bản — hết phần tên cơ quan
    if (/^S[ốo][:\s]/i.test(line)) break;
    if (TYPE_LINE.test(line)) continue;
    if (/ng[àa]y\s+\d{1,2}\s+th[áa]ng/i.test(line)) continue;
    if (/^K[íi]nh g[ửu]i/i.test(line)) break;
    if (/^V\/v/i.test(line)) break;
    // Cắt "Số: ..." nếu nằm cùng dòng với tên cơ quan
    const candidate = line.split(/S[ốo][:\s]/i)[0].trim().replace(/[-–—_.]+$/, "").trim();
    const letters = candidate.replace(/[^A-Za-zÀ-ỹ]/g, "");
    if (letters.length >= 6 && letters === letters.toLocaleUpperCase("vi")) {
      candidates.push(candidate);
    }
  }
  if (candidates.length === 0) return undefined;

  // Nghị định 30/2020/NĐ-CP, Phụ lục I: khi cơ quan ban hành trực thuộc một cơ
  // quan khác thì tên cơ quan chủ quản đặt ở DÒNG TRÊN, còn cơ quan ban hành —
  // cái cần điền vào "Nơi gửi" — nằm ở dòng dưới cùng. Lấy dòng đầu sẽ ra
  // "BỘ TÀI CHÍNH" trong khi văn bản do "ỦY BAN CHỨNG KHOÁN NHÀ NƯỚC" ban hành.
  const last = candidates.at(-1)!;
  // Trừ trường hợp dòng cuối chỉ là đuôi địa danh của dòng trên thì phải ghép lại
  if (candidates.length >= 2 && DIA_DANH_NOI_TIEP.test(last)) {
    return toTitleCaseVi(`${candidates.at(-2)} ${last}`);
  }
  return toTitleCaseVi(last);
}

function toTitleCaseVi(upper: string): string {
  const KEEP_LOWER = new Set(["và", "của", "các", "về"]);
  return upper
    .toLocaleLowerCase("vi")
    .split(/\s+/)
    .map((word, index) => (index > 0 && KEEP_LOWER.has(word) ? word : word.charAt(0).toLocaleUpperCase("vi") + word.slice(1)))
    .join(" ");
}

export function extractDocumentFields(text: string): OcrExtractedFields {
  const fields: OcrExtractedFields = {};
  const normalized = text.replace(/\r/g, "");
  const lines = normalized.split("\n").map(line => line.trim());
  const headerLines = getHeaderLines(lines);

  const docNo = extractDocNo(headerLines);
  if (docNo) fields.docNo = docNo;

  const issueDate = extractIssueDate(normalized, headerLines);
  if (issueDate) fields.issueDate = issueDate;

  const subject = extractSubject(normalized);
  if (subject) fields.subject = subject;

  for (const [pattern, label] of TYPE_PATTERNS) {
    if (pattern.test(normalized)) { fields.type = label; break; }
  }

  const from = extractFrom(headerLines);
  if (from) fields.from = from;

  return fields;
}
